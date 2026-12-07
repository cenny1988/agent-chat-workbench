import type { HealthStatus, NormalizedAgentTurn, NormalizedToolCall } from "../types/normalized";
import { parseProblemDetail, trimTrailingSlash } from "./http";
import type { AdapterRequestAuth, AgentAdapter, SendMessageInput } from "./types";

interface AguiEvent {
  type: string;
  delta?: string;
  content?: string;
  toolCallId?: string;
  toolCallName?: string;
  stepName?: string;
  message?: string;
  result?: unknown;
}

function buildAuthHeaders(auth: AdapterRequestAuth): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream, application/json",
  };
  if (auth.bearerToken?.trim()) {
    headers.Authorization = `Bearer ${auth.bearerToken.trim()}`;
  } else if (auth.profile.capabilities.multiTenantContext) {
    headers["X-Tenant-Id"] = auth.context.tenantId;
    headers["X-Project-Id"] = auth.context.projectId;
    headers["X-Actor-Id"] = auth.context.actorId;
    headers["X-Actor-Role"] = auth.context.role;
  }
  return headers;
}

export function parseAguiEventLines(
  rawLines: string[],
  onStreamDelta?: (chunk: string) => void,
): {
  content: string;
  toolCalls: NormalizedToolCall[];
  graphSteps: string[];
  errorMessage?: string;
} {
  let content = "";
  const graphSteps: string[] = [];
  const toolMap = new Map<
    string,
    { name: string; rawArgs: string; output: Record<string, unknown>; ok: boolean }
  >();
  let errorMessage: string | undefined;

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) {
      continue;
    }
    const payloadStr = trimmed.slice(5).trim();
    if (!payloadStr || payloadStr === "[DONE]") {
      continue;
    }
    let ev: AguiEvent;
    try {
      ev = JSON.parse(payloadStr) as AguiEvent;
    } catch {
      continue;
    }

    if (ev.type === "TEXT_MESSAGE_CONTENT" && typeof ev.delta === "string") {
      content += ev.delta;
      onStreamDelta?.(ev.delta);
    } else if (ev.type === "STEP_STARTED" && ev.stepName) {
      graphSteps.push(ev.stepName);
    } else if (ev.type === "TOOL_CALL_START" && ev.toolCallId) {
      toolMap.set(ev.toolCallId, {
        name: ev.toolCallName ?? "tool",
        rawArgs: "",
        output: {},
        ok: true,
      });
    } else if (ev.type === "TOOL_CALL_ARGS" && ev.toolCallId && typeof ev.delta === "string") {
      const existing = toolMap.get(ev.toolCallId);
      if (existing) {
        existing.rawArgs += ev.delta;
      }
    } else if (ev.type === "TOOL_CALL_RESULT" && ev.toolCallId) {
      const existing = toolMap.get(ev.toolCallId);
      if (existing) {
        const res = ev.result ?? ev.content;
        existing.output =
          typeof res === "object" && res !== null
            ? (res as Record<string, unknown>)
            : { result: res };
      }
    } else if (ev.type === "RUN_ERROR") {
      errorMessage = ev.message ?? "Errore stream AG-UI";
    }
  }

  const toolCalls: NormalizedToolCall[] = Array.from(toolMap.values()).map((t) => {
    let parsedArgs: Record<string, unknown> = {};
    if (t.rawArgs) {
      try {
        parsedArgs = JSON.parse(t.rawArgs) as Record<string, unknown>;
      } catch {
        parsedArgs = { raw: t.rawArgs };
      }
    }
    return {
      toolName: t.name,
      domain: "ag-ui",
      arguments: parsedArgs,
      output: t.output,
      durationMs: 0,
      ok: t.ok,
      gatewayMode: "ag-ui-sse",
    };
  });

  return { content, toolCalls, graphSteps, errorMessage };
}

async function readAllSseLines(
  resp: Response,
  onStreamDelta?: (chunk: string) => void,
): Promise<string[]> {
  if (!resp.body || typeof resp.body.getReader !== "function") {
    const text = await resp.text();
    return text.split(/\r?\n/);
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  const collected: string[] = [];
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n/);
    buffer = parts.pop() ?? "";
    for (const line of parts) {
      collected.push(line);
      const trimmed = line.trim();
      if (trimmed.startsWith("data:")) {
        try {
          const ev = JSON.parse(trimmed.slice(5).trim()) as AguiEvent;
          if (ev.type === "TEXT_MESSAGE_CONTENT" && typeof ev.delta === "string") {
            onStreamDelta?.(ev.delta);
          }
        } catch {
          continue;
        }
      }
    }
  }
  if (buffer.trim()) {
    collected.push(buffer);
  }
  return collected;
}

export const aguiAdapter: AgentAdapter = {
  async checkHealth(auth): Promise<HealthStatus> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    const healthPath = auth.profile.chatPath?.startsWith("/api/v1/") ? "/api/v1/health" : "/health";
    try {
      const resp = await fetch(`${base}${healthPath}`, { method: "GET" });
      return {
        ok: resp.ok,
        appMode: resp.ok ? "AG-UI SSE" : undefined,
        detail: resp.ok ? "AG-UI endpoint attivo" : await parseProblemDetail(resp),
      };
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : "Endpoint AG-UI non raggiungibile",
      };
    }
  },

  async sendMessage(input: SendMessageInput): Promise<NormalizedAgentTurn> {
    const base = trimTrailingSlash(input.profile.baseUrl);
    const path = input.profile.chatPath || "/ag-ui";
    const start = performance.now();

    const resp = await fetch(`${base}${path}`, {
      method: "POST",
      headers: buildAuthHeaders(input),
      body: JSON.stringify({
        threadId: input.sessionId,
        runId: crypto.randomUUID(),
        messages: [{ id: crypto.randomUUID(), role: "user", content: input.prompt }],
        state: {
          tenantId: input.context.tenantId,
          projectId: input.context.projectId,
          topology: input.context.topology,
        },
      }),
    });

    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }

    const lines = await readAllSseLines(resp, input.onStreamDelta);
    const parsed = parseAguiEventLines(lines);
    if (parsed.errorMessage) {
      throw new Error(parsed.errorMessage);
    }

    return {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      role: "assistant",
      content: parsed.content || "(Nessun contenuto testuale ricevuto dallo stream AG-UI)",
      runtimeMs: Math.round(performance.now() - start),
      toolCalls: parsed.toolCalls,
      citations: [],
      memoryEvents: [],
      graphSteps: parsed.graphSteps,
    };
  },
};

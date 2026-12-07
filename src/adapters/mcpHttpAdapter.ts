import type { McpToolCallResult, McpToolDefinition } from "../types/mcp";
import type { HealthStatus, NormalizedAgentTurn } from "../types/normalized";
import { parseProblemDetail, trimTrailingSlash } from "./http";
import type { AdapterRequestAuth, AgentAdapter, SendMessageInput } from "./types";

const mcpSessionsByKey = new Map<string, string>();
const inFlightInits = new Map<string, Promise<string | undefined>>();

function resolveMcpUrl(auth: AdapterRequestAuth): string {
  const base = trimTrailingSlash(auth.profile.baseUrl);
  return `${base}${auth.profile.chatPath || ""}`;
}

function sessionCacheKey(auth: AdapterRequestAuth, url: string): string {
  return `${auth.profile.id}|${url}|${auth.bearerToken?.trim() ?? ""}`;
}

function buildMcpHeaders(auth: AdapterRequestAuth, sessionId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
  }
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

async function parseJsonRpcResponse(resp: Response): Promise<{
  result?: unknown;
  error?: { code?: number; message?: string };
}> {
  const contentType = resp.headers.get("content-type") ?? "";
  if (contentType.includes("text/event-stream")) {
    const raw = await resp.text();
    const dataLines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter((l) => l && l !== "[DONE]");
    const last = dataLines[dataLines.length - 1];
    if (!last) {
      throw new Error("Stream SSE MCP vuoto.");
    }
    return JSON.parse(last) as { result?: unknown; error?: { code?: number; message?: string } };
  }
  return (await resp.json()) as {
    result?: unknown;
    error?: { code?: number; message?: string };
  };
}

async function ensureMcpSession(auth: AdapterRequestAuth): Promise<string | undefined> {
  const url = resolveMcpUrl(auth);
  const cacheKey = sessionCacheKey(auth, url);
  const existing = mcpSessionsByKey.get(cacheKey);
  if (existing) {
    return existing;
  }
  const pending = inFlightInits.get(cacheKey);
  if (pending) {
    return pending;
  }

  const initPromise = (async () => {
    try {
      const initResp = await fetch(url, {
        method: "POST",
        headers: buildMcpHeaders(auth),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: `init-${crypto.randomUUID()}`,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "agent-chat-workbench", version: "0.1.0" },
          },
        }),
      });
      const sessionId = initResp.headers?.get("mcp-session-id") ?? undefined;
      await initResp.body?.cancel().catch(() => undefined);
      if (initResp.ok && sessionId) {
        mcpSessionsByKey.set(cacheKey, sessionId);
        await fetch(url, {
          method: "POST",
          headers: buildMcpHeaders(auth, sessionId),
          body: JSON.stringify({
            jsonrpc: "2.0",
            method: "notifications/initialized",
            params: {},
          }),
        }).catch(() => undefined);
        return sessionId;
      }
    } catch {
      return undefined;
    } finally {
      inFlightInits.delete(cacheKey);
    }
    return undefined;
  })();

  inFlightInits.set(cacheKey, initPromise);
  return initPromise;
}

export function clearMcpSessionCache(): void {
  mcpSessionsByKey.clear();
  inFlightInits.clear();
}

async function mcpRpcCall(
  auth: AdapterRequestAuth,
  method: string,
  params: Record<string, unknown>,
  allowSessionRetry = true,
): Promise<unknown> {
  const url = resolveMcpUrl(auth);
  const cacheKey = sessionCacheKey(auth, url);
  const sessionId = await ensureMcpSession(auth);
  const resp = await fetch(url, {
    method: "POST",
    headers: buildMcpHeaders(auth, sessionId),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: crypto.randomUUID(),
      method,
      params,
    }),
  });
  if (resp.status === 404 && sessionId && allowSessionRetry) {
    mcpSessionsByKey.delete(cacheKey);
    return mcpRpcCall(auth, method, params, false);
  }
  if (!resp.ok) {
    throw new Error(await parseProblemDetail(resp));
  }
  const data = await parseJsonRpcResponse(resp);
  if (data.error) {
    throw new Error(data.error.message ?? `MCP JSON-RPC error ${data.error.code ?? ""}`);
  }
  return data.result;
}

export const mcpHttpAdapter: AgentAdapter = {
  async checkHealth(auth): Promise<HealthStatus> {
    try {
      const tools = await this.listMcpTools!(auth);
      return { ok: true, detail: `${tools.length} tool MCP disponibili` };
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : "MCP server non raggiungibile",
      };
    }
  },

  async listMcpTools(auth): Promise<McpToolDefinition[]> {
    const result = (await mcpRpcCall(auth, "tools/list", {})) as {
      tools?: McpToolDefinition[];
    };
    return result?.tools ?? [];
  },

  async callMcpTool(auth, toolName, args): Promise<McpToolCallResult> {
    const start = performance.now();
    try {
      const result = (await mcpRpcCall(auth, "tools/call", {
        name: toolName,
        arguments: args,
      })) as { content?: Array<{ type?: string; text?: string }>; isError?: boolean };

      let parsedContent: unknown = result;
      const firstText = result?.content?.[0]?.text;
      if (typeof firstText === "string") {
        try {
          parsedContent = JSON.parse(firstText);
        } catch {
          parsedContent = firstText;
        }
      }

      return {
        ok: !result?.isError,
        toolName,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        content: parsedContent,
        raw: result,
      };
    } catch (err) {
      return {
        ok: false,
        toolName,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        content: null,
        error: err instanceof Error ? err.message : "Errore chiamata tool MCP",
      };
    }
  },

  async sendMessage(input: SendMessageInput): Promise<NormalizedAgentTurn> {
    const trimmed = input.prompt.trim();
    const match = trimmed.match(/^([a-zA-Z0-9_.-]+)\s*(\{[\s\S]*\})?$/);
    if (!match) {
      return {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        role: "assistant",
        content:
          "Questo profilo è un **MCP Server diretto**. Usa la tab **MCP Explorer** oppure invoca un tool qui scrivendo: `nome_tool {\"chiave\": \"valore\"}`.",
        toolCalls: [],
        citations: [],
        memoryEvents: [],
        graphSteps: ["mcp_direct_help"],
      };
    }
    const toolName = match[1];
    let args: Record<string, unknown> = {};
    if (match[2]) {
      try {
        args = JSON.parse(match[2]) as Record<string, unknown>;
      } catch {
        throw new Error(`JSON argomenti non valido per il tool '${toolName}'.`);
      }
    }
    const callRes = await this.callMcpTool!(input, toolName, args);
    return {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      role: "assistant",
      content: callRes.ok
        ? `Risultato tool MCP \`${toolName}\`:\n\n\`\`\`json\n${JSON.stringify(callRes.content, null, 2)}\n\`\`\``
        : `Errore tool MCP \`${toolName}\`: ${callRes.error}`,
      runtimeMs: callRes.durationMs,
      toolCalls: [
        {
          toolName,
          domain: "mcp",
          arguments: args,
          output:
            typeof callRes.content === "object" && callRes.content !== null
              ? (callRes.content as Record<string, unknown>)
              : { result: callRes.content, error: callRes.error },
          durationMs: callRes.durationMs,
          ok: callRes.ok,
          gatewayMode: "mcp-streamable-http",
        },
      ],
      citations: [],
      memoryEvents: [],
      graphSteps: ["mcp_direct_call"],
    };
  },
};

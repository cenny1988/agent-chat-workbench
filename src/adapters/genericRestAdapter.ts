import type { HealthStatus, NormalizedAgentTurn } from "../types/normalized";
import { parseProblemDetail, trimTrailingSlash } from "./http";
import type { AdapterRequestAuth, AgentAdapter, SendMessageInput } from "./types";

function buildHeaders(auth: AdapterRequestAuth): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth.bearerToken?.trim()) {
    headers.Authorization = `Bearer ${auth.bearerToken.trim()}`;
  }
  return headers;
}

export const genericRestAdapter: AgentAdapter = {
  async checkHealth(auth): Promise<HealthStatus> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    try {
      const resp = await fetch(`${base}/health`);
      return {
        ok: resp.ok,
        detail: resp.ok ? "Endpoint REST raggiungibile" : await parseProblemDetail(resp),
      };
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : "Endpoint REST non raggiungibile",
      };
    }
  },

  async sendMessage(input: SendMessageInput): Promise<NormalizedAgentTurn> {
    const base = trimTrailingSlash(input.profile.baseUrl);
    const path = input.profile.chatPath || "/chat";
    const start = performance.now();

    const resp = await fetch(`${base}${path}`, {
      method: "POST",
      headers: buildHeaders(input),
      body: JSON.stringify({
        prompt: input.prompt,
        message: input.prompt,
        session_id: input.sessionId,
      }),
    });

    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }

    const data = (await resp.json()) as {
      answer?: string;
      response?: string;
      content?: string;
      message?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };

    const text =
      data.answer ??
      data.response ??
      data.content ??
      data.message ??
      data.choices?.[0]?.message?.content ??
      JSON.stringify(data, null, 2);

    return {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      role: "assistant",
      content: text,
      runtimeMs: Math.round(performance.now() - start),
      toolCalls: [],
      citations: [],
      memoryEvents: [],
      graphSteps: ["generic_rest_call"],
    };
  },
};

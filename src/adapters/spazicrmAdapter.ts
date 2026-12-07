import type {
  AgentTopology,
  BillingStatementRow,
  BillingSummaryData,
  EvalReportData,
  HealthStatus,
  NormalizedAgentTurn,
  NormalizedCitation,
  NormalizedGuardrails,
  NormalizedMemoryEvent,
  NormalizedToolCall,
  NormalizedUsage,
} from "../types/normalized";
import { parseProblemDetail, trimTrailingSlash } from "./http";
import type { AdapterRequestAuth, AgentAdapter, SendMessageInput } from "./types";

function buildHeaders(
  auth: AdapterRequestAuth,
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extra,
  };
  if (auth.bearerToken?.trim()) {
    headers.Authorization = `Bearer ${auth.bearerToken.trim()}`;
  } else {
    headers["X-Tenant-Id"] = auth.context.tenantId;
    headers["X-Project-Id"] = auth.context.projectId;
    headers["X-Actor-Id"] = auth.context.actorId;
    headers["X-Actor-Role"] = auth.context.role;
  }
  return headers;
}

interface RawSpaziChatResponse {
  trace_id: string;
  app_mode: string;
  topology: string;
  model_id: string;
  model_tier: string;
  answer: string;
  runtime_ms: number;
  graph_steps?: string[];
  tool_calls?: Array<{
    tool_name: string;
    domain: string;
    arguments: Record<string, unknown>;
    output: Record<string, unknown>;
    duration_ms: number;
    ok: boolean;
    gateway_mode?: string;
  }>;
  citations?: Array<{
    doc_id: string;
    title: string;
    section: string;
    score: number;
    s3_uri: string;
    content: string;
    visibility?: string;
  }>;
  memory_events?: Array<{
    operation: string;
    scope: string;
    namespace: string;
    summary: string;
  }>;
  guardrails?: {
    intervened?: boolean;
    margin_guard_blocked?: boolean;
    input?: {
      action?: string;
      reason?: string;
      pii_detected?: string[];
      denied_topics?: string[];
    };
    output?: {
      action?: string;
      reason?: string;
      grounding_score?: number;
      pii_detected?: string[];
    };
  };
  usage_billing?: {
    model_id: string;
    model_tier: string;
    input_tokens: number;
    cached_input_tokens: number;
    output_tokens: number;
    total_aws_cost_eur: number;
    ai_credits: number;
    billable_eur: number;
    margin_guard_status: string;
    integrity_hash?: string;
    routing_and_cache_savings_eur?: number;
  } | null;
}

export function normalizeSpaziResponse(raw: RawSpaziChatResponse): NormalizedAgentTurn {
  const toolCalls: NormalizedToolCall[] = (raw.tool_calls ?? []).map((tc) => ({
    toolName: tc.tool_name,
    domain: tc.domain,
    arguments: tc.arguments ?? {},
    output: tc.output ?? {},
    durationMs: tc.duration_ms ?? 0,
    ok: tc.ok ?? true,
    gatewayMode: tc.gateway_mode,
  }));

  const citations: NormalizedCitation[] = (raw.citations ?? []).map((c) => ({
    docId: c.doc_id,
    title: c.title,
    section: c.section,
    score: c.score,
    s3Uri: c.s3_uri,
    content: c.content,
    visibility: c.visibility,
  }));

  const memoryEvents: NormalizedMemoryEvent[] = (raw.memory_events ?? []).map((ev) => ({
    operation: ev.operation,
    scope: ev.scope,
    namespace: ev.namespace,
    summary: ev.summary,
  }));

  const g = raw.guardrails;
  const guardrails: NormalizedGuardrails | undefined = g
    ? {
        intervened: Boolean(g.intervened || g.margin_guard_blocked),
        inputAction: g.input?.action ?? (g.margin_guard_blocked ? "MARGIN_GUARD_THROTTLED" : "NONE"),
        outputAction: g.output?.action ?? "NONE",
        groundingScore: g.output?.grounding_score ?? 1.0,
        reason: g.input?.reason || g.output?.reason || "",
        piiDetected: [...(g.input?.pii_detected ?? []), ...(g.output?.pii_detected ?? [])],
        deniedTopics: g.input?.denied_topics ?? [],
      }
    : undefined;

  const u = raw.usage_billing;
  const usage: NormalizedUsage | undefined = u
    ? {
        modelId: u.model_id,
        modelTier: u.model_tier,
        inputTokens: u.input_tokens,
        cachedInputTokens: u.cached_input_tokens,
        outputTokens: u.output_tokens,
        totalAwsCostEur: u.total_aws_cost_eur,
        aiCredits: u.ai_credits,
        billableEur: u.billable_eur,
        marginGuardStatus: u.margin_guard_status,
        integrityHash: u.integrity_hash,
        routingAndCacheSavingsEur: u.routing_and_cache_savings_eur,
      }
    : undefined;

  return {
    id: raw.trace_id || crypto.randomUUID(),
    traceId: raw.trace_id,
    timestamp: new Date().toISOString(),
    role: "assistant",
    content: raw.answer,
    appMode: raw.app_mode,
    topology: raw.topology,
    runtimeMs: raw.runtime_ms,
    toolCalls,
    citations,
    guardrails,
    memoryEvents,
    graphSteps: raw.graph_steps ?? [],
    usage,
  };
}

export const spazicrmAdapter: AgentAdapter = {
  async checkHealth(auth): Promise<HealthStatus> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    try {
      const resp = await fetch(`${base}/api/v1/health`);
      if (!resp.ok) {
        return { ok: false, detail: await parseProblemDetail(resp) };
      }
      const data = (await resp.json()) as {
        status?: string;
        app_mode?: string;
        agent_topology?: string;
      };
      return {
        ok: data.status === "ok",
        appMode: data.app_mode,
        agentTopology: data.agent_topology,
      };
    } catch (err) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : "Backend non raggiungibile",
      };
    }
  },

  async sendMessage(input: SendMessageInput): Promise<NormalizedAgentTurn> {
    const base = trimTrailingSlash(input.profile.baseUrl);
    const path = input.profile.chatPath || "/api/v1/chat";
    const extraHeaders: Record<string, string> = {};
    if (input.idempotencyKey) {
      extraHeaders["Idempotency-Key"] = input.idempotencyKey;
    }

    const resp = await fetch(`${base}${path}`, {
      method: "POST",
      headers: buildHeaders(input, extraHeaders),
      body: JSON.stringify({
        prompt: input.prompt,
        session_id: input.sessionId,
        topology: input.context.topology,
      }),
    });
    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }
    const raw = (await resp.json()) as RawSpaziChatResponse;
    return normalizeSpaziResponse(raw);
  },

  async getBillingSummary(auth, scopeProjectOnly): Promise<BillingSummaryData> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    const resp = await fetch(
      `${base}/api/v1/billing/summary?scope_project_only=${String(scopeProjectOnly)}`,
      { headers: buildHeaders(auth) },
    );
    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }
    return (await resp.json()) as BillingSummaryData;
  },

  async getBillingStatement(
    auth,
    scopeProjectOnly,
  ): Promise<{ chainIntegrityValid: boolean; items: BillingStatementRow[] }> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    const resp = await fetch(
      `${base}/api/v1/billing/statement?format=json&scope_project_only=${String(scopeProjectOnly)}`,
      { headers: buildHeaders(auth) },
    );
    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }
    const data = (await resp.json()) as {
      chain_integrity_valid: boolean;
      items: BillingStatementRow[];
    };
    return {
      chainIntegrityValid: data.chain_integrity_valid,
      items: data.items,
    };
  },

  async exportBillingCsv(auth, scopeProjectOnly): Promise<string> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    const resp = await fetch(
      `${base}/api/v1/billing/statement?format=csv&scope_project_only=${String(scopeProjectOnly)}`,
      { headers: buildHeaders(auth) },
    );
    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }
    return await resp.text();
  },

  async runEvaluation(auth, topology: AgentTopology): Promise<EvalReportData> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    const resp = await fetch(`${base}/api/v1/evals/run`, {
      method: "POST",
      headers: buildHeaders(auth),
      body: JSON.stringify({ topology }),
    });
    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }
    return (await resp.json()) as EvalReportData;
  },

  async getLatestEvaluation(auth): Promise<EvalReportData | null> {
    const base = trimTrailingSlash(auth.profile.baseUrl);
    const resp = await fetch(`${base}/api/v1/evals/latest`, {
      headers: buildHeaders(auth),
    });
    if (resp.status === 404) {
      return null;
    }
    if (!resp.ok) {
      throw new Error(await parseProblemDetail(resp));
    }
    return (await resp.json()) as EvalReportData;
  },
};

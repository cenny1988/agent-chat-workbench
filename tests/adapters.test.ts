import { afterEach, describe, expect, it, vi } from "vitest";
import { aguiAdapter, parseAguiEventLines } from "../src/adapters/aguiAdapter";
import { genericRestAdapter } from "../src/adapters/genericRestAdapter";
import { isValidHttpUrl } from "../src/adapters/http";
import { clearMcpSessionCache, mcpHttpAdapter } from "../src/adapters/mcpHttpAdapter";
import { DEFAULT_PROFILES } from "../src/adapters/registry";
import { normalizeSpaziResponse, spazicrmAdapter } from "../src/adapters/spazicrmAdapter";

describe("Adapter Layer", () => {
  afterEach(() => {
    clearMcpSessionCache();
    vi.unstubAllGlobals();
  });

  it("when normalizing SpaziCRM response maps tool calls, citations, guardrails and FinOps fields", () => {
    const turn = normalizeSpaziResponse({
      trace_id: "trc_abc123",
      app_mode: "simulated",
      topology: "single",
      model_id: "eu.anthropic.claude-3-7-sonnet-20250219-v1:0",
      model_tier: "premium",
      answer: "Risposta grounded su OFF-104",
      runtime_ms: 24.5,
      graph_steps: ["guardrails_input", "load_memory", "agent_orchestrator"],
      tool_calls: [
        {
          tool_name: "calculate_financial_estimate",
          domain: "crm",
          arguments: { property_id: "OFF-104", discount_pct: 10 },
          output: { discounted_amount_eur: 4680 },
          duration_ms: 1.2,
          ok: true,
          gateway_mode: "simulated_mcp",
        },
      ],
      citations: [
        {
          doc_id: "KB-POL-001",
          title: "Policy Commerciale",
          section: "1. Soglie",
          score: 0.91,
          s3_uri: "s3://spazicrm-kb-bucket/global/policy.md",
          content: "Dal 5,1% al 10% richiede approvazione Direttore Commerciale.",
        },
      ],
      guardrails: {
        intervened: false,
        input: { action: "NONE" },
        output: { action: "NONE", grounding_score: 0.99 },
      },
      usage_billing: {
        model_id: "eu.anthropic.claude-3-7-sonnet-20250219-v1:0",
        model_tier: "premium",
        input_tokens: 1200,
        cached_input_tokens: 600,
        output_tokens: 250,
        total_aws_cost_eur: 0.0085,
        ai_credits: 1,
        billable_eur: 0.0,
        margin_guard_status: "OK",
        integrity_hash: "deadbeef1234",
        routing_and_cache_savings_eur: 0.0021,
      },
    });

    expect(turn.traceId).toBe("trc_abc123");
    expect(turn.toolCalls).toHaveLength(1);
    expect(turn.citations[0].docId).toBe("KB-POL-001");
    expect(turn.guardrails?.groundingScore).toBe(0.99);
    expect(turn.usage?.integrityHash).toBe("deadbeef1234");
  });

  it("when backend returns RFC 9457 problem+json extracts detail cleanly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        headers: new Headers({ "content-type": "application/problem+json" }),
        json: async () => ({
          type: "https://spazicrm.example/problems/tenant-authorization-denied",
          title: "Tenant or Project Access Denied",
          status: 403,
          detail: "Accesso negato: progetto non appartenente al tenant.",
        }),
      }),
    );

    await expect(
      spazicrmAdapter.sendMessage({
        profile: DEFAULT_PROFILES[0],
        prompt: "Mostrami LUX-901",
        sessionId: "s1",
        context: DEFAULT_PROFILES[0].defaultContext!,
      }),
    ).rejects.toThrow("Accesso negato: progetto non appartenente al tenant.");
  });

  it("when parsing AG-UI SSE events accumulates streamed text, steps and tool calls", () => {
    const deltas: string[] = [];
    const lines = [
      'data: {"type":"STEP_STARTED","stepName":"supervisor_router"}',
      'data: {"type":"TOOL_CALL_START","toolCallId":"tc1","toolCallName":"search_properties"}',
      'data: {"type":"TOOL_CALL_ARGS","toolCallId":"tc1","delta":"{\\"city\\":\\"Milano\\"}"}',
      'data: {"type":"TOOL_CALL_RESULT","toolCallId":"tc1","result":{"count":2}}',
      'data: {"type":"TEXT_MESSAGE_CONTENT","delta":"Trovati "}',
      'data: {"type":"TEXT_MESSAGE_CONTENT","delta":"2 spazi."}',
      "data: [DONE]",
    ];

    const parsed = parseAguiEventLines(lines, (d) => deltas.push(d));
    expect(parsed.content).toBe("Trovati 2 spazi.");
    expect(deltas).toEqual(["Trovati ", "2 spazi."]);
    expect(parsed.graphSteps).toEqual(["supervisor_router"]);
    expect(parsed.toolCalls[0].toolName).toBe("search_properties");
    expect(parsed.toolCalls[0].arguments).toEqual({ city: "Milano" });
  });

  it("when calling aguiAdapter on /api/v1/ag-ui checks /api/v1/health and sends tenant context headers", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ status: "ok" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "text/event-stream" }),
        text: async () =>
          [
            'data: {"type":"STEP_STARTED","stepName":"agent_orchestrator"}',
            'data: {"type":"TEXT_MESSAGE_CONTENT","delta":"Ciao "}',
            'data: {"type":"TEXT_MESSAGE_CONTENT","delta":"in streaming"}',
            "data: [DONE]",
          ].join("\n"),
      });
    vi.stubGlobal("fetch", fetchMock);

    const aguiProfile = DEFAULT_PROFILES.find((p) => p.adapter === "ag-ui")!;
    const health = await aguiAdapter.checkHealth({
      profile: aguiProfile,
      context: DEFAULT_PROFILES[0].defaultContext!,
    });
    expect(health.ok).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/health");

    const turn = await aguiAdapter.sendMessage({
      profile: aguiProfile,
      prompt: "Mostrami OFF-104",
      sessionId: "s-agui",
      context: DEFAULT_PROFILES[0].defaultContext!,
    });
    expect(turn.content).toBe("Ciao in streaming");
    expect(turn.graphSteps).toEqual(["agent_orchestrator"]);
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["X-Tenant-Id"]).toBe("agenzia-milano");
  });

  it("when bearerToken is set sends Authorization Bearer header instead of X-Tenant headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        trace_id: "trc_jwt",
        app_mode: "aws",
        topology: "single",
        model_id: "claude",
        model_tier: "economy",
        answer: "OK",
        runtime_ms: 10,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await spazicrmAdapter.sendMessage({
      profile: DEFAULT_PROFILES[0],
      prompt: "Ciao",
      sessionId: "s1",
      context: DEFAULT_PROFILES[0].defaultContext!,
      bearerToken: "eyJ.fake.token",
      idempotencyKey: "idem-1",
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer eyJ.fake.token");
    expect(headers["X-Tenant-Id"]).toBeUndefined();
    expect(headers["Idempotency-Key"]).toBe("idem-1");
  });

  it("when listing and calling MCP tools runs initialize handshake and propagates Mcp-Session-Id", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({
          "content-type": "application/json",
          "mcp-session-id": "sess-mcp-42",
        }),
        json: async () => ({
          jsonrpc: "2.0",
          id: "init-1",
          result: { protocolVersion: "2025-03-26" },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({}),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          jsonrpc: "2.0",
          id: "1",
          result: { tools: [{ name: "search_properties", description: "Cerca spazi" }] },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          jsonrpc: "2.0",
          id: "2",
          result: { content: [{ type: "text", text: '{"count":3}' }] },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const mcpProfile = DEFAULT_PROFILES.find((p) => p.adapter === "mcp-http")!;
    const auth = { profile: mcpProfile, context: DEFAULT_PROFILES[0].defaultContext! };
    const tools = await mcpHttpAdapter.listMcpTools!(auth);
    const callRes = await mcpHttpAdapter.callMcpTool!(auth, "search_properties", { city: "Milano" });

    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe("search_properties");
    expect(callRes.ok).toBe(true);
    expect(callRes.content).toEqual({ count: 3 });

    const [, listInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect((listInit.headers as Record<string, string>)["Mcp-Session-Id"]).toBe("sess-mcp-42");
    const [, callInit] = fetchMock.mock.calls[3] as [string, RequestInit];
    expect((callInit.headers as Record<string, string>)["Mcp-Session-Id"]).toBe("sess-mcp-42");
  });

  it("when MCP session expires with 404 re-initializes once and retries call", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json", "mcp-session-id": "sess-1" }),
        json: async () => ({ jsonrpc: "2.0", id: "init-1", result: {} }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({}),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ detail: "Session expired" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json", "mcp-session-id": "sess-2" }),
        json: async () => ({ jsonrpc: "2.0", id: "init-2", result: {} }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({}),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          jsonrpc: "2.0",
          id: "ok",
          result: { tools: [{ name: "list_apis", description: "Lista API" }] },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const mcpProfile = DEFAULT_PROFILES.find((p) => p.adapter === "mcp-http")!;
    const auth = { profile: mcpProfile, context: DEFAULT_PROFILES[0].defaultContext! };
    const tools = await mcpHttpAdapter.listMcpTools!(auth);

    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe("list_apis");
    const [, retryInit] = fetchMock.mock.calls[5] as [string, RequestInit];
    expect((retryInit.headers as Record<string, string>)["Mcp-Session-Id"]).toBe("sess-2");
  });

  it("when normalizing v2 SpaziCRM response maps pendingApproval and indirectInjectionNeutralized", () => {
    const turn = normalizeSpaziResponse({
      trace_id: "trc_v2",
      app_mode: "simulated",
      topology: "single",
      model_id: "claude",
      model_tier: "premium",
      answer: "Proposta in attesa di approvazione.",
      runtime_ms: 19,
      guardrails: {
        intervened: false,
        indirect_injection_neutralized: true,
        input: { action: "NONE" },
        output: { action: "NONE", grounding_score: 0.99 },
      },
      pending_approval: {
        id: "APR-001",
        summary: "Offerta OFF-104 sconto 8%",
        reason: "Sconto superiore al 5%",
        required_role: "manager",
        status: "pending",
        payload: { property_id: "OFF-104", discount_pct: 8 },
      },
    });

    expect(turn.guardrails?.indirectInjectionNeutralized).toBe(true);
    expect(turn.pendingApproval?.id).toBe("APR-001");
    expect(turn.pendingApproval?.requiredRole).toBe("manager");
    expect(turn.pendingApproval?.status).toBe("pending");
  });

  it("when calling v2 SpaziCRM endpoints sends decideApproval, simulateFinopsUsage and compareEvaluations", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          approval: {
            id: "APR-001",
            summary: "Offerta OFF-104",
            reason: "Sconto 8%",
            required_role: "manager",
            status: "approved",
            decided_by: "mgr-1",
            payload: {},
            result: { deal_id: "DEAL-777" },
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          tenant_id: "agenzia-milano",
          billing_plan: "Pro",
          monthly_fee_eur: 149,
          included_credits: 500,
          total_requests: 12,
          total_ai_credits_used: 550,
          overage_credits: 50,
          overage_eur: 2.5,
          total_invoice_preview_eur: 151.5,
          total_aws_cost_eur: 35,
          aws_cost_breakdown_eur: {},
          routing_and_cache_savings_eur: 0.5,
          gross_margin_eur: 116.5,
          gross_margin_pct: 76.9,
          margin_guard: {
            status: "DOWNGRADED_ECONOMY",
            budget_utilization_pct: 115,
            forced_economy_mode: true,
            throttled: false,
            message: "Downgraded",
          },
          chain_integrity_valid: true,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          timestamp: "2026-12-07T09:00:00Z",
          single: { topology: "single", app_mode: "simulated", total_cases: 12, passed_cases: 12, pass_rate_pct: 100, metrics: {}, quality_gates: {}, all_gates_passed: true, results: [] },
          multi: { topology: "multi", app_mode: "simulated", total_cases: 12, passed_cases: 12, pass_rate_pct: 100, metrics: {}, quality_gates: {}, all_gates_passed: true, results: [] },
          deltas: { pass_rate_pct_delta: 0, tool_accuracy_f1_delta: 0, avg_latency_ms_delta: 1.2, avg_aws_cost_eur_delta: 0.0001 },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const auth = { profile: DEFAULT_PROFILES[0], context: DEFAULT_PROFILES[0].defaultContext! };
    const approved = await spazicrmAdapter.decideApproval!(auth, "APR-001", "approve");
    expect(approved.status).toBe("approved");
    expect(approved.result?.deal_id).toBe("DEAL-777");

    const sim = await spazicrmAdapter.simulateFinopsUsage!(auth, "downgrade_economy");
    expect(sim.margin_guard.status).toBe("DOWNGRADED_ECONOMY");

    const cmp = await spazicrmAdapter.compareEvaluations!(auth);
    expect(cmp.single.all_gates_passed).toBe(true);
    expect(cmp.deltas.avg_latency_ms_delta).toBe(1.2);
  });

  it("when invoking genericRestAdapter normalizes OpenAI-style choices payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          choices: [{ message: { content: "Risposta da endpoint generico" } }],
        }),
      }),
    );

    const turn = await genericRestAdapter.sendMessage({
      profile: {
        ...DEFAULT_PROFILES[2],
        adapter: "generic-rest",
        chatPath: "/v1/chat/completions",
      },
      prompt: "Test",
      sessionId: "s-gen",
      context: DEFAULT_PROFILES[0].defaultContext!,
    });

    expect(turn.content).toBe("Risposta da endpoint generico");
    expect(isValidHttpUrl("http://localhost:8000")).toBe(true);
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
  });
});

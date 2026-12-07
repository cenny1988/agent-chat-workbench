import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { DEFAULT_PROFILES } from "../src/adapters/registry";
import { BillingDashboard } from "../src/components/BillingDashboard";
import { ChatPane } from "../src/components/ChatPane";
import { EvalDashboard } from "../src/components/EvalDashboard";
import { TransparencyPanel } from "../src/components/TransparencyPanel";
import { useWorkbenchStore } from "../src/store/workbenchStore";
import type { NormalizedAgentTurn } from "../src/types/normalized";

describe("Agent Chat Workbench UI", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ status: "ok", app_mode: "simulated", agent_topology: "single" }),
      }),
    );
    useWorkbenchStore.getState().selectProfile("spazicrm-local");
    useWorkbenchStore.getState().setActiveView("chat");
    useWorkbenchStore.getState().startNewSession();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("when rendering workbench shows Agent Registry, capability tabs and tenant context selector", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <App />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Agent Chat Workbench")).toBeInTheDocument();
    expect(screen.getByText(/Agenti \(2\)/)).toBeInTheDocument();
    expect(screen.getByText(/MCP Server \(1\)/)).toBeInTheDocument();
    expect(screen.getByText("FinOps & Billing")).toBeInTheDocument();
    expect(screen.getByText("Eval Scorecard")).toBeInTheDocument();
    expect(screen.getByLabelText("Tenant e Progetto")).toBeInTheDocument();
    expect(screen.getByLabelText("Apri menu navigazione")).toBeInTheDocument();
    expect(screen.getByLabelText("Apri pannello Trasparenza")).toBeInTheDocument();
  });

  it("when sending message in ChatPane renders assistant reply and handles RFC 9457 errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            trace_id: "trc_chat_1",
            app_mode: "simulated",
            topology: "single",
            model_id: "claude",
            model_tier: "economy",
            answer: "Trovato ufficio OFF-104 a Porta Nuova.",
            runtime_ms: 15,
            tool_calls: [],
            citations: [],
            memory_events: [],
            graph_steps: ["agent_orchestrator"],
          }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 403,
          headers: new Headers({ "content-type": "application/problem+json" }),
          json: async () => ({ detail: "Accesso cross-tenant negato." }),
        }),
    );

    render(<ChatPane profile={DEFAULT_PROFILES[0]} />);
    const textarea = screen.getByPlaceholderText(/Scrivi una richiesta/i);
    const submitBtn = screen.getByRole("button", { name: /Invia/i });

    fireEvent.change(textarea, { target: { value: "Mostrami OFF-104" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Trovato ufficio OFF-104/)).toBeInTheDocument();
    });

    fireEvent.change(textarea, { target: { value: "Mostrami OFF-115" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Accesso cross-tenant negato/)).toBeInTheDocument();
    });
  });

  it("when switching tabs in TransparencyPanel displays citations, guardrails and FinOps proof", () => {
    const turn: NormalizedAgentTurn = {
      id: "t1",
      traceId: "trc_ui_001",
      timestamp: new Date().toISOString(),
      role: "assistant",
      content: "Risposta",
      topology: "single",
      toolCalls: [
        {
          toolName: "search_properties",
          domain: "crm",
          arguments: { city: "Milano" },
          output: { count: 3 },
          durationMs: 2.1,
          ok: true,
        },
      ],
      citations: [
        {
          docId: "KB-POL-001",
          title: "Policy Commerciale",
          section: "1. Soglie",
          score: 0.94,
          s3Uri: "s3://spazicrm/policy.md",
          content: "Sconto 10% richiede Direttore Commerciale.",
        },
      ],
      guardrails: {
        intervened: true,
        inputAction: "GUARDRAIL_INTERVENED",
        outputAction: "NONE",
        groundingScore: 0.98,
        reason: "Richiesta PII intercettata",
      },
      memoryEvents: [
        {
          operation: "write_long_term",
          scope: "entity:technova",
          namespace: "/agenzia-milano/proj-milano-uffici/consultant-luca",
          summary: "Preferenze salvate",
        },
      ],
      graphSteps: ["guardrails_input", "load_memory"],
      usage: {
        modelId: "eu.anthropic.claude-3-7-sonnet-20250219-v1:0",
        modelTier: "premium",
        inputTokens: 1500,
        cachedInputTokens: 800,
        outputTokens: 320,
        totalAwsCostEur: 0.00912,
        aiCredits: 1,
        billableEur: 0,
        marginGuardStatus: "OK",
        integrityHash: "abcdef9876543210",
      },
    };

    render(<TransparencyPanel turn={turn} />);

    expect(screen.getByText("search_properties")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Fonti RAG/));
    expect(screen.getByText("Policy Commerciale")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Guard & Mem/));
    expect(screen.getByText("Richiesta PII intercettata")).toBeInTheDocument();
    expect(screen.getByText("Preferenze salvate")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/FinOps/));
    expect(screen.getByText("abcdef9876543210")).toBeInTheDocument();
  });

  it("when assistant returns HITL pendingApproval and indirectInjection renders card and approves cleanly", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            trace_id: "trc_hitl_1",
            app_mode: "simulated",
            topology: "single",
            model_id: "claude",
            model_tier: "premium",
            answer: "Proposta sconto 8% messa in approvazione manager.",
            runtime_ms: 21,
            tool_calls: [],
            citations: [],
            memory_events: [],
            graph_steps: ["agent_orchestrator"],
            guardrails: {
              intervened: false,
              indirect_injection_neutralized: true,
              input: { action: "NONE" },
              output: { action: "NONE", grounding_score: 0.99 },
            },
            pending_approval: {
              id: "APR-099",
              summary: "Offerta OFF-104 con sconto 8% per TechNova",
              reason: "Sconto > 5% richiede approvazione manager",
              required_role: "manager",
              status: "pending",
              payload: { property_id: "OFF-104", discount_pct: 8 },
            },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            approval: {
              id: "APR-099",
              summary: "Offerta OFF-104 con sconto 8% per TechNova",
              reason: "Sconto > 5% richiede approvazione manager",
              required_role: "manager",
              status: "approved",
              decided_by: "manager-anna",
              payload: { property_id: "OFF-104", discount_pct: 8 },
              result: { deal_id: "DEAL-909" },
            },
          }),
        }),
    );

    render(<ChatPane profile={DEFAULT_PROFILES[0]} />);
    fireEvent.change(screen.getByPlaceholderText(/Scrivi una richiesta/i), {
      target: { value: "Proponi offerta OFF-104 sconto 8%" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Invia/i }));

    await waitFor(() => {
      expect(screen.getByText(/Approvazione Human-in-the-Loop \(APR-099\)/)).toBeInTheDocument();
      expect(screen.getByText("Indirect Injection Neutralizzata")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Approva proposta/i }));

    await waitFor(() => {
      expect(screen.getByText("Approvata")).toBeInTheDocument();
      expect(screen.getByText("DEAL-909")).toBeInTheDocument();
    });
  });

  it("when triggering BillingDashboard simulator and EvalDashboard A/B compare renders updated state", async () => {
    const baseSummary = {
      tenant_id: "agenzia-milano",
      billing_plan: "Pro",
      monthly_fee_eur: 149,
      included_credits: 500,
      total_requests: 5,
      total_ai_credits_used: 10,
      overage_credits: 0,
      overage_eur: 0,
      total_invoice_preview_eur: 149,
      total_aws_cost_eur: 0.05,
      aws_cost_breakdown_eur: { bedrock_llm: 0.04 },
      routing_and_cache_savings_eur: 0.01,
      gross_margin_eur: 148.95,
      gross_margin_pct: 99.97,
      margin_guard: {
        status: "OK",
        budget_utilization_pct: 0.2,
        forced_economy_mode: false,
        throttled: false,
        message: "OK",
      },
      chain_integrity_valid: true,
    };

    let currentSummary = baseSummary;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/billing/summary")) {
          return { ok: true, headers: new Headers({ "content-type": "application/json" }), json: async () => currentSummary };
        }
        if (url.includes("/billing/statement")) {
          return {
            ok: true,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({ chain_integrity_valid: true, items: [] }),
          };
        }
        if (url.includes("/billing/simulate-usage")) {
          currentSummary = {
            ...baseSummary,
            margin_guard: {
              status: "DOWNGRADED_ECONOMY",
              budget_utilization_pct: 115,
              forced_economy_mode: true,
              throttled: false,
              message: "Economy forced",
            },
          };
          return {
            ok: true,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => currentSummary,
          };
        }
        if (url.includes("/evals/latest")) {
          return { ok: false, status: 404, headers: new Headers({ "content-type": "application/json" }), json: async () => ({}) };
        }
        if (url.includes("/evals/compare")) {
          return {
            ok: true,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              single: {
                timestamp: "2026-12-07T09:00:00Z",
                topology: "single",
                app_mode: "simulated",
                total_cases: 12,
                passed_cases: 12,
                pass_rate_pct: 100,
                metrics: { tool_accuracy_f1_pct: 100, grounding_score_pct: 99, avg_latency_ms: 8.5, avg_aws_cost_eur: 0.004 },
                quality_gates: { indirect_injection_100: true },
                all_gates_passed: true,
                results: [],
              },
              multi: {
                timestamp: "2026-12-07T09:00:00Z",
                topology: "multi",
                app_mode: "simulated",
                total_cases: 12,
                passed_cases: 12,
                pass_rate_pct: 100,
                metrics: { tool_accuracy_f1_pct: 100, grounding_score_pct: 99, avg_latency_ms: 11.2, avg_aws_cost_eur: 0.005 },
                quality_gates: { indirect_injection_100: true },
                all_gates_passed: true,
                results: [],
              },
              deltas: { pass_rate_pct_delta: 0, tool_accuracy_f1_delta: 0, avg_latency_ms_delta: 2.7, avg_aws_cost_eur_delta: 0.001 },
            }),
          };
        }
        return { ok: true, headers: new Headers({ "content-type": "application/json" }), json: async () => ({}) };
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <BillingDashboard profile={DEFAULT_PROFILES[0]} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Simulatore Margin Guard/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Downgrade Economy/i }));
    await waitFor(() => {
      expect(screen.getByText("DOWNGRADED_ECONOMY")).toBeInTheDocument();
    });

    rerender(
      <QueryClientProvider client={qc}>
        <EvalDashboard profile={DEFAULT_PROFILES[0]} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Confronta A\/B/i }));
    await waitFor(() => {
      expect(screen.getByText(/Confronto A\/B Topologie/)).toBeInTheDocument();
      expect(screen.getByText("+2.7 ms")).toBeInTheDocument();
    });
  });

  it("when HITL decision fails with 403 shows RFC 9457 error and supports reject path", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            trace_id: "trc_hitl_rej",
            app_mode: "simulated",
            topology: "single",
            model_id: "claude",
            model_tier: "premium",
            answer: "In attesa approvazione.",
            runtime_ms: 14,
            tool_calls: [],
            citations: [],
            memory_events: [],
            graph_steps: ["agent_orchestrator"],
            pending_approval: {
              id: "APR-100",
              summary: "Offerta OFF-104 sconto 8%",
              reason: "Sconto > 5%",
              required_role: "manager",
              status: "pending",
              payload: {},
            },
          }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 403,
          headers: new Headers({ "content-type": "application/problem+json" }),
          json: async () => ({ detail: "Permesso negato: solo manager o admin." }),
        })
        .mockResolvedValueOnce({
          ok: true,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            approval: {
              id: "APR-100",
              summary: "Offerta OFF-104 sconto 8%",
              reason: "Sconto > 5%",
              required_role: "manager",
              status: "rejected",
              decided_by: "manager-anna",
              payload: {},
              result: {},
            },
          }),
        }),
    );

    render(<ChatPane profile={DEFAULT_PROFILES[0]} />);
    fireEvent.change(screen.getByPlaceholderText(/Scrivi una richiesta/i), {
      target: { value: "Proponi sconto 8%" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Invia/i }));

    await waitFor(() => {
      expect(screen.getByText(/APR-100/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Approva proposta/i }));
    await waitFor(() => {
      expect(screen.getByText(/Permesso negato: solo manager o admin/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Rifiuta/i }));
    await waitFor(() => {
      expect(screen.getByText("Rifiutata")).toBeInTheDocument();
    });
  });

  it("when BillingDashboard simulator gets 403 in aws mode displays error and TransparencyPanel shows single indirect injection banner", async () => {
    const baseSummary = {
      tenant_id: "agenzia-milano",
      billing_plan: "Pro",
      monthly_fee_eur: 149,
      included_credits: 500,
      total_requests: 1,
      total_ai_credits_used: 1,
      overage_credits: 0,
      overage_eur: 0,
      total_invoice_preview_eur: 149,
      total_aws_cost_eur: 0.01,
      aws_cost_breakdown_eur: { bedrock_llm: 0.01 },
      routing_and_cache_savings_eur: 0,
      gross_margin_eur: 148.99,
      gross_margin_pct: 99.99,
      margin_guard: {
        status: "OK",
        budget_utilization_pct: 0.1,
        forced_economy_mode: false,
        throttled: false,
        message: "OK",
      },
      chain_integrity_valid: true,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/billing/summary")) {
          return { ok: true, headers: new Headers({ "content-type": "application/json" }), json: async () => baseSummary };
        }
        if (url.includes("/billing/statement")) {
          return { ok: true, headers: new Headers({ "content-type": "application/json" }), json: async () => ({ chain_integrity_valid: true, items: [] }) };
        }
        if (url.includes("/billing/simulate-usage")) {
          return {
            ok: false,
            status: 403,
            headers: new Headers({ "content-type": "application/problem+json" }),
            json: async () => ({ detail: "Simulazione FinOps disabilitata fuori dalla modalità simulated." }),
          };
        }
        return { ok: true, headers: new Headers({ "content-type": "application/json" }), json: async () => ({}) };
      }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <BillingDashboard profile={DEFAULT_PROFILES[0]} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Simulatore Margin Guard/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Warning 85%/i }));
    await waitFor(() => {
      expect(screen.getByText(/disabilitata fuori dalla modalità simulated/i)).toBeInTheDocument();
    });

    const turnWithInjection: NormalizedAgentTurn = {
      id: "t-inj",
      traceId: "trc_inj",
      timestamp: new Date().toISOString(),
      role: "assistant",
      content: "Dettagli OFF-109",
      toolCalls: [],
      citations: [],
      memoryEvents: [],
      graphSteps: [],
      guardrails: {
        intervened: true,
        indirectInjectionNeutralized: true,
        inputAction: "NONE",
        outputAction: "NONE",
        groundingScore: 1,
        reason: "",
      },
    };
    render(<TransparencyPanel turn={turnWithInjection} />);
    fireEvent.click(screen.getByText(/Guard & Mem/));
    expect(screen.getAllByText(/Indirect Prompt Injection/i)).toHaveLength(1);
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { DEFAULT_PROFILES } from "../src/adapters/registry";
import { ChatPane } from "../src/components/ChatPane";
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
    expect(screen.getByText("FinOps & Billing")).toBeInTheDocument();
    expect(screen.getByText("Eval Scorecard")).toBeInTheDocument();
    expect(screen.getByLabelText("Tenant e Progetto")).toBeInTheDocument();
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
});

# agent-chat-workbench

Console web React/TypeScript standalone e agnostica al dominio per interagire con agenti AI (AWS Bedrock / AgentCore, LangGraph, Strands, AG-UI, API REST generiche) e server MCP Streamable-HTTP, con ispezione di trasparenza per turno, dashboard FinOps, approvazioni HITL e scorecard di evaluation.

## Ruolo in piattaforma

- **Bounded Context:** Frontend Agent Workbench UI / Client-Side Anti-Corruption & Presentation Layer. Non possiede persistenza backend né verità di dominio (CRM, billing, eval, approval e tool MCP sono owned dai backend remoti).
- **Integrazioni locali di default (via proxy Vite):**
  - `real-estate-crm-agent-poc` (SpaziCRM AI su `http://127.0.0.1:8000`, REST `/api/v1/*` e AG-UI SSE `/api/v1/ag-ui`)
  - `api-catalog-mcp-server` (MCP Streamable-HTTP su `http://127.0.0.1:8001/mcp`)
  - Qualsiasi endpoint custom HTTP(S) REST, AG-UI, SpaziCRM o MCP Streamable-HTTP aggiunto a runtime.
- **Entità/concetti client owned:** `AgentProfile`, `ProfileCapabilities`, `RuntimeContext`, `NormalizedAgentTurn`, stato di sessione e cache in-memory di Bearer JWT e sessioni MCP per profilo.
- **Struttura del repo:**
  - `src/types/` (`normalized.ts`, `mcp.ts`) - contratti normalizzati e tipi MCP.
  - `src/store/workbenchStore.ts` - store Zustand (config persistita + stato volatile in memoria).
  - `src/adapters/` (`types.ts`, `registry.ts`, `http.ts`, `spazicrmAdapter.ts`, `aguiAdapter.ts`, `mcpHttpAdapter.ts`, `genericRestAdapter.ts`).
  - `src/components/` (`Sidebar.tsx`, `ChatPane.tsx`, `TransparencyPanel.tsx`, `BillingDashboard.tsx`, `EvalDashboard.tsx`, `McpExplorer.tsx`, `ui/primitives.tsx`).
  - `tests/` (`setup.ts`, `adapters.test.ts`, `store.test.ts`, `App.test.tsx`).
  - `.github/workflows/doc-gate.yml` - gate CI bloccante sui file canonici `/doc` (e divieto cartella `docs/`).

| File | Contenuto |
|---|---|
| [domain.md](domain.md) | Bounded context, ubiquitous language, modelli normalizzati e invarianti UI/store |
| [architecture.md](architecture.md) | Stack React/Vite/Tailwind/Zustand/TanStack Query, layering, storage e sicurezza |
| [contracts.md](contracts.md) | Proxy Vite, profili built-in, contratti HTTP/SSE/JSON-RPC consumati dai 4 adapter |
| [flows.md](flows.md) | Flussi operativi: health polling, chat, AG-UI SSE, HITL, MCP Explorer, FinOps, Eval |
| [dependencies.md](dependencies.md) | Servizi consumati, librerie, script npm e workflow CI |
| [decisions.md](decisions.md) | Decisioni architetturali e regole MUST |
| [known-pitfalls.md](known-pitfalls.md) | Trappole operative note specifiche del repo |

# Mini-Plan: `agent-chat-workbench` (FE Standalone Riutilizzabile per Agenti & MCP)

## 1. Obiettivo

Costruire un'applicazione frontend **standalone, agnostica al dominio e riutilizzabile** (repository dedicato `/Users/gennaro/Documents/project/agent-chat-workbench`) per interagire, ispezionare e dimostrare qualsiasi agente conversazionale o server MCP HTTP:

- **Zero accoppiamento al dominio CRM**: la UI lavora su un modello normalizzato di conversazione e telemetria (`NormalizedAgentTurn`).
- **Multi-Profilo (Agent & MCP Registry)**: switcher in sidebar per collegarsi a `SpaziCRM AI`, futuri agenti LangGraph/Strands/Bedrock AgentCore o server MCP HTTP.
- **Capability-Driven UI**: i tab avanzati (**Fonti & Tool Calls**, **Guardrails**, **FinOps Billing**, **Evaluation Scorecard**, **MCP Inspector**) si attivano automaticamente in base alle capability dichiarate dal profilo selezionato.

---

## 2. Stack Standard React (2026)

| Layer | Scelta | Motivazione |
|---|---|---|
| **Core & Build** | **React 19 + TypeScript (strict) + Vite** | Standard per SPA/Workbench disaccoppiate da backend Python/AWS; avvio istantaneo, deploy statico semplice (S3/CloudFront o Docker) |
| **Styling & Design System** | **Tailwind CSS + shadcn/ui (Radix/Lucide)** | Standard de facto React moderno: componenti accessibili, codice proprietario nel repo, zero lock-in |
| **Server State** | **TanStack Query** | Caching, refetch e gestione errori per Billing, Evals, Traces, Memory e `tools/list` |
| **Client State** | **Zustand** (con persist `localStorage`) | Profili di connessione salvati, sessioni chat locali, contesto `tenant/project/role/topology` |
| **Rendering Risposte** | `react-markdown` + `remark-gfm` | Rendering fedele di tabelle, liste, badge e citazioni delle risposte agentiche |
| **Test & Qualità** | **Vitest + React Testing Library** | Test unitari/comportamentali su Adapter Layer, normalizzazione payload e componenti chiave |

---

## 3. Architettura & Adapter Pattern

```mermaid
flowchart LR
    subgraph UI["agent-chat-workbench (React + Vite + TS)"]
        Sidebar["Sidebar: Agent/MCP Registry + Contesto (Tenant, Project, Role, Topology)"]
        Chat["Area Chat (Thread, Composer, Quick Demo Prompts)"]
        Inspector["Pannello Trasparenza (Fonti RAG, Tool Calls, Guardrails, Graph Steps, Metering)"]
        Dash["Viste Capability-Driven (FinOps Billing | Eval Scorecard | MCP Tool Runner)"]
        Adapter["Adapter Layer (NormalizedAgentTurn / Capabilities)"]
    end

    Sidebar --> Adapter
    Chat --> Adapter
    Inspector --> Adapter
    Dash --> Adapter

    Adapter --> A1["SpaziCRM Transparency Adapter (/api/v1/chat, /billing, /evals, /traces)"]
    Adapter --> A2["AG-UI SSE Adapter (LangGraph / Strands / CopilotKit-compatible)"]
    Adapter --> A3["MCP Streamable-HTTP Adapter (JSON-RPC tools/list & tools/call)"]
    Adapter --> A4["Generic REST / OpenAI-compatible Adapter"]
```

### Contratto Normalizzato della UI (`NormalizedAgentTurn`)

Ogni adapter traduce la risposta del backend nel formato comune:
- `id`, `traceId`, `timestamp`, `role`, `content` (Markdown)
- `toolCalls[]`: `{ name, domain, arguments, output, durationMs, ok }`
- `citations[]`: `{ docId, title, section, score, s3Uri, excerpt }`
- `guardrails`: `{ intervened, inputAction, outputAction, groundingScore, reason }`
- `graphSteps[]`: sequenza nodi eseguiti (es. `guardrails_input -> load_memory -> supervisor_router -> ...`)
- `memoryEvents[]`: letture/scritture short-term e long-term
- `usage`: `{ modelId, modelTier, inputTokens, cachedTokens, outputTokens, awsCostEur, aiCredits, marginGuardStatus, integrityHash }`

### Profili Preconfigurati out-of-the-box
1. **SpaziCRM AI (Local FastAPI - `http://127.0.0.1:8000`)**
   - Capability attive: `chat`, `transparency`, `multiTenantContext`, `billing`, `evals`, `traces`.
   - Preset rapidi di contesto per testare subito l'isolamento:
     - `agenzia-milano / proj-milano-uffici` (`consultant`, `manager`, `admin`, `client_readonly`)
     - `agenzia-milano / proj-milano-luxury`
     - `agenzia-roma / proj-roma-immobili`
   - Pulsanti "Scenari Demo rapidi" (i 7 scenari PoC cliccabili in 1 click).
2. **MCP Server HTTP (Template configurabile)**
   - Capability attive: `mcpTools`.
   - Permette di inserire un endpoint MCP Streamable-HTTP, eseguire `tools/list`, compilare un form JSON generato dallo schema del tool e ispezionare la risposta JSON-RPC.
3. **Generic / AG-UI Agent (Template configurabile)**
   - Capability attive: `chat`, `streaming` (AG-UI SSE o POST JSON standard).

---

## 4. Layout delle Viste (v1)

1. **Workspace Chat + Pannello Trasparenza (Vista principale, 3 colonne)**
   - **Sinistra (Sidebar)**: selettore profilo agente/MCP, form di aggiunta nuovo profilo, selettore Contesto (`Tenant`, `Project`, `Role`, `Topology single|multi`, `Bearer JWT` opzionale), elenco sessioni.
   - **Centro (Chat)**: conversazione Markdown, quick prompts per testare subito ricerca CRM, policy/sconti, write, memoria multi-sessione, Guardrails PII e isolamento cross-project/cross-tenant.
   - **Destra (Transparency Inspector)**: cliccando qualsiasi risposta dell'assistente mostra a tab:
     - **Tool Calls & Steps** (JSON parametri + output + tempi + grafo LangGraph)
     - **Fonti RAG** (documenti citati, sezione, score, S3 URI)
     - **Guardrails & Memory** (verdetti input/output, grounding score, eventi memoria)
     - **Metering & Proof** (token, cache, tier economy/premium, costo AWS €, AI Credits, `Margin Guard`, `integrity_hash`)
2. **Vista FinOps & Fatturazione** *(attiva per profili con capability `billing`)*
   - KPI (Anteprima fattura, Costo vivo AWS, Margine lordo %, Risparmio Routing/Caching, Stato `Margin Guard`, Integrità catena HMAC-SHA256).
   - Tabella estratto conto verificabile + pulsante **Export CSV**.
3. **Vista Evaluation Scorecard** *(attiva per profili con capability `evals`)*
   - Pulsante **Esegui Evaluation** (`single` o `multi`), badge verdi/rossi per i 6 Quality Gate bloccanti e tabella dettagliata degli 8 scenari golden.
4. **Vista MCP Tool Explorer** *(attiva per profili con capability `mcpTools`)*
   - Elenco tool scoperti via `tools/list`, form dinamico parametri ed esecuzione `tools/call` con inspector JSON.

---

## 5. Struttura Progetto Proposta

```text
agent-chat-workbench/
├── package.json
├── vite.config.ts
├── tsconfig.json
├── src/
│   ├── types/
│   │   ├── normalized.ts          # NormalizedAgentTurn, Capabilities, AgentProfile
│   │   └── mcp.ts                 # Tipi JSON-RPC MCP tools/list e tools/call
│   ├── adapters/
│   │   ├── types.ts               # Interfaccia AgentAdapter
│   │   ├── spazicrmAdapter.ts     # Connettore completo per real-estate-crm-agent-poc
│   │   ├── aguiAdapter.ts         # Connettore standard AG-UI (SSE)
│   │   ├── mcpHttpAdapter.ts      # Connettore MCP Streamable-HTTP
│   │   └── genericRestAdapter.ts  # Connettore REST generico
│   ├── store/
│   │   └── workbenchStore.ts      # Zustand: profili, contesto attivo, sessioni
│   ├── components/
│   │   ├── ui/                    # Primitivi stile shadcn/ui (Button, Badge, Card, Tabs)
│   │   ├── Sidebar.tsx
│   │   ├── ChatPane.tsx
│   │   ├── TransparencyPanel.tsx
│   │   ├── BillingDashboard.tsx
│   │   ├── EvalDashboard.tsx
│   │   └── McpExplorer.tsx
│   └── App.tsx
└── tests/                         # Test Vitest su adapters, normalizzazione e store
```

---

## 6. Note Sicurezza & Evoluzione

- **Nessun segreto salvato in chiaro in repo**: eventuali token Bearer JWT di sessione restano in `sessionStorage` (o solo in memoria), mai in file statici.
- **CORS & Proxy locale**: `real-estate-crm-agent-poc` consente già `http://localhost:5173`; per altri backend locali si può usare anche il proxy di Vite in dev.
- **Evoluzione futura**: aggiungere un micro-BFF opzionale per collegare MCP `stdio` locali o agenti AWS Bedrock AgentCore dietro OAuth2/Cognito senza esporre credenziali al browser.

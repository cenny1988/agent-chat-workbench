# Agent Chat Workbench

Console conversazionale React standalone, agnostica al dominio e riutilizzabile per **agenti AI** (AWS Bedrock / AgentCore, LangGraph, Strands, AG-UI) e **MCP Server Streamable-HTTP**.

## Stack

- **React 19 + TypeScript (strict) + Vite**
- **Tailwind CSS v4 + componenti stile shadcn/ui + Lucide Icons**
- **TanStack Query** (server state) + **Zustand** (profili, sessioni e contesto client)
- **Vitest + React Testing Library**

## Adapter supportati

1. **`spazicrm`** (default pronto su `http://127.0.0.1:8000`): Chat + Selettore Tenant/Progetto/Ruolo/Topologia + pannello **Trasparenza** (Tool Calls, LangGraph Steps, Fonti RAG, Guardrails, Memory, FinOps/HMAC) + **FinOps Billing Dashboard** + **Evaluation Scorecard**.
2. **`ag-ui`**: connettore standard **AG-UI SSE** per agenti LangGraph/Strands/CopilotKit.
3. **`mcp-http`**: **MCP Tool Explorer** diretto (`tools/list` + `tools/call` JSON-RPC 2.0).
4. **`generic-rest`**: connettore JSON/OpenAI-compatible per qualsiasi chat API custom.

## Avvio rapido

```bash
npm install
npm run dev
```

Apri `http://localhost:5173`. Per collegarla subito alla PoC **SpaziCRM AI**, avvia in un altro terminale:

```bash
cd ../real-estate-crm-agent-poc
uv run spazicrm serve
```

### Collegamento live a `api-catalog-mcp-server` + `api-catalog-service` (Scenario MCP Server)

Il profilo **API Catalog MCP Server** è preconfigurato sul proxy Vite `/proxy/apigw-mcp` verso `http://127.0.0.1:8001/mcp` con handshake standard MCP (`initialize` + `Mcp-Session-Id`). Per provarlo dal vivo, avvia il Catalog Service (`:8003`) e l'adapter MCP (`:8001`):

```bash
# Terminale A — Catalog Service (porta 8003)
cd ../api-catalog-service
CATALOG_PUBLISH_TOKEN=dev-catalog-publish-token-change-in-prod-32b uv run api-catalog serve --port 8003

# Terminale B — MCP Server adapter (porta 8001)
cd ../api-catalog-mcp-server
CATALOG_SERVICE_URL=http://127.0.0.1:8003 MCP_TRANSPORT=streamable-http MCP_PORT=8001 uv run api-catalog-mcp-server
```

Poi seleziona **API Catalog MCP Server** nella sezione **MCP Server** della sidebar e apri la vista **MCP Explorer**.

### Scenari avanzati v2 supportati

- **Human-in-the-Loop (HITL)**: card inline Approva / Rifiuta in chat con enforcement RBAC (`manager` / `admin`) e creazione atomica del Deal.
- **Indirect Prompt Injection Defense**: badge dedicato in chat e nel pannello Guardrails quando un payload malevolo nei dati CRM viene neutralizzato.
- **Simulatore FinOps Margin Guard**: pulsanti live (`Warning 85%`, `Downgrade Economy 115%`, `Throttle 160%`, `Reset Mese`) nella tab **FinOps & Billing** (attivo solo in `APP_MODE=simulated`).
- **Confronto A/B Topologie**: scorecard affiancata `single` vs `multi` nella tab **Eval Scorecard**.

## Test e Build

```bash
npm test
npm run typecheck
npm run build
```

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

## Test e Build

```bash
npm test
npm run typecheck
npm run build
```

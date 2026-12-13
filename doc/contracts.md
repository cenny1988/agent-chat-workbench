# Contracts

## Superficie esposta

Nessuna API esposta (SPA client-side servita su `http://localhost:5173` in dev o come bundle statico in `dist/`). Nessuna variabile `import.meta.env` / `process.env` è letta dal codice sorgente.

## Proxy Vite in sviluppo (`vite.config.ts`)

| Prefisso client | Target upstream | Note |
|---|---|---|
| `/api/*` | `http://127.0.0.1:8000/api/*` | `changeOrigin: true` (SpaziCRM AI backend) |
| `/proxy/apigw-mcp*` | `http://127.0.0.1:8001/mcp*` | `changeOrigin: true`, riscrittura prefisso -> `/mcp` (`api-catalog-mcp-server`) |

## Profili built-in (`src/adapters/registry.ts`)

| ID | Adapter | `baseUrl` | `chatPath` | Capacità chiave |
|---|---|---|---|---|
| `spazicrm-local` | `spazicrm` | `""` | `/api/v1/chat` | `chat`, `transparency`, `multiTenantContext`, `billing`, `evals` (11 quickPrompts) |
| `apigw-catalog-mcp` | `mcp-http` | `""` | `/proxy/apigw-mcp` | `mcpTools` (`multiTenantContext: false`) |
| `agui-agent-template` | `ag-ui` | `""` | `/api/v1/ag-ui` | `chat`, `streaming`, `multiTenantContext` (3 quickPrompts) |

## Contratti consumati per adapter

### 1. `spazicrmAdapter` (`src/adapters/spazicrmAdapter.ts`)

Header: `Content-Type: application/json`, più `Authorization: Bearer <jwt>` oppure `X-Tenant-Id`, `X-Project-Id`, `X-Actor-Id`, `X-Actor-Role`. `sendMessage` aggiunge `Idempotency-Key: ui-<uuid>`.

- `GET ${base}/api/v1/health` -> `{ status, app_mode, agent_topology }`
- `POST ${base}${chatPath}` -> `{ prompt, session_id, topology }` -> `RawSpaziChatResponse`
- `POST ${base}/api/v1/approvals/{approvalId}/decision` -> `{ decision: "approve" \| "reject", comment }` -> `{ approval }`
- `GET ${base}/api/v1/billing/summary?scope_project_only={bool}` -> `BillingSummaryData`
- `GET ${base}/api/v1/billing/statement?format=json&scope_project_only={bool}` -> `{ chain_integrity_valid, items }`
- `GET ${base}/api/v1/billing/statement?format=csv&scope_project_only={bool}` -> `text/csv`
- `POST ${base}/api/v1/billing/simulate-usage` -> `{ level: FinopsSimLevel }` -> `BillingSummaryData`
- `GET ${base}/api/v1/evals/latest` -> `EvalReportData` (`404` trattato come `null`)
- `POST ${base}/api/v1/evals/run` -> `{ topology }` -> `EvalReportData`
- `POST ${base}/api/v1/evals/compare` -> `EvalComparisonData`

### 2. `aguiAdapter` (`src/adapters/aguiAdapter.ts` - AG-UI SSE)

- Health: `GET ${base}/api/v1/health` (se `chatPath` inizia con `/api/v1/`) altrimenti `GET ${base}/health`.
- Chat: `POST ${base}${chatPath}` (`Accept: text/event-stream, application/json`), body `{ threadId, runId, messages: [{ id, role: "user", content }], state: { tenantId, projectId, topology } }`.
- Eventi SSE `data:` gestiti: `TEXT_MESSAGE_CONTENT`, `STEP_STARTED`, `TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_RESULT`, `RUN_ERROR`, sentinella `[DONE]`.

### 3. `mcpHttpAdapter` (`src/adapters/mcpHttpAdapter.ts` - MCP Streamable-HTTP JSON-RPC 2.0)

- Target: `POST ${base}${chatPath}`, header `Accept: application/json, text/event-stream`, opzionale `Mcp-Session-Id`, auth Bearer o `X-*`.
- Handshake: `initialize` (`protocolVersion: "2025-03-26"`, `clientInfo: { name: "agent-chat-workbench", version: "0.1.0" }`) -> salva `mcp-session-id` -> invia `notifications/initialized`.
- Metodi RPC: `tools/list` e `tools/call` (`{ name, arguments }`). Supporta risposte `application/json` e `text/event-stream`.
- Sintassi chat diretta: `tool_name {"key": "value"}`.

### 4. `genericRestAdapter` (`src/adapters/genericRestAdapter.ts`)

- Health: `GET ${base}/health`.
- Chat: `POST ${base}${chatPath}` (default `/chat`), opzionale `Authorization: Bearer <token>`, body `{ prompt, message, session_id }`. Estrae testo in ordine: `answer`, `response`, `content`, `message`, `choices[0].message.content`, `JSON.stringify(data)`.

## Gestione errori HTTP (`parseProblemDetail`)

Supporta RFC 9457 `application/problem+json` ed errori JSON generici (`detail ?? error ?? message ?? title ?? "HTTP <status>"`), con fallback ai primi 240 caratteri del body testuale.

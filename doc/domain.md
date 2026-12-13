# Domain

## Bounded Context

**Agent Workbench UI / Client-Side Anti-Corruption Layer.** Normalizza protocolli eterogenei (SpaziCRM REST, AG-UI SSE, MCP Streamable-HTTP, REST generico) in un modello di turno unico (`NormalizedAgentTurn`) e gestisce la configurazione client multi-profilo e multi-tenant senza possedere storage backend.

## Ubiquitous Language

| Termine | Significato nel contesto |
|---|---|
| **AgentProfile** | Configurazione di connessione (`id`, `name`, `description`, `adapter`, `baseUrl`, `chatPath`, `capabilities`, `defaultContext`, `quickPrompts`). Separato in UI tra **Agenti** (`adapter !== "mcp-http"`) e **MCP Server** (`adapter === "mcp-http"`). |
| **AdapterKind** | Protocollo gestito: `"spazicrm" \| "ag-ui" \| "mcp-http" \| "generic-rest"`. |
| **ProfileCapabilities** | Flag di capacità che guidano viste e header: `chat`, `transparency`, `multiTenantContext`, `billing`, `evals`, `mcpTools`, `streaming`. |
| **RuntimeContext** | Contesto identità/esecuzione multi-tenant: `tenantId`, `projectId`, `actorId`, `role` (`consultant`, `manager`, `admin`, `client_readonly`), `topology` (`single`, `multi`). |
| **NormalizedAgentTurn** | Turno di conversazione canonico (`id`, `traceId`, `timestamp`, `role`: `user \| assistant \| error`, `content`, `appMode`, `topology`, `runtimeMs`, `toolCalls`, `citations`, `guardrails`, `pendingApproval`, `memoryEvents`, `graphSteps`, `usage`). |
| **Transparency / Inspector** | Pannello laterale di provenienza del turno selezionato in 4 tab: `Tool & Steps`, `Fonti RAG`, `Guard & Mem`, `FinOps`. |
| **HITL (`NormalizedPendingApproval`)** | Card inline di approvazione umana (`id`, `summary`, `reason`, `requiredRole`: `manager \| admin`, `status`: `pending \| approved \| rejected`, `decidedBy`, `decisionComment`, `payload`, `result`). |
| **FinOps / Margin Guard** | Metering per richiesta (`NormalizedUsage` con token, cache, costo AWS EUR, AI credits, billable EUR, `marginGuardStatus`, `integrityHash` HMAC-SHA256) e viste `BillingSummaryData` / `BillingStatementRow` / `FinopsSimLevel`. |
| **Evaluation Scorecard** | Report qualità (`EvalReportData`, `EvalCaseResultData`) e confronto A/B `single` vs `multi` (`EvalComparisonData` con `deltas`). |
| **MCP Explorer** | Discovery ed esecuzione interattiva di tool MCP (`McpToolDefinition` con `inputSchema` JSON Schema e `McpToolCallResult`). |

## Invarianti

- Deve esistere sempre almeno 1 profilo (`removeProfile` è no-op se `remaining.length === 0`).
- Solo i profili custom (`id.startsWith("custom-")`) sono eliminabili; i `DEFAULT_PROFILES` vengono sempre ripristinati/aggiornati al rehydrate dello store.
- Al cambio o rimozione profilo, `activeView` viene riconciliata con `profile.capabilities` (`resolveSupportedView`); un profilo `mcp-http` seleziona direttamente `"mcp"`.
- Il `baseUrl` di un profilo custom deve essere un URL valido `http://` o `https://` (`isValidHttpUrl`).
- I Bearer JWT sono isolati per `profileId` esclusivamente in memoria e **mai** scritti su `localStorage`.
- Un solo invio chat alla volta (`sending` guard) e una sola decisione HITL alla volta (`decidingApprovalId` guard).

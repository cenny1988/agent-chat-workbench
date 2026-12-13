# Flows

## 1. Health Polling (`App.tsx`)

`useQuery` (`queryKey: ["health", profile.id, profile.baseUrl, profile.chatPath, authRevision]`, `retry: false`) chiama `adapter.checkHealth`. Intervallo adattivo: `30s` quando online, `5s` quando offline; click sul badge `Offline` forza `refetch()`.

## 2. Chat standard e Transparency Inspector (`ChatPane.tsx`, `TransparencyPanel.tsx`)

1. L'utente invia un prompt (`Enter`, `Shift+Enter` per a capo) o clicca un chip `quickPrompt`.
2. `ChatPane` accoda subito il turno `user`, attiva il lock `sending`, genera `Idempotency-Key: ui-<uuid>` e chiama `adapter.sendMessage`.
3. In caso di successo accoda il `NormalizedAgentTurn` (`assistant`) e lo seleziona automaticamente per aggiornare `TransparencyPanel`; in caso di errore accoda un turno `error` con il dettaglio RFC 9457/HTTP.
4. `Nuova sessione` rigenera `sessionId` (`web-session-<base36>`) e svuota `turnsByProfile[activeProfileId]` mantenendo intatta la memoria long-term lato backend.

## 3. Streaming AG-UI SSE (`ChatPane.tsx`, `aguiAdapter.ts`)

`sendMessage` apre lo stream `POST` e legge i chunk con `ReadableStreamDefaultReader` + `TextDecoder({ stream: true })`, invocando `onStreamDelta` per ogni `TEXT_MESSAGE_CONTENT` (bolla streaming live). A fine stream `parseAguiEventLines` assembla il turno finale (`content`, `graphSteps`, `toolCalls`). Su `RUN_ERROR` solleva eccezione e mostra un turno `error`.

## 4. Approvazione Human-in-the-Loop (`ChatPane.tsx`, `spazicrmAdapter.ts`)

Se un turno contiene `pendingApproval` in stato `pending`, `ChatPane` mostra la card inline (`Approva proposta` / `Rifiuta`). Al click chiama `decideApproval`, aggiorna in-place il turno (`updateTurnApproval`) con esito, `decidedBy` e `result.deal_id`; eventuali errori (es. `403` RBAC) compaiono inline nella card.

## 5. Discovery ed esecuzione MCP (`McpExplorer.tsx`, `mcpHttpAdapter.ts`)

1. `toolsQuery` chiama `listMcpTools`.
2. `mcpRpcCall` garantisce la sessione via `ensureMcpSession` (deduplicata per `profileId|url|token` con `inFlightInits`): `initialize` -> cache `Mcp-Session-Id` -> `notifications/initialized`.
3. Se una RPC risponde `404` con sessione in cache, invalida la sessione, riesegue `initialize` e ritenta **una sola volta** (`allowSessionRetry = false`).
4. La selezione di un tool precompila il template JSON degli argomenti da `inputSchema.properties`; `Esegui tools/call` valida il JSON lato client e mostra il risultato.

## 6. FinOps Billing, Simulazione e Export CSV (`BillingDashboard.tsx`)

Query `getBillingSummary` e `getBillingStatement` sono indicizzate per `[profile.id, tenantId, projectId, role, scopeProjectOnly, authRevision]`. Il ruolo `admin` può alternare scope progetto/tenant e lanciare `simulateFinopsUsage` (`warning_80`, `downgrade_economy`, `throttle`, `reset_month`) aggiornando e invalidando le query. `Esporta CSV` scarica `statement_${tenantId}_${projectId}.csv` via `Blob`.

## 7. Evaluation & Confronto A/B (`EvalDashboard.tsx`)

Carica `getLatestEvaluation` (`404` -> stato vuoto). `Run Eval (single|multi)` aggiorna la cache `evals-latest`; `Confronta A/B` mostra tabella affiancata con delta `multi - single`.

## 8. Gestione profili (`Sidebar.tsx`)

Creazione profilo custom valida `http(s)://`, assegna `id: custom-<timestamp>`, imposta le capability per adapter e attiva il profilo. Rimozione ripulisce `bearerTokensByProfile`, incrementa `authRevision` e riconcilia profilo e vista attivi.

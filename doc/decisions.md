# Decisions

## Decisioni architetturali consolidate

1. **Adapter pluggabili + modello turno normalizzato:** le differenze tra `spazicrm`, `ag-ui`, `mcp-http` e `generic-rest` sono isolate dietro `AgentAdapter` (`src/adapters/types.ts`) e mappate su `NormalizedAgentTurn` (`src/types/normalized.ts`) per mantenere la UI agnostica al backend.
2. **UI guidata da capability:** navigazione, pannello di trasparenza, selettori multi-tenant e fallback vista (`resolveSupportedView`) dipendono esclusivamente da `ProfileCapabilities`.
3. **Separazione state ownership (Zustand vs TanStack Query):** configurazione profilo/contesto e cronologia turni vivono in Zustand (`workbenchStore.ts`); health polling, billing, eval e tool MCP vivono in TanStack Query.
4. **Bearer JWT solo in memoria e isolati per profilo:** `bearerTokensByProfile` è escluso da `persist.partialize` per non scrivere segreti su `localStorage` né condividerli tra profili; se presente sopprime gli header dev `X-Tenant-*`.
5. **Rehydration upgrade-safe:** `persist.merge` carica sempre gli ultimi `DEFAULT_PROFILES` da codice e accoda i profili `custom-*` salvati, propagando nuovi profili/prompt senza perdere configurazioni utente.
6. **Same-origin Vite proxy per backend locali:** i profili built-in usano `baseUrl: ""` con path relativi (`/api/...`, `/proxy/apigw-mcp`) per evitare errori CORS in sviluppo.
7. **Handshake MCP Streamable-HTTP stateful con retry singolo:** `mcpHttpAdapter` esegue `initialize` (`2025-03-26`) + `notifications/initialized`, deduplica handshake concorrenti (`inFlightInits`), salva `Mcp-Session-Id` per `profileId|url|token` e rigenera la sessione una volta su `404`.
8. **Separazione visiva Agenti vs MCP Server e layout mobile-first:** gruppi distinti in `Sidebar` e drawer responsivi (`lg` / `xl`) chiudibili con `Escape`.

## Regole MUST

- **MUST** non persistere mai Bearer token o credenziali su `localStorage` o nelle query key di TanStack Query (usare `authRevision` per invalidare).
- **MUST** validare gli URL custom con `isValidHttpUrl` (`http:`/`https:` soltanto).
- **MUST** mantenere aggiornati i file canonici `/doc` a ogni modifica funzionale e non introdurre cartelle `docs/` parallele (verificato da `.github/workflows/doc-gate.yml`).

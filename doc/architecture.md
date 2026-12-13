# Architecture

## Stack tecnico

- **UI:** React `^19.1.0`, TypeScript `^5.8.3` (`strict: true`, target `ES2022`), Tailwind CSS v4 (`^4.1.4`), `lucide-react`, `react-markdown` + `remark-gfm`, `clsx` + `tailwind-merge`, primitive UI in `src/components/ui/primitives.tsx`.
- **Build & Dev Server:** Vite `^6.3.2` + `@vitejs/plugin-react`.
- **State Management:** Zustand `^5.0.3` (`persist`) per stato client/UI + TanStack Query `^5.72.0` per chiamate/cache/polling remoti.
- **Test:** Vitest `^3.1.2`, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`), `jsdom`.

## Layering e moduli (SPA client-only)

1. **Entry & Shell (`src/main.tsx`, `src/App.tsx`):** crea `QueryClient` (`refetchOnWindowFocus: false`), esegue polling health globale e monta il layout responsivo a 3 colonne (`Sidebar` collassabile a sinistra, `<main>` con `ChatPane` / `BillingDashboard` / `EvalDashboard` / `McpExplorer`, `TransparencyPanel` a destra su `xl` o drawer sotto `xl`).
2. **Presentation (`src/components/`):** viste reattive che delegano ogni I/O all'adapter risolto via `getAdapter(profile.adapter)`.
3. **Store (`src/store/workbenchStore.ts`):** gestisce `profiles`, `activeProfileId`, `activeView`, `context`, `bearerTokensByProfile`, `authRevision`, `sessionId`, `turnsByProfile`, `selectedTurnId`.
4. **Adapter / ACL (`src/adapters/`):** interfaccia `AgentAdapter` (`types.ts`), registro statico + `DEFAULT_PROFILES` (`registry.ts`), helper HTTP/RFC 9457 (`http.ts`), e 4 implementazioni (`spazicrmAdapter`, `aguiAdapter`, `mcpHttpAdapter`, `genericRestAdapter`).
5. **Contratti (`src/types/`):** `normalized.ts` e `mcp.ts`.

## Persistenza e storage

- `localStorage` chiave `"agent-chat-workbench-v1"` tramite Zustand `persist`:
  - **Persistiti (`partialize`):** solo `profiles`, `activeProfileId`, `context`.
  - **Rehydration (`merge`):** fonde sempre gli ultimi `DEFAULT_PROFILES` da codice con i profili `custom-*` salvati, validando `activeProfileId`.
  - **Solo in memoria (volatili):** `bearerTokensByProfile`, `authRevision`, `turnsByProfile`, `sessionId`, `selectedTurnId`, `activeView` e le `Map` module-level `mcpSessionsByKey` / `inFlightInits` in `mcpHttpAdapter.ts`.

## Sicurezza e configurazione

- **Precedenza auth:** se `bearerToken.trim()` è valorizzato per il profilo attivo, gli adapter inviano `Authorization: Bearer <token>` e **omettono** gli header dev `X-Tenant-Id`, `X-Project-Id`, `X-Actor-Id`, `X-Actor-Role`. Altrimenti inviano gli header `X-*` sui profili con `multiTenantContext` (e sempre su `spazicrmAdapter`).
- **Invalidazione cache auth:** modificare un token incrementa `authRevision` nello store, invalidando le query TanStack Query senza inserire il segreto nelle query key.
- **Validazione URL:** `isValidHttpUrl` blocca schemi diversi da `http:`/`https:` (es. `javascript:`) alla creazione di profili custom.
- **Dev proxy (`vite.config.ts`, porta `5173`):** `/api` -> `http://127.0.0.1:8000` e `/proxy/apigw-mcp` -> `http://127.0.0.1:8001` (riscrivendo il prefisso in `/mcp`).

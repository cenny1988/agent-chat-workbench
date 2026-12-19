# Dependencies

## Servizi esterni consumati

| Servizio | Default locale | Protocollo / Endpoint |
|---|---|---|
| `real-estate-crm-agent-poc` (SpaziCRM AI) | `http://127.0.0.1:8000` (via proxy `/api`) | REST `/api/v1/*` e AG-UI SSE `/api/v1/ag-ui` |
| `api-catalog-mcp-server` | `http://127.0.0.1:8001/mcp` (via proxy `/proxy/apigw-mcp`) | MCP Streamable-HTTP JSON-RPC 2.0 |
| Endpoint custom utente | Configurabile via UI | REST, AG-UI SSE, SpaziCRM o MCP Streamable-HTTP |

## Librerie principali (`package.json`)

- **Runtime:** `react` (`^19.1.0`), `react-dom` (`^19.1.0`), `@tanstack/react-query` (`^5.72.0`), `zustand` (`^5.0.3`), `lucide-react` (`^0.511.0`), `react-markdown` (`^10.1.0`), `remark-gfm` (`^4.0.1`), `clsx`, `tailwind-merge`.
- **Build & Test:** `vite` (`^6.3.2`), `@vitejs/plugin-react`, `typescript` (`^5.8.3`), `tailwindcss` (`^4.1.4`), `@tailwindcss/vite`, `vitest` (`^3.1.2`), `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`.

## Script npm

- `npm run dev` - server di sviluppo Vite su `http://localhost:5173`
- `npm run build` - `tsc -b && vite build`
- `npm run preview` - anteprima statica `dist/`
- `npm test` / `npm run test:watch` - suite Vitest (`tests/adapters.test.ts`, `tests/store.test.ts`, `tests/App.test.tsx`)
- `npm run typecheck` - `tsc --noEmit`

## CI/CD

- `.github/workflows/doc-gate.yml`: job bloccante `doc-gate` su `pull_request` (`main`, `master`, `develop`, `release/*`), `push` (`main`, `master`, `release/*`, tag `v*`), `workflow_call` e `workflow_dispatch`. Applica struttura chiusa `/doc` e richiede aggiornamento canonico su change di codice/config (salvo label `skip-doc-check` o trailer `Docs-Impact: none - <motivo>`).
- `.github/workflows/sync-notion.yml`: inoltra eventi PR e push verso `cenny1988/infra-dev-hub` (`sync-notion-tasks.yml`) tramite `secrets.DEV_HUB_DISPATCH_TOKEN`.
- Non è ancora presente un workflow CI per `npm test` / `npm run typecheck` / `npm run build`.

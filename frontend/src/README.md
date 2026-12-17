# frontend/src/ — SPA source

## Entry and shell

| File | Responsibility |
|---|---|
| `main.tsx` | React root (`createRoot`), StrictMode, global CSS/font imports |
| `App.tsx` | Auth gate + `AuthContext`, theme application, `BrowserRouter` with routes wrapped in `Layout` |
| `api.ts` | Fetch wrapper for `/api/v1`: CSRF header, `credentials: include`, 401 hook, `ApiError` |
| `index.css` | Tailwind v4 entry, dark variant, base styles |

## Routes

`/` dashboard · `/attendance` · `/calendar` · `/expenses` · `/budgets` · `/analytics` · `/import` ·
`/inspector` · `/maintenance` · `/settings` · `*` → `/`.

Unauthenticated users see `pages/AuthPage` (first-run owner setup or login).

## Directories

- `pages/` — one component per route/screen.
- `components/` — shared layout and UI primitives.
- `lib/` — pure formatting/date/money helpers.

## Conventions

- Screens call the backend through `api`; no business calculations are duplicated client-side.
- Shared formatting lives in `lib/format.ts`; shared UI in `components/ui.tsx`.
- TypeScript is strict (`tsconfig.json`); verify with `npm.cmd run typecheck` and
  `npm.cmd run build`.

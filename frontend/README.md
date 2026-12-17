# frontend/ — React 19 SPA

TypeScript + Vite single-page app for Manual Watchtower. The built output in `dist/` is served by
FastAPI; `node_modules/` and `dist/` are gitignored.

## Contents

| Path | Responsibility |
|---|---|
| `src/` | Application source: entry, router, API client, pages, components, helpers |
| `dist/` | Production build output (gitignored; served by the backend) |
| `index.html` | Vite HTML entry mounting `/src/main.tsx` |
| `package.json` | Scripts and dependencies |
| `vite.config.ts` | React + Tailwind plugins; dev server `127.0.0.1:5173` proxying `/api` to `:8000` |
| `tsconfig.json` | Strict TypeScript, bundler resolution, `src` only |

## Commands (PowerShell: always `npm.cmd`)

```powershell
cd frontend
npm.cmd install --no-audit --no-fund
npm.cmd run dev        # http://127.0.0.1:5173 with /api proxy
npm.cmd run typecheck  # tsc --noEmit
npm.cmd run build      # writes dist/
```

## Conventions

- The frontend displays backend-computed numbers; it never recomputes averages, surplus or budgets.
- Money and durations are formatted through `src/lib/format.ts`.
- No runtime CDN assets; fonts and icons come from installed packages.
- No automated frontend tests exist yet; `typecheck` and `build` are the current checks
  (`documents/testing_strategy.md` describes the planned Vitest/Playwright layers).

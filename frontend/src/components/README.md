# frontend/src/components/ — shared UI

| File | Responsibility |
|---|---|
| `Layout.tsx` | Authenticated shell: sidebar navigation, mobile menu, theme toggle, logout, `<Outlet/>` |
| `ui.tsx` | Reusable primitives: `Card`, `PageHeader`, `Badge`, `Modal`, `ErrorBox`, `Empty`, `Spinner`, `Stat`, `Toggle`, … |
| `QuickExpenseRows.tsx` | Multi-row quick expense entry used from the Import page |

Conventions: presentational only — no direct business logic; data comes from props or the `api`
client. Page-specific markup stays in `pages/`.

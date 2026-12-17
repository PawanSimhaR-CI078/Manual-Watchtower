# frontend/src/pages/ — route screens

| Page | Route | Responsibility |
|---|---|---|
| `AuthPage.tsx` | (none; shown when logged out) | First-run owner setup / login form |
| `DashboardPage.tsx` | `/` | Intelligence summary, target picker, daily chart, stats |
| `AttendancePage.tsx` | `/attendance` | Attendance list, create/edit/delete day, punch management |
| `CalendarPage.tsx` | `/calendar` | Year/month/day calendar combining attendance, spend and events |
| `ExpensesPage.tsx` | `/expenses` | Expense ledger CRUD with filters |
| `BudgetsPage.tsx` | `/budgets` | Per-category monthly budgets: spent, remaining, projection, over-budget |
| `AnalyticsPage.tsx` | `/analytics` | Expense charts by category/type/method and office vs non-office split |
| `ImportPage.tsx` | `/import` | Keka/JSON/manual attendance import, quick expense entry, import history |
| `InspectorPage.tsx` | `/inspector` | Read-only database table browser |
| `MaintenancePage.tsx` | `/maintenance` | Backups list/create/verify/restore, app info |
| `SettingsPage.tsx` | `/settings` | Profile, target/basis/currency/theme, work window, OPEN-1..10 policy |

Pages compose the primitives in `../components/ui.tsx` and talk to the backend through `../api`.
They render backend-computed values; formatting helpers come from `../lib/format`.

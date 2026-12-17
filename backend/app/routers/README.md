# backend/app/routers/ — HTTP API layer

One module per API area. All routers are registered in `app/main.py` under the `/api/v1` prefix.

| Module | Router prefix | Endpoints (overview) |
|---|---|---|
| `auth.py` | `/auth` | status, first-run setup, login, logout, me, change-password |
| `settings.py` | `/settings` | read/patch profile, target, basis, currency, theme, work window, leave policy + confirmation |
| `attendance.py` | `/attendance` | status lookup, list/filter, create/get/patch/delete by date, punch list/add/delete |
| `intelligence.py` | `/intelligence` | summary, series, leave-simulation, exit-time, health-check |
| `expenses.py` | (none) | `/categories`, `/payment-methods`, `/expenses` (+`/analytics`), `/budgets` |
| `calendar.py` | `/calendar` | unified month view, events CRUD |
| `imports.py` | `/imports` | historical JSON preview/commit, Keka raw preview/commit, import history |
| `inspector.py` | `/inspector` | read-only, allow-listed table browser (no raw SQL) |
| `maintenance.py` | `/maintenance` | backups list/create/verify, restore, app info, WAL checkpoint |

## Contract

- HTTP only: Pydantic request validation, auth/CSRF dependencies, status codes, serialization via
  `app.serializers`.
- Reads depend on `get_current_user`; mutations depend on `require_csrf`.
- Destructive operations require confirmation: `confirm=true` (attendance/expense delete) or the
  exact typed word `RESTORE` (restore).
- No business calculations here; they belong to `services/` or `etl/`.
- Full endpoint contract: `documents/api_specification.md`; interactive docs at `/docs` of a
  running app.

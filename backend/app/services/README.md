# backend/app/services/ — business logic

Pure, HTTP-free logic used by routers.

| Module | Responsibility |
|---|---|
| `intelligence.py` | Attendance intelligence over a `DayRow` list: counted-day selection under the policy object, `summary()`, `series()`, `leave_simulation()`, `exit_time()` |

## Conventions

- No FastAPI imports and no database access: functions take plain dataclasses/dicts and return
  dicts.
- Integer seconds only; rounding is explicit integer arithmetic.
- Policy-dependent results carry `policy_status` (`provisional` until OPEN-1..10 are confirmed in
  Settings).
- `routers/intelligence.py` loads `DayRow`s from the DB and delegates here.

New business rules belong in this package (or `app/etl/` for import pipelines), not in routers.

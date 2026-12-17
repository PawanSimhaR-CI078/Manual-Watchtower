# testing_strategy.md — Test approach

Principle: **tests encode agreed business rules** (see `business_rules.md`). A failing test is
never resolved by weakening the rule; if the rule is wrong, it changes in the doc + decision record
first. Evidence of every run is recorded in `documents/session_log.md` and, for phase gates, in
`documents/test_reports/`. No test results are ever written without running the command.

## Pyramid

| Layer | Tool | Location | What it proves |
|---|---|---|---|
| Backend unit | Pytest | `backend/tests/unit/` | pure functions: duration parse/format, money, exit-time, leave planner arithmetic, policy object, discrepancy flags |
| Backend integration | Pytest + HTTPX `ASGITransport` + temp SQLite file | `backend/tests/integration/` | models/migrations, constraints, pragmas, transactions/rollback/locking, CRUD, auth, CSRF, rate limit, loader atomicity, inspector restrictions, backup/restore on temp DBs |
| Contract | Pytest | `backend/tests/contract/` | every endpoint's status codes + response shape vs `api_specification.md` |
| Frontend component | Vitest + React Testing Library | `frontend/src/**/*.test.tsx` | forms + Zod validation, table filter/sort, calendar grid + drawer, theme, error handling |
| E2E | Playwright (headless Chromium) | `frontend/e2e/` | full user flow on a running local server with a throwaway DB |
| Security | Pytest + manual checklist | `backend/tests/security/` | no raw SQL, no secrets in responses/logs, authz on all routes, upload validation, restore confirmation |
| Performance | scripted timing (`time.perf_counter`) | `backend/tests/performance/` | recorded numbers for dashboard/calendar/list endpoints on a synthetic 3-year dataset |

## Test isolation rules

- Every integration test uses a **fresh temp DB** via `tmp_path` + `alembic upgrade head` (proves
  migrations). Never touch `backend/data/manual_watchtower.db`.
- No production personal data in tests. Synthetic fixtures only. The real historical data is
  loaded locally and never committed.
- FastAPI dependency override for DB session; auth tests build the real cookie via the setup/login
  endpoints (not by forging tokens where avoidable).
- Tests for time-dependent behaviour inject a `today` date; never depend on the wall clock.

## What must be covered (mapped to requirements)

- DB: connection pragmas (`journal_mode=wal`, `foreign_keys=1`, `synchronous=2`, `busy_timeout=5000`),
  CHECK constraints reject bad data, FK enforcement, UNIQUE conflicts, `BEGIN IMMEDIATE` actually
  emitted (trace SQL / lock held by second connection gets SQLITE_BUSY), rollback leaves no rows
  (loader mid-transaction failure), concurrent reader during writer.
- Auth: setup only once, no default creds, wrong password 401, rate limit 429, expiry, logout
  invalidates, CSRF missing/wrong → 403, cookies HttpOnly/SameSite.
- Durations: `5h 14m 18s`=18858, `8m 29s`=509, `43s`=43, `—`=None (not 0), invalid strings
  rejected; format round-trip.
- Leave planner: worked examples for each target (32400/34200/36000), both bases, k leaves,
  max-leave boundary, insufficient-days case, policy flag returned; open policies tested against
  the provisional policy object with a `provisional` marker.
- Discrepancy: supplied combined ≠ floor sum → flag set, values unchanged; span gap informational.
- Expenses: integer arithmetic (e.g. ₹0.10 + ₹0.20 = 30 paise), reject 0/negative, category delete
  blocked when referenced, budget overspend negative remaining, savings excluded from consumption,
  office vs non-office derived from attendance.
- Loader: fixture valid file → rows exact, batch recorded with SHA-256; second run → skipped;
  one bad row → whole batch rolled back; `—` → NULL; no punches created.
- Inspector: allow-list only, sensitive columns absent, SQL injection strings in filter values
  treated as data, DELETE/POST routes absent.
- Backup/restore: backup passes integrity check; restore from verified backup reproduces rows;
  unverified/corrupt file rejected; safety backup created pre-restore; WAL data included (write
  without checkpoint then backup → row present).
- Frontend/E2E flow: setup → login → load fixture → calendar day drawer → edit attendance → add
  expense → analytics → leave simulation → exit calculator → inspector → backup → restore → verify.

## Quality gates per milestone

1. `ruff check backend` + `ruff format --check backend` clean.
2. `mypy` clean on touched packages.
3. `pytest` green.
4. Frontend (Phase 5+): `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test`, build.
5. E2E (Phase 6+): `npm.cmd run e2e`.
6. Diff reviewed; docs updated; commit made.

## Commands

```powershell
.\.venv\Scripts\ruff.exe check backend
.\.venv\Scripts\ruff.exe format --check backend
.\.venv\Scripts\mypy.exe backend\app
.\.venv\Scripts\pytest.exe --cov=app --cov-report=term-missing
.\.venv\Scripts\pytest.exe -m "not slow"
```

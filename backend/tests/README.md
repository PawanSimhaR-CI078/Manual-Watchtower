# backend/tests/ — pytest suite

| File | Scope |
|---|---|
| `conftest.py` | Fixtures: temp DB path, engine with schema + seeds, session, isolated `MW_*` settings |
| `test_database.py` | Pragmas, `BEGIN IMMEDIATE`, FK/check/unique constraints, rollback, audit timestamps, Alembic upgrade |
| `test_api.py` | API contract via `TestClient`: auth, settings/policy, attendance + punches, intelligence, expenses/budgets/analytics, calendar events, imports, inspector, maintenance, Keka |
| `test_historical_seed.py` | Loader validation, value preservation, idempotency, conflict policy, rollback (synthetic fixtures) |
| `test_keka_parser.py` | Raw Keka parser unit tests (no DB) |

## Rules

- Tests run against a fresh temporary SQLite database; the real application DB is never touched
  (`conftest._isolate_settings`).
- Tests encode agreed business rules; never change a rule just to make a test pass.
- No real attendance or expense data in fixtures.

## Run

```powershell
.\.venv\Scripts\pytest.exe                     # from repo root
.\.venv\Scripts\pytest.exe backend\tests\test_api.py -q
```

Latest recorded result: see `documents/context.md` (63 passed, 2026-12-17).

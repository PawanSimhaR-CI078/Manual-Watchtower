# Phases 2–5 build report — database, API, frontend, running app

Date: 2026-12-17 · Python 3.14.10 (`.venv`) · Node 22.23.5 · npm 10.9.9 (`npm.cmd`).

## Commits

- `a7c9f38` feat(database): models, pragmas engine, Alembic 0001_initial, seeds
- `993f446` feat(api): auth, settings, attendance, intelligence, expenses, calendar, imports, inspector, maintenance + tests
- frontend + docs commit (this report)

## Automated backend checks (actual output)

```
.\.venv\Scripts\pytest.exe          -> 56 passed in 23.33s
.\.venv\Scripts\ruff.exe check backend      -> All checks passed!
.\.venv\Scripts\ruff.exe format --check backend -> clean
.\.venv\Scripts\mypy.exe backend\app        -> Success: no issues found in 24 source files
```

Test file breakdown:
- `backend/tests/test_historical_seed.py` — 32 (loader)
- `backend/tests/test_database.py` — 8 (pragmas, BEGIN IMMEDIATE, FK, CHECK, UNIQUE, rollback,
  updated_at audit, Alembic upgrade + seeded reference data)
- `backend/tests/test_api.py` — 16 (auth/setup/login/logout/rate limit/change password/CSRF,
  settings + policy confirmation, attendance CRUD + flags + punches, intelligence summary/series/
  leave simulation/exit time, expenses/categories/payment methods/budgets/analytics/calendar,
  historical import preview+commit, inspector redaction & read-only checks, maintenance backup)

Bugs caught by tests and fixed during this milestone:
- `format_duration`/exit-time parsing allowed hour 24–47; now clock times are restricted to 00–23.
- `/expenses/analytics` was shadowed by `/expenses/{expense_id}`; path param is now `{expense_id:int}`.
- Loader raw connection hit "database is locked" because the request session held a BEGIN IMMEDIATE
  read transaction; commit now rolls back the request session first.
- Logout/change-password returned an injected Response whose status was not 204; now explicit 204 Response.

## Frontend checks

```
cd frontend
npm.cmd run typecheck   -> clean (tsc --noEmit)
npm.cmd run build       -> built in 21.38s; dist/index.html + CSS 37.47 kB + JS 785.65 kB (gzip 222.21 kB)
```

## Real DB preparation

```
python -m app.etl.historical_seed preview --file backend\data\attendance_seed_2026.json --db backend\data\manual_watchtower.db
  -> total=58 insert=58 update=0 unchanged=0 errors=0 warnings=0
python -m app.etl.historical_seed apply --file ... --db ...
  -> applied import_id=1 total=58 inserted=58 updated=0 unchanged=0 status=COMPLETED
DB check: attendance 58, users 0, punches 0
```

## Runtime smoke (temporary DB on 127.0.0.1:8011, never the real DB)

```
health {'status': 'ok', 'version': '0.1.0'}
index 200 html
preview {'total': 58, 'inserted': 58, 'updated': 0, 'unchanged': 0} errors 0
commit {'import_id': 1, 'status': 'COMPLETED', 'total': 58, 'inserted': 58, 'updated': 0, 'unchanged': 0}
summary {'counted_days': 12, 'avg_display': '9h 40m 58s', 'total_display': '116h 11m 36s', 'surplus_deficit_display': '2h 11m 36s', 'policy_status': 'provisional'}
calendar 31 days; rows with attendance 16
backup mw-backup-20261217-104438.db 135168 ok
SMOKE_OK
```

## Live application

Started on `http://127.0.0.1:8000` against the real DB:
`/api/v1/health` → `{"status":"ok","version":"0.1.0"}`; `/` → 200 HTML;
`/api/v1/auth/status` → `{"setup_required":true,"authenticated":false,"user":null}`.

## Known limitations / not done

- No browser-driven (Playwright) E2E tests; UI verified by typecheck, production build and HTTP
  smoke only.
- Leave/average policy (OPEN-1..10) still provisional; confirm in Settings to mark confirmed.
- Excel import/export remains deferred (optional post-release).
- Phase 6 extras (correlations, advanced reports) and Phase 7 formal security/performance/UAT
  checklist are partial; core features and tests above are in place.

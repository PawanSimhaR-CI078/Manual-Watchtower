# architecture.md — System architecture

Status: baseline (Phase 0). Refined in Phase 2 once schema is designed.

## Shape

A single-process, single-owner local web application.

```
Browser (http://127.0.0.1:8000)
   │  React 19 SPA (built by Vite, served as static files by FastAPI in production)
   │  fetch /api/v1/* with HttpOnly session cookie + X-CSRF-Token header
   ▼
FastAPI app (backend/app)
   ├─ routers/       HTTP only: validation, auth dependency, status codes
   ├─ services/      ALL business logic: durations, leave planner, budgets, analytics, ETL, backup
   ├─ repositories/  SQLAlchemy 2.0 queries; no business rules
   ├─ models/        ORM declarative models (SQLAlchemy 2.0 typed)
   ├─ schemas/       Pydantic v2 request/response models
   ├─ security/      password hashing (Argon2), JWT cookie, CSRF, rate limiter
   └─ utils/         pure helpers (duration parsing/formatting, money, time)
   ▼
SQLite 3  backend/data/manual_watchtower.db   (WAL, FK on, synchronous FULL, busy_timeout 5000)
   ▲
Alembic migrations (backend/migrations) — only schema-change path in production
```

## Module responsibilities & dependency rule

`routers → services → repositories → models`. Never the reverse. Routers contain no calculations;
services never build HTTP responses; repositories never enforce business policy. The frontend
displays backend-computed numbers and never recomputes averages, surplus or budgets.

## Planned backend layout

```
backend/
  app/
    main.py            app factory, static serving, exception handlers
    config.py          pydantic-settings from env / .env
    database.py        engine, pragmas, session factory, BEGIN IMMEDIATE transaction helper
    models/            ORM models + audit mixin
    schemas/           Pydantic models
    routers/           auth, settings, attendance, punches, planning, expenses, budgets,
                       analytics, calendar, import, inspector, maintenance
    services/          duration, attendance, leave_planner, exit_calc, expenses, budgets,
                       analytics, calendar, loader, inspector, backup, auth
    repositories/      per-aggregate queries
    security/          hashing, tokens, csrf, rate_limit, deps
    utils/             durations.py, money.py, time.py
  migrations/          Alembic env + versions
  tests/               pytest suites (unit + integration)
  data/                gitignored runtime data (DB, backups, loaded sources)
  requirements.txt
```

## Data flows

1. **Request auth:** cookie JWT → `get_current_user` dependency → 401 if invalid/expired; for
   POST/PUT/PATCH/DELETE, `X-CSRF-Token` must match the token derived from the session.
2. **Attendance read:** filter → repository query with indexes on `log_date`, `status_id`,
   `year_id` → service computes derived flags (discrepancy, span gap) → schema → JSON.
3. **Analytics/leave planner:** service loads period rows → applies policy object (single source
   for OPEN-* choices) → integer arithmetic → returns numbers + the policy used + denominator
   metadata so the UI can explain them.
4. **One-time historical loader:** local source file → parse → validate all rows → preview
   counts → confirm → single `BEGIN IMMEDIATE` transaction → insert/update/skip → `import_batches`
   row. All-or-nothing.
5. **Database inspector:** separate read-only connection (`mode=ro` URI) → allow-listed table
   names → metadata from `PRAGMA table_info/foreign_key_list/index_list` + `sqlite_master` →
   column values with sensitive columns denied.
6. **Backup/restore:** SQLite Online Backup API (`sqlite3.Connection.backup`) to
   `backend/data/backups/<timestamp>.db`; verify with `PRAGMA integrity_check`; restore = safety
   backup → close pool → replace DB file → re-open → integrity check.

## Transaction & concurrency model

- SQLAlchemy sync engine (`sqlite+pysqlite`, `check_same_thread=False`), pool sized for a single
  process. On each connection `connect` event: `PRAGMA foreign_keys=ON`, `journal_mode=WAL`
  (persistent), `synchronous=FULL`, `busy_timeout=5000`.
- SQLAlchemy's default deferred `BEGIN` does **not** emit `BEGIN IMMEDIATE`. Writes go through a
  helper that issues `BEGIN IMMEDIATE` explicitly (via `connection.exec_driver_sql`) so the write
  lock is taken up front, avoiding SQLITE_BUSY mid-transaction upgrades. This behaviour is proven
  by a test in Phase 2.13.
- Reads use plain sessions; WAL allows concurrent readers with one writer. Long reads never hold
  the write lock. WAL checkpointing: default autocheckpoint (1000 pages) plus a checkpoint run in
  the backup/maintenance service.

## Error model

Uniform JSON body: `{ "error": { "code": "<MACHINE_CODE>", "message": "<safe human text>",
"details": [...] | null, "request_id": "..." } }`. Validation errors → 422 with field list;
auth → 401; CSRF → 403 `CSRF_FAILED`; not found → 404; conflict (unique) → 409; rate limit → 429.
Unexpected exceptions are logged locally without secrets and returned as generic 500
`INTERNAL_ERROR`. No stack traces or SQL leak to clients.

## Frontend architecture (Phase 3/5)

`React 19 + TS strict + Vite`, feature folders (`dashboard`, `attendance`, `calendar`, `expenses`,
`analytics`, `database`, `settings`), shared `components/ui` (shadcn/ui), `lib/api.ts` typed fetch
wrapper handling CSRF header + error envelopes, TanStack Query-style hooks (or a small typed fetch
hook — decide in Phase 3, no unneeded dependency). Routing via React Router. Theme via CSS
variables + `localStorage`. Built SPA served by FastAPI fallback route; Vite dev server proxies
`/api` to `127.0.0.1:8000`.

## Deliberately excluded

Docker, Postgres, Redis, microservices, cloud, external auth providers, CDN runtime assets.
Excel import/export is an optional post-release module; its code must not be imported by core paths.

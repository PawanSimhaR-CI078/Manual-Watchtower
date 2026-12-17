# backend/app/ — application package

FastAPI application code. Import root for the backend (`PYTHONPATH=backend`, `from app.…`).

## Contents

| Module | Responsibility |
|---|---|
| `main.py` | `create_app()` factory: CORS, error-envelope handlers, router registration under `/api/v1`, SPA static serving, startup migrations |
| `config.py` | `Settings` (pydantic-settings, `MW_*` env prefix, root `.env`), cached `get_settings()`, DB/backup path and URL properties |
| `database.py` | SQLite engine factory (WAL, foreign keys, `synchronous=FULL`, `busy_timeout=5000`, `BEGIN IMMEDIATE`), `SessionLocal`, `get_db()` dependency |
| `models.py` | SQLAlchemy 2.0 ORM models and `AuditMixin`; schema reference in `documents/schema.md` |
| `seeds.py` | Idempotent reference seeds: 7 attendance statuses, 8 expense categories, 6 payment methods |
| `security.py` | Argon2 password hashing, JWT cookie sessions, CSRF, in-memory login rate limiter, `get_current_user` / `require_csrf` |
| `policy.py` | Provisional leave/average policy object (OPEN-1..10); `get_policy()` returns `(policy, "provisional"|"confirmed")` |
| `serializers.py` | Shared JSON serializers for statuses, attendance rows, punches and expenses |
| `utils.py` | Pure helpers: duration/HMS/date parsing and formatting, period bounds, data-quality flags, paise ⇄ rupees |
| `routers/` | HTTP layer, one module per API area |
| `services/` | Business logic independent of HTTP |
| `etl/` | Import and parsing pipelines |

## Layering

`main.py → routers → services / models / utils`. Routers handle validation, auth and status codes;
calculations live in services and pure helpers. The dependency rule is recorded in
`documents/architecture.md`.

## Conventions

- Every table carries `AuditMixin` (`created_by/at`, `updated_by/at`, two reserved columns);
  timestamps are UTC text.
- Durations are nullable integer seconds: `None` means `—`, never `0`.
- Errors use the envelope `{"error": {code, message, details, request_id}}`.
- Reads depend on `get_current_user`; mutations depend on `require_csrf`.
- Reference statuses/categories are seeded, never hardcoded in the UI.

## Verification

Covered by `backend/tests/`; run `.\.venv\Scripts\pytest.exe` from the repo root.

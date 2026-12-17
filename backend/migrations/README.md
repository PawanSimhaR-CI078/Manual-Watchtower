# backend/migrations/ — Alembic schema history

Alembic environment for the SQLite schema. `env.py` targets `app.models.Base.metadata` and builds
the engine from `app.config.get_settings()`; `script.py.mako` is the revision template.

## Revision chain

| Revision | File | Change |
|---|---|---|
| `0001_initial` | `versions/0001_initial_schema.py` | All application tables + reference seed data |
| `0002_flexible_target` | `versions/0002_flexible_daily_target.py` | Widen `users.target_daily_seconds` check to 7h–12h in 15-minute steps |
| `0003_company_expectation` | `versions/0003_company_expectation.py` | `company_expected_daily_seconds`, `work_window_start`, `work_window_end` |
| `0004_calendar_events` | `versions/0004_calendar_events.py` | `calendar_events` table |

## Conventions

- Every revision implements both `upgrade()` and `downgrade()`.
- SQLite constraint changes use `op.batch_alter_table(..., recreate="always")`.
- Migrations are the only schema-change path; they run automatically at application startup
  (`app/main.py` lifespan) and via `alembic upgrade head`.
- Revisions tolerate objects that already exist, because tests create tables from current ORM
  metadata first (see 0003/0004).
- The real database is `backend/data/manual_watchtower.db` (gitignored).

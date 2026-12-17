# backend/ — FastAPI + SQLAlchemy backend

Local-only FastAPI service that exposes `/api/v1` and serves the built React SPA. Runs on
`127.0.0.1:8000` against SQLite; no cloud services or mandatory external APIs.

## Contents

| Path | Responsibility |
|---|---|
| `app/` | Application package: entry point, config, DB engine, ORM models, routers, services, ETL |
| `migrations/` | Alembic environment and schema revisions (the only schema-change path) |
| `tests/` | Pytest suite; always uses temporary SQLite databases |
| `data/` | **Gitignored runtime data**: real DB (+`-wal`/`-shm`), seed JSON, backups. Only `.gitkeep` is tracked |
| `alembic.ini` | Alembic config (`script_location = migrations`) |
| `requirements.txt` | Runtime dependencies (FastAPI, SQLAlchemy, Alembic, Pydantic, pwdlib, PyJWT, …) |

## Interfaces

- ASGI app: `app.main:app` (built by `create_app()`).
- HTTP surface: `/api/v1/*` (health at `/api/v1/health`); non-API paths fall back to
  `frontend/dist/index.html` when the SPA build exists.
- Run from the repo root:

  ```powershell
  $env:PYTHONPATH="backend"
  .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
  ```

- CLI: `python -m app.etl.historical_seed preview|apply --file … --db …`

## Invariants

- SQLite only, bound to `127.0.0.1`; single owner, single process.
- Durations are integer seconds; money is integer minor units (paise). Never `REAL`/float.
- `backend/data/` contents are personal data and must never be committed.
- Migrations run automatically at application startup (`app/main.py` lifespan).
- Settings come from `MW_*` environment variables or the root `.env` (see `.env.example`).

## Verification

```powershell
.\.venv\Scripts\pytest.exe
.\.venv\Scripts\ruff.exe check backend
.\.venv\Scripts\mypy.exe backend\app
```

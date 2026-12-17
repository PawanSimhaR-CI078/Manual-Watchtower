# deployment.md — Local setup, run, backup and restore (Windows)

Manual Watchtower runs entirely on the owner's Windows machine. There is no server deployment.

## Prerequisites (verified 2026-12-17)

| Tool | Version on owner's machine | Notes |
|---|---|---|
| Windows PowerShell | 5.1 | Scripts in `scripts/` must run under 5.1 |
| Python | 3.14.10 (≥ 3.11 required) | `AppData\Local\Programs\Python\Python314` |
| Git | 2.56.1 + Git Credential Manager 3.1.0 | HTTPS clone/push via GCM |
| Node.js / npm | 22.23.5 / 10.9.9 | **call `npm.cmd`**; execution policy stays Restricted |
| uv (optional, faster) | `~\.local\bin\uv.exe` | used for `.venv` installs |

## First-time setup

```powershell
git clone https://github.com/PawanSimhaR-CI078/Manual-Watchtower.git
cd Manual-Watchtower
python -m venv .venv
uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt   # or: .\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\pre-commit.exe install
Copy-Item .env.example .env
# generate a real secret and paste into .env as MW_JWT_SECRET:
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

`scripts/setup.ps1` (created in the backend bootstrap milestone) automates the same steps.

## Run (development)

```powershell
# backend on http://127.0.0.1:8000
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload

# frontend dev server (Phase 5+), proxies /api to 127.0.0.1:8000
npm.cmd --prefix frontend run dev
```

## Run (production / daily use)

```powershell
npm.cmd --prefix frontend run build          # outputs frontend/dist (gitignored)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
# open http://127.0.0.1:8000 — FastAPI serves frontend/dist and the API from one origin
```

`scripts/start.ps1` starts the same. Server binds loopback only.

## Database

- Path: `backend/data/manual_watchtower.db` (+ `-wal`, `-shm` while running) — **gitignored**.
- Created/migrated by `alembic upgrade head` from `backend/migrations` (run by the app startup
  check or manually: `.\.venv\Scripts\alembic.exe -c backend\alembic.ini upgrade head`).
- Load historical data once via *Data Management → Historical loader* (source file stays local in
  `backend/data/`, never committed).

## Backup

- In-app: **Settings & Maintenance → Backup now** → verified copy in `backend/data/backups/`
  (`mw-backup-YYYYMMDD-HHMMSS.db`, SHA-256 shown). Uses SQLite Online Backup API, safe while the app runs.
- Script (optional, Phase 7): `scripts/backup.ps1` calls the same API. File-system copy of a live
  `.db` without its `-wal` is **not** a valid backup.

## Restore

- In-app only: select a backup whose integrity check passed → type `RESTORE` to confirm → app makes
  a pre-restore safety backup → replaces DB → re-runs integrity check → reports result.
- Script: `scripts/restore.ps1 -BackupFile <name>` wraps the same flow (Phase 7).
- Never restore an arbitrary or unverified file.

## Upgrade

```powershell
git pull
uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt
.\.venv\Scripts\alembic.exe -c backend\alembic.ini upgrade head
npm.cmd --prefix frontend ci ; npm.cmd --prefix frontend run build
```

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `npm.ps1 cannot be loaded` | Call `npm.cmd` instead; do not change execution policy |
| `git push` asks for credentials | Complete the Git Credential Manager browser window; GCM stores it in Windows Credential Manager |
| `SQLITE_BUSY` | Another writer holds the lock; `busy_timeout=5000` waits 5 s; writes use `BEGIN IMMEDIATE` |
| Slow pip install | Use `uv pip install --python .\.venv\Scripts\python.exe ...` |

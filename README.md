# Manual Watchtower

Local-first, single-owner **attendance, working-hour, leave and personal expense intelligence**
application. Everything runs on your Windows machine at `http://127.0.0.1:8000` — no cloud, no
mandatory external APIs, no telemetry.

> **Status (2026-12-17):** Phases 0–5 are built and the app is running: SQLite database + Alembic
> migrations, FastAPI backend (`/api/v1`), and a React 19 SPA served by FastAPI. 56 backend tests
> pass. Leave/average policy OPEN-1..10 is still **provisional** until confirmed in Settings.
> See `documents/context.md` and `documents/implementation_checklist.md`.

## Features

- **Attendance** — daily status (Attendance, Weekly off, Paid leave, Holiday, Holiday + weekly off,
  Attendance – missing punch, Not logged), floor 2 / floor 1 / combined floor / break / total span
  in integer seconds (`—` stored as NULL, never 0), quality flags (mismatch/span gap) shown but
  never silently rewritten, manual punches with missing-punch support.
- **Intelligence** — monthly/period summary and chart against a flexible daily target (7h–12h in
  15-minute steps on Combined Floor or Total Span), surplus/deficit, excluded-day breakdown, leave
  planner/simulation (max leave possible, projected average, required daily hours), exit-time
  calculator (two dropdowns: hours 7–12, minutes 00/15/30/45).
- **Expenses** — ledger in integer minor units (paise), editable categories with
  NEED / WANT / SAVINGS_INVESTMENT types, payment methods, monthly category budgets with
  spent/remaining/projected month-end and over-budget state, analytics by category/month/payment
  method and office vs non-office day split.
- **Calendar** — one month view combining attendance status/time and daily spend.
- **Historical data** — one-time JSON seed loader with preview/commit (SHA-256, idempotent,
  transactional, conflict policy, manual rows protected, no invented punch timestamps), available
  via CLI and the Import page. The real dataset (58 rows, Oct 20 – Dec 16 2026) is already loaded
  into the local DB.
- **Database Inspector** — read-only, allow-listed tables/operators; password hashes, password
  timestamps and policy JSON are never exposed.
- **Maintenance** — SQLite Online Backup API backups, integrity check, SHA-256, verify, restore
  with typed confirmation + automatic pre-restore safety backup.
- **Auth & settings** — first-run owner setup, Argon2 password hashes, HttpOnly cookie sessions
  (JWT), CSRF header on mutations, login rate limiting, password change invalidates sessions;
  target/basis/currency/theme and the leave-policy object (provisional → confirmed).

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.14 (min 3.11), FastAPI, SQLAlchemy 2.x, SQLite 3 (WAL, FK, synchronous=FULL, `BEGIN IMMEDIATE`), Alembic, Pydantic v2 |
| Auth | pwdlib (Argon2), PyJWT, HttpOnly cookie, CSRF token, in-memory login rate limiter |
| Frontend | React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, Recharts, lucide-react, react-router-dom 7 |
| Tests | Pytest, HTTPX / FastAPI TestClient |
| Tooling | Ruff, MyPy, pre-commit, uv (venv installs), npm.cmd, Git + GitHub |

## Repository layout

```
AGENTS.md, SKILLS.md, README.md, .gitignore, .env.example
pyproject.toml, requirements-dev.txt, .pre-commit-config.yaml
backend/
  requirements.txt
  alembic.ini
  app/
    main.py            FastAPI app factory, error envelope, SPA serving, startup migrations
    config.py          MW_* settings from env/.env
    database.py        SQLite engine + pragmas + BEGIN IMMEDIATE
    models.py          SQLAlchemy models (users, work_years, attendance_*, expense*, budgets, imports)
    seeds.py           reference statuses/categories/payment methods
    security.py        password hashing, JWT cookie session, CSRF, rate limiting
    policy.py          provisional leave/average policy object (OPEN-1..10)
    serializers.py     JSON serializers
    utils.py           integer-second duration/time/date/money helpers
    etl/historical_seed.py   one-time JSON seed loader (CLI: preview | apply)
    services/intelligence.py summary, series, leave simulation, exit time
    routers/           auth, settings, attendance, intelligence, expenses, calendar, imports,
                       inspector, maintenance
  migrations/          Alembic env + versions 0001_initial, 0002_flexible_target
  tests/               56 tests (loader, database, API)
  data/                gitignored: real DB, seed JSON, backups
frontend/
  src/                 App.tsx, api.ts, components/, lib/, pages/ (Auth, Dashboard, Attendance,
                       Calendar, Expenses, Budgets, Analytics, Import, Inspector, Maintenance, Settings)
  dist/                gitignored production build (served by FastAPI)
documents/             plan, context, session_log, requirements, domain_model, business_rules,
                       architecture, schema, design, api_specification, testing_strategy, security,
                       deployment, implementation_checklist, owner_working_pattern,
                       decisions/, implementation/, test_reports/
```

## Setup (Windows / PowerShell)

```powershell
# 1. Python environment (already created as .venv)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt

# 2. Frontend dependencies (only needed to rebuild UI or run dev server)
cd frontend
npm.cmd install --no-audit --no-fund
cd ..

# 3. Pre-commit hooks
.\.venv\Scripts\pre-commit.exe install

# 4. Environment file
Copy-Item .env.example .env    # then edit MW_JWT_SECRET

# 5. Quality checks
.\.venv\Scripts\ruff.exe check backend
.\.venv\Scripts\mypy.exe backend\app
.\.venv\Scripts\pytest.exe
cd frontend; npm.cmd run typecheck; npm.cmd run build; cd ..
```

From PowerShell **always call `npm.cmd`**, never `npm` (the execution policy blocks `npm.ps1` and
must not be changed).

## Run the app

```powershell
# from repo root; migrations run automatically on startup
$env:PYTHONPATH="backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000**. First visit asks to create the owner account; after that sign in.
The built SPA lives in `frontend/dist` and is served by FastAPI (rebuild with
`cd frontend; npm.cmd run build` after UI changes).

Frontend development mode (hot reload, proxies `/api` to :8000):
`cd frontend; npm.cmd run dev` → http://127.0.0.1:5173.

### Historical seed loader (CLI)

```powershell
$env:PYTHONPATH="backend"
.\.venv\Scripts\python.exe -m app.etl.historical_seed preview --file backend\data\attendance_seed_2026.json --db backend\data\manual_watchtower.db
.\.venv\Scripts\python.exe -m app.etl.historical_seed apply   --file backend\data\attendance_seed_2026.json --db backend\data\manual_watchtower.db
```

`apply` is transactional (`BEGIN IMMEDIATE`), idempotent by date, skips differing rows unless
`--conflict-policy overwrite`, never overwrites `MANUAL` rows, and creates no punch rows.

## Configuration

All runtime settings come from environment variables / `.env` with prefix `MW_` — see
`.env.example`. The real `.env`, the SQLite database (`backend/data/manual_watchtower.db*`),
backups, uploaded seed files, and all personal data are gitignored and must never be committed.

## Data notes

- Real attendance dataset (2026-10-20 → 2026-12-16, 58 records) lives in the gitignored local DB;
  the JSON seed is at `backend/data/attendance_seed_2026.json` (gitignored).
- Durations are stored as integer seconds; `—` is stored as `NULL`, never `0`; money is integer
  paise, never floats.
- Excel import/export is an **optional post-release enhancement**, not required for the initial
  release.
- Owner working pattern and expectation notes (9h/day company expectation, 9:00–18:00 window,
  5-day week, flexible balancing) are recorded in `documents/owner_working_pattern.md`.

## Documentation

Start with `documents/context.md` (current state) and `documents/plan.md` (roadmap).
Decisions live in `documents/decisions/`; open policy decisions (OPEN-1..10) in
`documents/decisions/0003-open-leave-and-average-policies.md`.

# Manual Watchtower

Local-first, single-owner **attendance, working-hour, leave and personal expense intelligence**
application. Everything runs on your Windows machine at `http://127.0.0.1:8000` — no cloud, no
mandatory external APIs, no telemetry.

> **Status:** Phase 0 (environment, Git/GitHub, governance, documentation) is complete.
> No application code exists yet. See `documents/implementation_checklist.md`.

## What it will do

- Track daily attendance by floor (2nd floor, 1st floor, combined), break/outside, total span and
  status, with status labels/colours stored in the database.
- Working-hour analytics (daily, weekly, monthly, yearly) against a 9h / 9h30 / 10h target on
  either Combined Floor Time or Total Span.
- Leave planner, month-end projection, max-leave simulation and an exit-time calculator.
- Personal expense ledger with editable categories, NEED / WANT / SAVINGS_INVESTMENT types,
  payment methods, monthly per-category budgets, and office-day vs non-office-day insights.
- Unified interactive calendar combining attendance and expenses per day.
- Read-only SQLite Database Inspector, local authentication, backup and restore.

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.14 (min 3.11), FastAPI, SQLAlchemy 2.1, SQLite 3 (WAL), Alembic, Pydantic v2 |
| Auth | pwdlib + Argon2, PyJWT, HTTP-only cookies, CSRF token |
| Frontend | React 19, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, TanStack Table v8, Recharts, React Hook Form + Zod |
| Tests | Pytest, HTTPX, Vitest, React Testing Library, Playwright |
| Tooling | Ruff, MyPy, ESLint, Prettier, pre-commit, uv (venv installs), Git + GitHub |

## Repository layout

```
AGENTS.md, SKILLS.md, README.md, .gitignore, .env.example
pyproject.toml, requirements-dev.txt, .pre-commit-config.yaml
backend/        requirements.txt, data/ (gitignored), app/, tests/, migrations/  (created per milestone)
frontend/       (created in Phase 5)
documents/      plan, context, session_log, requirements, domain_model, business_rules,
                architecture, schema, design, api_specification, testing_strategy, security,
                deployment, implementation_checklist, decisions/, implementation/, test_reports/
```

## Setup (Windows / PowerShell)

```powershell
# 1. Python environment (already created as .venv)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt

# 2. Pre-commit hooks
.\.venv\Scripts\pre-commit.exe install

# 3. Environment file
Copy-Item .env.example .env    # then edit MW_JWT_SECRET

# 4. Quality checks
.\.venv\Scripts\ruff.exe check backend
.\.venv\Scripts\pytest.exe
```

From PowerShell **always call `npm.cmd`**, never `npm` (the execution policy blocks `npm.ps1` and
must not be changed).

## Configuration

All runtime settings come from environment variables / `.env` — see `.env.example`. The real
`.env`, the SQLite database (`backend/data/manual_watchtower.db*`), backups, and all personal
data are gitignored and must never be committed.

## Data notes

- The initial attendance dataset (Oct 20 – Dec 16, 2026) is loaded through a one-time local
  loader; it is not part of the repository.
- Durations are stored as integer seconds; `—` is stored as `NULL`, never `0`.
- Excel import/export is an **optional post-release enhancement**, not required for the initial
  release.

## Documentation

Start with `documents/context.md` (current state) and `documents/plan.md` (roadmap).
Decisions live in `documents/decisions/`.

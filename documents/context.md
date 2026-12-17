# context.md — Living project state

> Read this first in every session. Update it after every milestone.
> Last updated: 2026-12-17 (Phase 1.1 / 1.6 + historical loader)

## Current position

- **Phase:** 1 — Domain analysis and requirements. 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8 done.
  **Blocked:** 1.3 & 1.9 (owner answers to ADR 0003). Phase 2 **not started** (awaits Phase 1 review).
- **Latest commit on `main`:** `b2c2bf5` (Phase 0 verified) + Phase 1 commits pushed after this update.
- **Next milestone:** owner answers to OPEN-1..10 (`documents/decisions/0003-open-leave-and-average-policies.md`),
  then Phase 1 review → Phase 2.
- **Application code so far:** only `backend/app/etl/historical_seed.py` (one-time historical
  loader) with 32 tests. No web API, no DB schema/migration yet.

### Phase 1 progress (2026-12-17)

| Item | State |
|---|---|
| Historical dataset | `backend/data/attendance_seed_2026.json` — 58 records, Oct 20–Dec 16 2026, gitignored, SHA-256 `c1dad1de…`, validated 0 problems |
| Status counts | Attendance 37 · Weekly off 15 · Paid leave 3 · Holiday + weekly off 1 · Attendance – missing punch 1 · Not logged 1 |
| Data consistency | 0 combined-floor mismatches, 0 span gaps; NULL durations preserved; no zeros; no punch timestamps |
| Loader | `backend/app/etl/historical_seed.py`: `read_seed` / `preview` / `apply`; CLI `python -m app.etl.historical_seed preview\|apply --file <json> --db <sqlite>`; explicit invocation only; BEGIN IMMEDIATE; idempotent; skip/overwrite conflict policy; manual rows never overwritten |
| Tests | `backend/tests/test_historical_seed.py` — **32 passed**; ruff/format/mypy clean (report: `test_reports/phase1-historical-loader.md`) |
| Open policies | ADR 0003 — OPEN-1..10 still await owner; provisional defaults only |

### Verified commands (Phase 1)

```powershell
.\.venv\Scripts\pytest.exe                       # 32 passed
.\.venv\Scripts\ruff.exe check backend           # All checks passed!
.\.venv\Scripts\mypy.exe backend\app             # Success: no issues found in 2 source files
.\.venv\Scripts\python.exe -m app.etl.historical_seed preview --file backend/data/attendance_seed_2026.json --db <db>
```

(PowerShell needs `$env:PYTHONPATH="backend"` before `python -m app.etl.historical_seed`.)

### Phase 0 completion summary (2026-12-17)

| Item | State |
|---|---|
| Workspace + `.venv` (Python 3.14.10, pip 26.3.1, 63 locked packages) | done & verified |
| Git repo on `main`, `origin` connected, GCM auth working | done & verified |
| Governance: `.gitignore`, `.env.example`, `pyproject.toml`, `.pre-commit-config.yaml` (hooks installed), `requirements-dev.txt`, `backend/requirements.txt`, `requirements.lock.txt` | done |
| Docs: `AGENTS.md`, `SKILLS.md`, `README.md` + 14 `documents/*.md` + 2 ADRs + `implementation/phase-0.md` | done |
| Tests | none yet (no application code). Checks run: import+Argon2 probe, `ruff check backend` → All checks passed, pre-commit hooks passed on commit |
| Blockers for Phase 1 | (1) attendance rows not supplied; (2) OPEN-1..10 policy answers |

## Environment (verified 2026-12-17)

| Item | Value |
|---|---|
| Workspace | `C:\Users\PawanSimha\Compnay\Conneqtion Group\FDE - Projects\Manual Watchtower` |
| OS / shell | Windows, PowerShell 5.1 (`powershell.exe` configured in `opencode.json`) |
| Python | 3.14.10 at `AppData\Local\Programs\Python\Python314` (only installed version) |
| venv | `.venv/` — pip 26.3.1; installs via `uv pip install --python .\.venv\Scripts\python.exe` |
| Key deps | fastapi 0.168.1, sqlalchemy 2.1.10, alembic 1.20.1, pydantic 2.14.4, pandas 3.1.2, openpyxl 3.1.5, pwdlib 0.4.2 + argon2-cffi 25.1.0, PyJWT 2.15.1, pytest 9.2.0, httpx 0.29.0, ruff 0.17.7, mypy 2.5.0, pre-commit 4.7.0, uvicorn 0.58.0 |
| Node / npm | Node v22.23.5; npm 10.9.9 — **must call `npm.cmd`** (execution policy Restricted, do not change) |
| Git | 2.56.1.windows.2; identity PawanSimhaR-CI078 / pawan.simha@conneqtiongroup.com |
| GitHub auth | Git Credential Manager 3.1.0 (`credential.helper=manager` in Git etc/gitconfig); `gh` CLI **not installed** (by decision) |
| OpenCode | config `~/.config/opencode/opencode.json`: default agent `fast`, plugins ponytail + superpowers 7.0.2, custom agent files present, MCP `browse` |
| Subagents | `explore`, `general` only (see `SKILLS.md`) |

## Repository state

- Branch `main`, remote `origin` = `https://github.com/PawanSimhaR-CI078/Manual-Watchtower.git`
- Remote was **empty** at bootstrap (`git ls-remote` returned no refs) → no history reconciliation needed.
- Tracked files: governance + documentation only. No app code, no DB, no personal data.

## Database state

Not created yet. Planned path: `backend/data/manual_watchtower.db` (gitignored).
Planned tables (10): `users`, `work_years`, `attendance_statuses`, `attendance_logs`,
`attendance_punches`, `expense_categories`, `payment_methods`, `expenses`, `category_budgets`,
`import_batches`. Planned pragmas: WAL, foreign_keys=ON, synchronous=FULL, busy_timeout=5000;
writes via `BEGIN IMMEDIATE`.

## API state

None implemented. Planned base `http://127.0.0.1:8000/api/v1`, cookie JWT + CSRF, documented in
`api_specification.md`.

## Locked decisions (details in `decisions/0001-bootstrap-decisions.md`)

1. GitHub auth via GCM browser sign-in; no `gh`.
2. All npm through `npm.cmd`; PowerShell execution policy untouched.
3. Historical dataset (Oct 20 – Dec 16, 2026) loaded by a **one-time local loader**, not Excel.
   Durations/statuses preserved exactly; integer seconds; `—` → NULL; no invented punch times;
   discrepancies flagged, never auto-corrected. **Actual rows not yet supplied.**
4. Excel import/export = **optional post-release enhancement**, not a release dependency.
5. Python 3.14.10 (meets ≥3.11 requirement, wheels all present), `uv` for installs.
6. `main` + per-area `feature/*` branches; `develop` branch skipped deliberately.
7. Superpowers methodology applies; only `explore`/`general` subagents are callable here.

## Open issues / blockers

| # | Issue | Affects | Owner action |
|---|---|---|---|
| 1 | ~~Attendance rows missing~~ **resolved 2026-12-17** — 58 records validated from `backend/data/attendance_seed_2026.json` | 1.6, 2.15 | none |
| 2 | Leave-credit/denominator/projection policies unanswered — OPEN-1..10 in ADR 0003 | 1.3, 4.7, 4.14 | answer ADR 0003 (`OPEN-1=A, ...`) |
| 3 | npm scripts blocked in PS (`npm.ps1`) — workaround `npm.cmd` works | Phase 5 | none |
| 4 | Loader `apply()` not yet wired to the application DB (no schema/migration yet) | 2.15 | none — Phase 2 |
| 5 | No seeded statuses/colours in the DB yet (loader requires them present) | 2.15 | none — Phase 2 seeds |

## Startup commands (once backend exists)

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
npm.cmd --prefix frontend run dev     # Vite dev server, Phase 5
.\.venv\Scripts\pytest.exe            # tests
```

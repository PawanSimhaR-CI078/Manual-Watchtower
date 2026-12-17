# context.md — Living project state

> Read this first in every session. Update it after every milestone.
> Last updated: 2026-12-17 (Phase 0.7)

## Current position

- **Phase:** 0 — Environment, GitHub, governance → **VERIFIED / complete**
- **Latest commit on `main`:** `5f54aa1` (pushed to `origin/main`, verified via `git ls-remote`)
- **Next milestone:** Phase 1.1 — define attendance domain; then Phase 1.3 / 1.6 (owner input needed)
- **Application code:** none yet (intentional — Phase 0 must not implement features)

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
| 1 | Attendance rows for Oct 20 – Dec 16, 2026 not provided in conversation (only range given) | 1.6, 2.15, 4.11 | supply file path or paste rows |
| 2 | Leave-credit/denominator policies unanswered (see `business_rules.md` OPEN-1..8) | 1.3, 4.7 | answer in Phase 1 |
| 3 | npm scripts blocked in PS (`npm.ps1`) — workaround `npm.cmd` works | Phase 5 | none |

## Startup commands (once backend exists)

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
npm.cmd --prefix frontend run dev     # Vite dev server, Phase 5
.\.venv\Scripts\pytest.exe            # tests
```

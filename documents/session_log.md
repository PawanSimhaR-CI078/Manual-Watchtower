# session_log.md — Chronological development log

Newest entries last. Never fabricate results; record only what was actually observed.

---

## 2026-12-17 — Phase 0: Environment, GitHub bootstrap, governance, documentation

**Milestones:** 0.1 → 0.7

### Environment inspection (0.1) — observed

- Workspace empty (only `.`/`..`), no `.git`.
- PowerShell 5.1.26100.10248. ExecutionPolicy all scopes Undefined (effective Restricted).
- `python --version` → Python 3.14.10 (only installed interpreter; `py -0p` shows only 3.14).
- `git --version` → git 2.56.1.windows.2. Global identity set. `credential.helper` resolved to
  `manager` via `.../Programs/Git/etc/gitconfig`; `git-credential-manager --version` → 3.1.0.
- `node --version` → v22.23.5. `npm --version` failed (npm.ps1 blocked); `npm.cmd --version` → 10.9.9.
- `gh` not found → not installed, per decision.
- OpenCode config: default agent `fast`, plugins `@dietrichgebert/ponytail`,
  `superpowers@git+https://github.com/obra/superpowers.git` (v7.0.2), MCP `browse`.
- Skills: all 13 required methodology skills exposed. Custom agents dir has 6 `.md` files;
  callable subagent types are `explore` and `general`.

### GitHub connection (0.2)

- `git ls-remote https://github.com/PawanSimhaR-CI078/Manual-Watchtower.git` → no refs (empty repo).
- `git init -b main`; `git remote add origin <url>`; `git fetch origin` → succeeded, no auth prompt
  (public empty repo). `origin` resolves to the required fetch and push URLs.

### Python environment (0.3)

- `python -m venv .venv` created. `.venv\Scripts\python.exe --version` → 3.14.10.
- `.venv\Scripts\python.exe -m pip --version` → pip 26.2.2 from `.venv\Lib\site-packages`; upgraded
  to pip 26.3.1.
- `pip install -r requirements-dev.txt` was interrupted twice by the user (slow network). It had
  already installed ~50 packages. Remaining packages installed with
  `uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt` (uv 0.x already on
  machine). Verified list: fastapi 0.168.1, sqlalchemy 2.1.10, alembic 1.20.1, pydantic 2.14.4,
  pydantic-settings 2.16.4, pandas 3.1.2, openpyxl 3.1.5, pwdlib 0.4.2, argon2-cffi 25.1.0,
  PyJWT 2.15.1, pytest 9.2.0, pytest-cov 7.1.0, httpx 0.29.0, uvicorn 0.58.0, ruff 0.17.7,
  mypy 2.5.0, pre-commit 4.7.0.
- Import probe passed: `imports ok 0.168.1 2.1.10 1.20.1 2.14.4` plus Argon2 `PasswordHash`
  hash+verify round-trip.

### Files created

- `.gitignore`, `.env.example`, `pyproject.toml`, `.pre-commit-config.yaml`,
  `requirements-dev.txt`, `backend/requirements.txt`, `backend/data/.gitkeep`
- `AGENTS.md`, `SKILLS.md`, `README.md`
- `documents/`: `plan.md`, `context.md`, `session_log.md`, `requirements.md`, `domain_model.md`,
  `business_rules.md`, `architecture.md`, `schema.md`, `design.md`, `api_specification.md`,
  `testing_strategy.md`, `security.md`, `deployment.md`, `implementation_checklist.md`
- `documents/decisions/0001-bootstrap-decisions.md`, `documents/decisions/0002-historical-dataset.md`
- `documents/implementation/phase-0.md`, `documents/test_reports/.gitkeep`

### Decisions taken with owner

- GCM browser sign-in on first push; no `gh` install.
- `npm.cmd` only; no execution-policy change.
- Historical dataset via one-time local loader; Excel import/export deferred to post-release.
- Python 3.14 accepted; `uv` for installs into `.venv`.

### Tests executed

- No application code yet → no pytest suite. Verification = import/Argon2 probe, ruff check on
  `backend/` (only `requirements.txt` + `.gitkeep` present), `pre-commit` hook install/run.

### Git

- `pre-commit install` → `pre-commit installed at .git\hooks\pre-commit`.
- First commit run: pre-commit hooks downloaded (slow network), `end-of-file-fixer` fixed
  `requirements.lock.txt` and blocked the commit (exit 1) — expected hook behaviour.
- Re-staged and committed: `5f54aa1` `chore(bootstrap): environment, github connection, governance and documentation` (29 files).
- `git push -u origin main` → `* [new branch] main -> main`, tracking `origin/main` set (GCM auth succeeded).
- Verified: `git ls-remote origin` → `5f54aa10d690c29d37e8d7e2b094717afa74a284 refs/heads/main`.
- `git status -sb` → `## main...origin/main` clean.
- `git check-ignore` confirmed `.venv`, `.env`, `.env.local`, `backend/data/*.db*`, `backend/data/backups/*`, `backend/data/historical.json`, `frontend/node_modules/*` are all ignored.

### Remaining work

- Phase 1.1 → 1.9. Blocked inputs: attendance rows (1.6) and leave policy answers (1.3).

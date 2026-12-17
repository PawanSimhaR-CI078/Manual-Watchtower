# Phase 0 implementation plan — Environment, GitHub, governance

Objective: a safe, reproducible workspace connected to the empty GitHub repository, with verified
tooling, project governance files and a populated documentation foundation. **No application
features.**

## 0.1 Environment inspection — DONE (evidence in session_log 2026-12-17)

Windows/PowerShell 5.1; Python 3.14.10; Git 2.56.1 + GCM 3.1.0; Node 22.23.5; npm 10.9.9 via
`npm.cmd`; no `gh`; OpenCode plugins ponytail + superpowers 7.0.2; subagents `explore`, `general`.

## 0.2 GitHub connection — DONE

`git ls-remote` confirmed empty remote → `git init -b main` → `remote add origin <url>` →
`git fetch origin` clean → helper `manager` already set in Git system config.

## 0.3 Python environment — DONE

`.venv` created from Python 3.14.10; pip upgraded 26.2.2 → 26.3.1; deps installed (pip partially,
finished with `uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt`);
import + Argon2 probe passed.

## 0.4 Configuration — DONE

`.gitignore` (venv, caches, env, DB/WAL/backups/personal data, frontend build, IDE),
`.env.example` (no real secrets), `pyproject.toml` (ruff/pytest/mypy/coverage),
`.pre-commit-config.yaml` (hygiene + ruff; no main-branch block), `backend/requirements.txt`,
`requirements-dev.txt`, `requirements.lock.txt`.

## 0.5 Superpowers verification — DONE

`SKILLS.md` lists verified skills and agents.

## 0.6 Documentation foundation — DONE

Root: `AGENTS.md`, `SKILLS.md`, `README.md`. `documents/` 14 files + `decisions/` (0001, 0002) +
`implementation/` + `test_reports/`.

## 0.7 Git baseline — commands

```powershell
.\.venv\Scripts\pre-commit.exe install
.\.venv\Scripts\pre-commit.exe run --all-files
.\.venv\Scripts\ruff.exe check backend
.\.venv\Scripts\pytest.exe            # no tests yet -> "no tests ran" expected
git add -A ; git status ; git diff --cached --stat
git commit -m "chore(bootstrap): environment, github connection, governance and documentation"
git push -u origin main
```

**Acceptance:** push succeeds; `git ls-remote origin` lists `refs/heads/main`; no `.env`, DB or
personal data tracked (`git ls-files` check).

## Next phase entry criteria

Phase 1 starts only after the owner reviews this report. Open inputs: attendance rows (1.6),
leave policy answers (1.3).

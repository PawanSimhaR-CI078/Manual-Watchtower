# AGENTS.md — Manual Watchtower

Permanent instructions for every OpenCode session in this repository. Read this file,
`documents/context.md`, and `documents/implementation_checklist.md` before changing anything.

## Project

Manual Watchtower is a **local-first, single-owner** attendance, working-hour, leave-planning and
personal-expense application. FastAPI + SQLAlchemy 2.0 + SQLite (backend), React 19 + TypeScript +
Vite + Tailwind + shadcn/ui (frontend). It runs only on `http://127.0.0.1:8000`, with no cloud
services and no mandatory external APIs.

## Ground rules

1. **Repository is authoritative.** Do not infer completion from a chat summary. Check the files,
   the checklist and the tests. Never mark a milestone `VERIFIED` without recorded evidence
   (command + actual output) in `documents/session_log.md` or `documents/test_reports/`.
2. **Small milestones.** One cohesive responsibility per milestone. Write/execute tests, review the
   diff, update docs, commit. Never generate the whole app in one pass.
3. **TDD.** Write the failing test first for every business rule, calculation or API contract.
   Tests encode agreed business rules — never change a rule just to make a test pass.
4. **Integer arithmetic.** Durations are integer seconds; money is integer minor units (paise).
   Never use `REAL`/float for either.
5. **Never silently fix data.** Imported/loaded durations and statuses are preserved exactly.
   Discrepancies (e.g. `combined_floor != floor1 + floor2`) are flagged, not rewritten.
6. **`—` means missing (NULL), not zero.** Leave-credit and average policies are OPEN decisions
   (see `documents/business_rules.md`); do not assume them.
7. **No invented punch timestamps.** The historical dataset carries aggregate durations only.
8. **Excel import/export is out of initial-release scope.** It is an optional post-release
   enhancement. Do not add it as a dependency of Phase 1 or any core milestone.

## Environment (Windows / PowerShell)

- Always use `.\.venv\Scripts\python.exe` (or activate `.venv`). Never rely on global Python.
- Always call **`npm.cmd`** (never `npm`) from PowerShell; execution policy is intentionally
  `Restricted` and must not be changed.
- Package installs: `uv pip install --python .\.venv\Scripts\python.exe -r requirements-dev.txt`
  (fast) or `.\.venv\Scripts\python.exe -m pip install ...`.
- Git auth uses the built-in Git Credential Manager (`credential.helper=manager`). No `gh` CLI.

## Data protection (non-negotiable)

- Never commit `.env`, the SQLite DB, `-wal`/`-shm` files, backups, or any personal attendance or
  expense data. `backend/data/` (except `.gitkeep`) is gitignored — keep it that way.
- Never expose password hashes, JWT secrets or arbitrary SQL through any API or UI.
- Never use destructive Git commands (`push --force`, `reset --hard`, `clean -fd`) without the
  user's explicit confirmation. Never rewrite remote history.

## Git workflow

- `main` is the stable baseline. Feature work may use `feature/<area>` branches; merge back to
  `main` when the milestone's tests pass. Commit messages: `type(scope): summary`
  (`feat`, `fix`, `test`, `docs`, `chore`, `refactor`).
- Update after every milestone: `documents/context.md`, `documents/session_log.md`,
  `documents/implementation_checklist.md` (and any technical doc whose facts changed).

## Skills & agents

See `SKILLS.md` for which skills/subagents apply to which kind of task. Use process skills
(`brainstorming`, `writing-plans`, `test-driven-development`, `systematic-debugging`,
`verification-before-completion`) before the matching work. Subagents available in this
environment: `explore`, `general`. Never give two agents write access to the same files.

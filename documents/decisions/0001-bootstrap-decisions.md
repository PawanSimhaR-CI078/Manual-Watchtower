# ADR 0001 — Phase 0 bootstrap decisions

- **Date:** 2026-12-17
- **Status:** Accepted (owner-approved)

## Context

Fresh empty workspace, empty GitHub repository, Windows PowerShell 5.1 laptop with Python 3.14,
Node 22, Git + GCM, no GitHub CLI. Owner wants a local-first, single-owner application with strict
data-privacy rules and no Excel dependency for the initial release.

## Decisions

1. **Git authentication** — use the Git Credential Manager bundled with Git for Windows
   (`credential.helper=manager`, GCM 3.1.0). Browser sign-in on first push. Do **not** install
   `gh` CLI.
2. **npm** — always invoke `npm.cmd` from PowerShell. Do not alter the execution policy.
3. **Python** — use installed Python 3.14.10 for `.venv` (meets ≥ 3.11). Install packages with
   `uv pip install --python .\.venv\Scripts\python.exe` because plain pip was slow. Runtime deps
   are declared unpinned in `backend/requirements.txt`; resolved versions are captured in
   `requirements.lock.txt`.
4. **Branching** — `main` is the stable line; short-lived `feature/<area>` branches optional per
   phase. `develop` branch deliberately skipped (single-owner repo, no PR gate).
5. **Tools** — Ruff, MyPy, pre-commit configured at repo root. No Docker/Postgres/Redis.
6. **Attendance initial dataset** — historical records (2026-10-20 … 2026-12-16) are loaded by a
   **one-time local loader**; no Excel workbook required. Personal data and DB are gitignored.
   Durations are integer seconds; `—` → NULL; statuses preserved; no invented punch timestamps; no
   silent recalculation.
7. **Excel** — multi-sheet import/export is **deferred to an optional post-release enhancement**
   and removed from all initial-release acceptance criteria.
8. **Open policies** — leave-credit/average questions (OPEN-1..10 in `business_rules.md`) stay
   open; nothing guesses them silently; provisional defaults are isolated and labelled.

## Consequences

- No `gh`-based automation; release/push steps rely on git + GCM.
- Python 3.14 is slightly ahead of the most common 3.11/3.12 deployments; all pinned wheels were
  installed and import-verified on 3.14.10.
- Spreadsheet round-tripping is unavailable until the optional module is built; the loader uses
  JSON/CSV/structured text as its source format (final format confirmed in ADR 0002).
- Leave-planning results show a "provisional policy" marker until the owner answers OPEN-1..10.

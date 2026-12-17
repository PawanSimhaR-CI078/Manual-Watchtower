# implementation_checklist.md — Milestone tracker

Statuses: `NOT_STARTED` · `IN_PROGRESS` · `BLOCKED` · `COMPLETED` · `VERIFIED`
A milestone is `COMPLETED` when work exists; `VERIFIED` only when the evidence line is filled with
the command/result actually observed. Evidence details live in `documents/session_log.md`.

Last updated: 2026-12-17

## Phase 0 — Environment, GitHub, governance

| ID | Milestone | Status | Evidence |
|---|---|---|---|
| 0.1 | Inspect Windows environment | VERIFIED | `session_log.md` 2026-12-17: Python 3.14.10, Git 2.56.1, Node v22.23.5, npm 10.9.9, GCM 3.1.0, PS 5.1 |
| 0.2 | GitHub connection | VERIFIED | `git remote -v` → origin URL; `git ls-remote origin` → no refs (empty repo); helper `manager` (GCM 3.1.0) |
| 0.3 | Python virtual environment | VERIFIED | `.venv\Scripts\python.exe --version` → 3.14.10; pip 26.3.1; import probe ok |
| 0.4 | Project configuration | VERIFIED | `.gitignore`, `.env.example`, `pyproject.toml`, `.pre-commit-config.yaml`, `requirements-dev.txt`, `backend/requirements.txt` |
| 0.5 | Superpowers & agents verification | VERIFIED | `SKILLS.md` — superpowers 7.0.2, 13 methodology skills present, subagents: explore/general |
| 0.6 | Documentation foundation | VERIFIED | root: AGENTS.md, SKILLS.md, README.md; `documents/` 14 files + 3 dirs |
| 0.7 | Git baseline commit pushed | VERIFIED | commit `5f54aa1`; `git ls-remote origin` → `5f54aa10d690c29d37e8d7e2b094717afa74a284 refs/heads/main`; tree clean |

## Phase 1 — Domain analysis and requirements

| ID | Milestone | Status | Evidence |
|---|---|---|---|
| 1.1 | Attendance domain defined | VERIFIED | `domain_model.md` (entities, definitions, dataset profile); 58-record validation 0 problems |
| 1.2 | Working-hour calculations defined | COMPLETED | `business_rules.md` §1–2, §3 formulas; surplus definition dependent on OPEN-5 |
| 1.3 | Leave / holiday policies resolved | BLOCKED | `decisions/0003-open-leave-and-average-policies.md` — OPEN-1..10 await owner |
| 1.4 | Expense domain defined | COMPLETED | `domain_model.md` §Expense*, `business_rules.md` §4; seeds in `schema.md` |
| 1.5 | Budget & savings rules defined | COMPLETED | `business_rules.md` §4 (BR-E-01..08; OPEN projection default noted) |
| 1.6 | Historical dataset received + validated | VERIFIED | `backend/data/attendance_seed_2026.json` (gitignored), 58 records, 0 errors; `test_reports/phase1-historical-loader.md` |
| 1.7 | Calendar & dashboard behaviour defined | COMPLETED | `requirements.md` FR-ATT-09/10, FR-MNT-05; `design.md` page specs |
| 1.8 | Requirements documented with IDs | COMPLETED | `requirements.md` FR-*/NFR-* |
| 1.9 | Unresolved rules reviewed with owner | BLOCKED | ADR 0003 sent for approval; Phase 1 review pending |

**Early loader delivery (from planned 2.15):** `backend/app/etl/historical_seed.py` — preview +
transactional, idempotent apply; `backend/tests/test_historical_seed.py` 32 tests passed; real
seed dry-run 58 insert / 0 errors. Wiring it to the real application DB stays in 2.15.

## Phase 2 — Database & architecture

| ID | Milestone | Status |
|---|---|---|
| 2.1–2.10 | Schema, ERD, constraints, indexes, audit columns | VERIFIED — `backend/app/models.py` (10 tables, CHECK/UNIQUE/FK/indexes, audit columns), `test_database.py` |
| 2.11 | SQLAlchemy models | VERIFIED — `backend/app/models.py` |
| 2.12 | Alembic initial migration | VERIFIED — `backend/migrations/versions/0001_initial_schema.py`, seeds 7 statuses / 8 categories / 6 payment methods; auto-upgrade on startup |
| 2.13 | ACID transaction manager | VERIFIED — `backend/app/database.py`: WAL, FK ON, synchronous=FULL, busy_timeout, BEGIN IMMEDIATE on every transaction |
| 2.14 | Integrity/rollback/concurrency tests | VERIFIED — `backend/tests/test_database.py` (8 passed): pragmas, FK, CHECK, UNIQUE, rollback, updated_at, migration+seeds |
| 2.15 | One-time historical loader → real DB | VERIFIED — CLI `apply` wired to real DB: 58 inserted, 0 updated, 0 errors; API `/imports/historical/preview|commit`; no punches created; manual rows never overwritten |

## Phase 3 — UI/UX design system

| ID | Milestone | Status |
|---|---|---|
| 3.1–3.12 | Design research, identity, tokens, navigation, page specs, components | COMPLETED (implementation) — custom Tailwind v4 design tokens/classes, sidebar navigation, modal/badge/stat components, light/dark/system theme; formal design research docs not produced |

## Phase 4 — Backend

| ID | Module | Status |
|---|---|---|
| 4.1 | Configuration & startup | VERIFIED — `app/config.py`, `app/main.py` lifespan migrations; `/api/v1/health` |
| 4.2 | Authentication | VERIFIED — `app/routers/auth.py`, `app/security.py`: setup-once, bcrypt/pwdlib hash, HttpOnly cookie JWT, CSRF header, logout revocation, rate limiting, change-password invalidation |
| 4.3 | User settings | VERIFIED — `app/routers/settings.py`: target 9/9.5/10h, basis, currency, theme, policy object with provisional/confirmed status |
| 4.4 | Attendance CRUD | VERIFIED — `app/routers/attendance.py`: list/filter/paginate/create/get/patch/delete(confirm), flags computed not rewritten |
| 4.5 | Punch management | VERIFIED — punches list/add/delete, CHECK requires time or is_missing_punch |
| 4.6 | Duration engine | VERIFIED — `app/utils.py` + `app/services/intelligence.py`: integer seconds, parse/format, quality flags, exit-time crossing midnight |
| 4.7 | Leave planner | COMPLETED — `/intelligence/leave-simulation`; rules driven by configurable policy (OPEN-1..10 provisional until confirmed) |
| 4.8 | Expense CRUD | VERIFIED — `app/routers/expenses.py`: CRUD, filters, search, confirm-delete, integer minor units |
| 4.9 | Categories & payment methods | VERIFIED — CRUD with in-use protection, 8 seeded categories, 6 seeded payment methods |
| 4.10 | Monthly budgets | VERIFIED — upsert per category/month, spent/remaining/over-budget/projected month-end |
| 4.11 | Historical loader API | VERIFIED — `app/routers/imports.py`: upload preview (hash, rows, flags, errors), commit with conflict policy, history; transactional |
| 4.12 | Excel export (OPTIONAL, post-release) | DEFERRED |
| 4.13 | Calendar aggregation | VERIFIED — `app/routers/calendar.py`: per-day attendance + expense totals + events; event CRUD (`/calendar/events`) |
| 4.14 | Analytics | VERIFIED — `/expenses/analytics`: category, type, payment method, day, month, office/non-office split, savings separated |
| 4.15 | Database inspector | VERIFIED — `app/routers/inspector.py`: read-only allow-listed tables, no raw SQL, filter operators allow-listed, sensitive columns hidden |
| 4.16 | Backup & restore | VERIFIED — `app/routers/maintenance.py`: SQLite Online Backup API, integrity_check, sha256, verify, restore with typed confirm + automatic safety backup |
| 4.17 | API integration & error format | VERIFIED — `/api/v1` prefix, uniform `{error:{code,message,details,request_id}}`, CSRF on all mutations, integration tests |

## Phase 5 — Frontend

| ID | Module | Status |
|---|---|---|
| 5.1–5.21 | Bootstrap → responsive/a11y pass (see `plan.md`) | COMPLETED — React 19 + TS + Vite + Tailwind v4 app (`frontend/`), 10 pages: Dashboard, Attendance, Calendar, Expenses, Budgets, Analytics, Import, Inspector, Maintenance, Settings/Auth; `npm.cmd run typecheck` and `npm.cmd run build` clean; served by FastAPI at `http://127.0.0.1:8000` |

## Phase 6 — Integration & advanced intelligence

| ID | Feature | Status |
|---|---|---|
| 6.1–6.10 | Unified calendar, correlations, projections, search, reports | IN_PROGRESS — unified calendar, projection/leave simulation, expense search, office/non-office split delivered; correlation/report extras not built |

## Phase 7 — Testing, security, UAT, release

| ID | Verification | Status |
|---|---|---|
| 7.1–7.15 | Unit/integration/E2E/security/recovery/performance/UAT/release | NOT_STARTED |

## Deferred beyond initial release

| Item | Status | Note |
|---|---|---|
| Excel multi-sheet import | DEFERRED | optional enhancement; not a release blocker |
| Excel export | DEFERRED | optional enhancement; not a release blocker |
| Auto-scheduled backups | DEFERRED | manual backup is in scope (4.16) |

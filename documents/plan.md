# plan.md — Master execution roadmap

Status legend: `NOT_STARTED` · `IN_PROGRESS` · `BLOCKED` · `COMPLETED` · `VERIFIED`
(COMPLETED = work done; VERIFIED = evidence recorded. Live status is tracked in
`documents/implementation_checklist.md`.)

Scope decisions locked on 2026-12-17 (see `documents/decisions/0001-bootstrap-decisions.md`):
- **Excel import/export is out of initial-release scope** → moved to *Optional post-release*.
- Historical attendance (Oct 20 – Dec 16, 2026) is loaded by a **one-time local loader**, not Excel.
- Python 3.14.10 is the runtime; `uv` is used to install into `.venv`; `npm.cmd` only; GCM auth.
- 8 phases, milestones under each. Each milestone ends with: tests run → review → docs update → commit.

## Phase 0 — Environment, GitHub and project governance

| ID | Task | Deliverable | Status |
|---|---|---|---|
| 0.1 | Inspect Windows environment | environment report in `session_log.md` | VERIFIED (report pending commit) |
| 0.2 | GitHub connection | `origin` set, fetch verified empty, GCM helper | VERIFIED |
| 0.3 | Python environment | `.venv`, deps importable | VERIFIED |
| 0.4 | Project configuration | `.gitignore`, `.env.example`, `pyproject.toml`, `.pre-commit-config.yaml` | COMPLETED |
| 0.5 | Superpowers verification | `SKILLS.md` inventory | COMPLETED |
| 0.6 | Documentation foundation | root files + `documents/**` | COMPLETED |
| 0.7 | Git baseline | bootstrap commit pushed to `origin/main` | COMPLETED |

**Acceptance:** GitHub connection verified · no credentials committed · `.venv` works · AGENTS.md
operational · all docs have real content · no application features implemented yet.

## Phase 1 — Domain analysis and requirements

Dependencies: Phase 0. Outcome: agreed, unambiguous rules before any schema is frozen.

| ID | Task | Deliverable |
|---|---|---|
| 1.1 | Attendance domain: fields, statuses, discrepancy rules | `domain_model.md` |
| 1.2 | Working-hour calculations: combined floor, total span, basis, targets | `business_rules.md` §attendance |
| 1.3 | Leave / holiday / weekly-off policies (OPEN questions asked to owner) | `business_rules.md` §leave |
| 1.4 | Expense domain: categories, types, payment methods, currency | `domain_model.md` §expense |
| 1.5 | Budget & savings: per-category monthly budget, investments excluded from consumption | `business_rules.md` §expense |
| 1.6 | Historical dataset definition (Oct 20 – Dec 16, 2026): columns, value encodings, source file location | `documents/decisions/0002-historical-dataset.md` |
| 1.7 | Calendar & dashboard behaviour: per-day join of attendance + expenses | `requirements.md` |
| 1.8 | Functional (FR-*) and non-functional (NFR-*) requirements with unique IDs | `requirements.md` |
| 1.9 | Review unresolved business rules with owner | `business_rules.md` OPEN section |

**Acceptance:** every calculation has a written formula; every ambiguous policy is either decided
by the owner (recorded in `decisions/`) or explicitly listed as OPEN with the default we will *not*
silently assume. **Blocker to resolve:** the actual attendance rows have not yet been provided.

## Phase 2 — Database design and architecture

Dependencies: Phase 1. Deliverables: `schema.md`, `architecture.md`, SQLAlchemy models, initial
Alembic migration, DB integrity tests, one-time historical loader.

| ID | Task |
|---|---|
| 2.1 | Normalised ERD for the 10 application tables |
| 2.2 | `users` + auth/session fields (bootstrap-first-user exception documented) |
| 2.3 | `attendance_logs` (+ `work_years`, `attendance_statuses`) |
| 2.4 | `attendance_punches` — supports incomplete punches, **NULL timestamps for historical rows** |
| 2.5 | Expenses, categories, payment methods (integer minor units) |
| 2.6 | `category_budgets` (unique category/year/month) |
| 2.7 | `import_batches` (reused as generic ingestion-batch history) |
| 2.8 | Audit/reserved columns on every table (`created_by/at`, `updated_by/at`, `reserved_col_1/2`) |
| 2.9 | FKs, CHECK constraints, indexes; status colours in DB, not frontend |
| 2.10 | Triggers/constraints; single owner for `updated_at` (no ORM+trigger duplication) |
| 2.11 | SQLAlchemy 2.0 models |
| 2.12 | Alembic initial migration (no `create_all()` in production path) |
| 2.13 | Connection/transaction manager: WAL, `foreign_keys=ON`, `synchronous=FULL`, `busy_timeout=5000`, `BEGIN IMMEDIATE` for writes — verified by test |
| 2.14 | Integrity + rollback + concurrency tests |
| 2.15 | **One-time historical loader** (local file → attendance_logs). Preserves durations/statuses exactly; `—`→NULL; no invented punches; flags `combined_floor != floor1+floor2`; idempotent by date; atomic; personal data file gitignored |

**Acceptance:** migration upgrades an empty DB, tests prove constraints/ACID behaviour, loader
round-trips a fixture dataset without altering any supplied value.

## Phase 3 — UI/UX and design system

Dependencies: Phase 1 (requirements); can run parallel to Phase 2. Deliverables: `design.md`
(tokens, components, page specs), `frontend/` skeleton.

| ID | Task |
|---|---|
| 3.1 | Visual direction + reference patterns (premium, calm, data-focused) |
| 3.2 | Brand identity, status palette sourced from DB metadata |
| 3.3 | Typography: Inter + JetBrains Mono, type scale |
| 3.4 | Spacing, radius, shadow, colour tokens (light + dark) |
| 3.5 | Navigation shell: Dashboard, Calendar, Attendance Intelligence, Expense Intelligence, Data Management, Database Inspector, Settings |
| 3.6–3.11 | Page specs: dashboard, calendar + day drawer, attendance table, expense ledger/budgets, DB inspector, responsive rules |
| 3.12 | Reusable components inventory (shadcn/ui base, tables, drawers, badges, states) |

**Acceptance:** `design.md` complete before full frontend build; tokens exist as code.

## Phase 4 — Backend development

Dependencies: Phase 2. Every module TDD, its own tests, router → service → repository layering.

| ID | Module | Focus |
|---|---|---|
| 4.1 | Configuration & startup | `config.py`, app factory, health |
| 4.2 | Authentication | first-run setup, Argon2, JWT cookie, CSRF, rate limit, logout |
| 4.3 | User settings | target 9h/9h30/10h, basis, currency, theme |
| 4.4 | Attendance CRUD | list/filter/paginate, manual edit, status lookup |
| 4.5 | Punch management | incomplete punches, derived timestamps |
| 4.6 | Duration engine | parse/format `Xh Ym Zs`, integer seconds, span vs floor |
| 4.7 | Leave planner | averages, surplus/deficit, remaining days, projection, simulation |
| 4.8 | Expense CRUD | search/filter/sort/paginate, integer minor units |
| 4.9 | Categories & payment methods | editable lookups, type classification |
| 4.10 | Monthly budgets | per category/month, used/remaining/overspend/projection |
| 4.11 | Historical loader API | upload/confirm/validate-only, no Excel formulas |
| 4.12 | *(optional, post-release)* Excel export | not required for release |
| 4.13 | Calendar aggregation | per-day attendance + expense join |
| 4.14 | Analytics | weekly/monthly/yearly, status & break trends, office vs non-office spend |
| 4.15 | Database inspector | read-only metadata + filtered rows, no raw SQL, no secrets |
| 4.16 | Backup & restore | SQLite Online Backup API, integrity check, pre-restore safety copy |
| 4.17 | API integration & error format | contract tests, `api_specification.md` |

## Phase 5 — Frontend development

Dependencies: Phase 3 + corresponding backend modules.

| ID | Module |
|---|---|
| 5.1–5.3 | Vite/React/TS strict bootstrap, theme + design tokens, router + nav shell |
| 5.4 | Login + first-time setup screens |
| 5.5 | Dashboard (today, monthly avg, target, surplus/deficit, expenses, warnings) |
| 5.6–5.7 | Monthly interactive calendar + day drawer |
| 5.8–5.9 | Attendance table (TanStack v8) + manual entry form |
| 5.10–5.11 | Import preview + import history (local loader) |
| 5.12–5.13 | Leave planner + exit-time calculator |
| 5.14–5.18 | Expense dashboard, ledger, forms, budgets, charts (Recharts) |
| 5.19 | Database Inspector UI (read-only) |
| 5.20 | Settings & maintenance (backup/restore, policy, thresholds) |
| 5.21 | Responsive + accessibility pass |

## Phase 6 — Integration and advanced intelligence

Dependencies: Phase 4 + 5. Milestones: unified calendar (6.1), office vs non-office spend (6.2),
monthly attendance↔expense correlation (6.3), surplus/deficit intelligence (6.4), leave simulation
(6.5), month-end projection (6.6), budget forecasting (6.7), global filter/search (6.8),
cross-module reports (6.9), export/report validation (6.10).

## Phase 7 — Testing, security, UAT and release

Dependencies: Phases 4–6. Milestones: backend unit (7.1) + integration (7.2) tests · frontend
component tests (7.3) · `tsc` strict (7.4) · production build (7.5) · Playwright E2E (7.6) ·
constraint tests (7.7) · rollback tests (7.8) · malformed input / invalid file tests (7.9) ·
auth/session security (7.10) · backup/restore verification (7.11) · performance measurements (7.12) ·
accessibility (7.13) · manual UAT (7.14) · release docs (7.15).

**Release acceptance:** every box in the master prompt §21 checked with evidence recorded here.

## Optional post-release enhancements (NOT release blockers)

- Excel multi-sheet import/export (OpenPyXL) with preview, conflict policy, round-trip tests.
- Automatic scheduled backups, currency configuration beyond INR, additional metrics.

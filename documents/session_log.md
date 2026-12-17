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

---

## 2026-12-17 — Phase 1.1 / 1.2 / 1.4–1.8 + historical dataset & one-time loader

**Milestones:** 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8 completed; 1.3, 1.9 blocked on owner (ADR 0003).

### Dataset

- Seed file found in workspace root → moved to `backend/data/attendance_seed_2026.json`.
  `git check-ignore` → `.gitignore:34:backend/data/*` matches it; `git status` clean.
- Validation against the supplied TSV/JSON: 58 records, 58 declared, dates contiguous
  2026-10-20 → 2026-12-16, weekdays match, every `*_seconds` equals its `source_durations` string,
  combined = floor_2 + floor_1, span = combined + break, **0 problems**.
- Status counts: Not logged 1 · Attendance 37 · Weekly off 15 · Paid leave 3 ·
  Holiday + weekly off 1 · Attendance – missing punch 1. NULL counts: floor_2 20, floor_1 38,
  combined 20, break 20, span 20; zero values 0.
- SHA-256 `c1dad1de626f8943a5dbbb90a462c32ea465ba2025d39060d0bb434ea599fd0e`.

### Files created

- `backend/app/etl/__init__.py`, `backend/app/etl/historical_seed.py` — seed loader
  (`parse_duration`, `read_seed`, `preview`, `apply`, quality flags, CLI).
- `backend/tests/test_historical_seed.py` — 32 tests (synthetic fixtures only).
- `documents/decisions/0003-open-leave-and-average-policies.md` — OPEN-1..10 decision paper.
- `documents/test_reports/phase1-historical-loader.md` — observed validation/test evidence.

### Files updated

- `documents/decisions/0002-historical-dataset.md` (dataset received), `documents/domain_model.md`
  (dataset profile), `documents/business_rules.md` (validation findings), `documents/context.md`,
  `documents/implementation_checklist.md`, `pyproject.toml` (per-file ruff ignores), this log.

### Tests executed (actual)

- `.\.venv\Scripts\pytest.exe` → **32 passed in 3.05s** (first run: 30 passed / 2 failed because the
  loader mutated `conn.row_factory`; fixed in `_rows_by_date` by using a local cursor).
- `.\.venv\Scripts\ruff.exe check backend` → All checks passed!
- `.\.venv\Scripts\ruff.exe format --check backend` → 3 files already formatted.
- `.\.venv\Scripts\mypy.exe backend\app` → Success: no issues found in 2 source files.
- Dry-run preview of the real seed against a temp schema → `total=58 insert=58 update=0
  unchanged=0 errors=0 warnings=0`, flags none.

### Not done / blocked

- Loader not yet run against the real app DB (no schema/migration — Phase 2, milestone 2.15).
- OPEN-1..10 unanswered → 1.3 / 1.9 open; policy-dependent calculations configurable/pending.
- Phase 2 not started, per instruction to await Phase 1 review.

---

## 2026-12-17 — Phases 2–5 built: database, API, frontend, app running

**Commits:** `a7c9f38` (database), `993f446` (API), plus frontend + docs commit.

- Database: SQLAlchemy models (10 tables), pragma engine, Alembic `0001_initial` with seeds.
- API: auth/setup, settings+policy, attendance+punches, intelligence, expenses/budgets/analytics,
  calendar, imports, inspector, maintenance. Uniform error envelope, CSRF, rate limiting.
- Frontend: React 19 + TS + Vite + Tailwind v4 + recharts; 10 pages + auth; built to `frontend/dist`,
  served by FastAPI at http://127.0.0.1:8000.
- Real DB prepared: migrated, seeded, 58 historical rows loaded via loader (0 users, 0 punches).
- Tests: `pytest` 56 passed; ruff/format/mypy clean; `npm.cmd run typecheck` and `run build` clean.
- Runtime smoke on temp DB OK (health, SPA, setup, real-seed preview/commit, summary, calendar, backup).
- Live server started on 127.0.0.1:8000; health ok, SPA served, setup_required=true.
- Evidence: `documents/test_reports/phase2-5-build.md`.
- Known limits: no browser E2E; OPEN-1..10 provisional until owner confirms in Settings; Excel
  import/export deferred; Phase 6/7 extras partial.

## 2026-12-17 — Flexible daily target (7h–12h, 15-min steps)

- UI: Dashboard "Daily target" and exit-time calculator target now use two dropdowns (hours 7–12, minutes 00/15/30/45); Settings daily target uses the same pair.
- Backend: `VALID_TARGETS` = 25200..43200 step 900; migration `0002_flexible_target` widens `ck_users_target`; applied to real DB, server restarted.
- Tests: 56 passed (added 9h15m/7h/12h accepted, 13h rejected in settings + intelligence); ruff/format/mypy clean; typecheck/build clean.

## 2026-12-17 — Owner working pattern recorded; README + context refreshed

- Owner context saved in `documents/owner_working_pattern.md`: company expects 9h/day in a 9:00–18:00 window, 5-day week; owner often averages 10h (sometimes 11 or 9h30) and balances unevenly (e.g. 8h days then 10–12h make-up days). Informational, not hardcoded as a rule.
- `README.md` rewritten to reflect the current built app (features, stack, layout, setup/run, loader CLI, config, data notes, docs).
- `documents/context.md` updated: current commit, DB at `0002_flexible_target`, owner account exists, flexible target changes, owner working-pattern doc.
- No code changed; live server still healthy at http://127.0.0.1:8000 (setup_required=false → owner account exists).

## 2026-12-17 — Company expectation stored in DB (migration 0003)

- `users` now stores `company_expected_daily_seconds` (default 32400 = 9h), `work_window_start` (default "09:00"), `work_window_end` (default "18:00"); migration `0003_company_expectation` applied to real DB (owner row: 32400, 09:00, 18:00).
- Settings PATCH/GET and `/auth/me` expose and validate these (expected target 7h–12h in 15-min steps; window HH:MM, end after start).
- UI: Settings → "Company expectation (informational)" with hours/minutes dropdowns + start/end time inputs; Dashboard shows "Company expectation: 9h/day · window 09:00–18:00" next to target info.
- Tests: 56 passed (added company expectation defaults/update/validation asserts); ruff/format/mypy clean; frontend typecheck/build clean; server restarted.

## 2026-12-17 - fix(calendar): Calendar page hung on load; week/day views broken

- Root cause: date loops in `CalendarPage.tsx` used `d = new Date(d)`, which never advances the date -> infinite loop blocked render (page never loaded). Month view loop was also dead code (its `dates` array was unused).
- Fixed week-view loop to advance with `d.setDate(d.getDate() + 1)`; removed dead month-view loop; removed 7 stray placeholder cells in week grid; day number now derived from the cell date; removed `{Empty}` rendered as a React child in day view (crashes).
- Verified: `npm.cmd run typecheck` clean; `npm.cmd run build` succeeded (803 kB bundle). Not browser-tested.

## 2026-12-17 - feat(calendar): Year/Month/Day redesign + per-day events (to-dos)

- Backend: `CalendarEvent` model (`calendar_events`: event_date, title, event_time HH:MM optional, notes optional) + migration `0004_calendar_events`; event CRUD at `/calendar/events` (GET by date or range, POST, PATCH, DELETE) with CSRF on mutations; `/calendar` month payload now embeds each day's events.
- Frontend: Calendar rebuilt around Year / Month / Today (3 buttons). Year = 12 mini months; Month = Monday-first 6-week grid with grayed adjacent-month days; Day = prev | date | next on one line, attendance strip, that day's expense list, and add/delete events (title, optional time, optional note).
- Also fixed earlier today: CalendarPage infinite date loop that froze the page on load.
- Tests: `pytest` 63 passed (new `test_calendar_events_crud`; alembic head assertion updated to 0004). ruff/format/mypy clean (one pre-existing S105 in `keka_raw.py`, untouched). `npm.cmd run typecheck` and `run build` clean. Server restarted on 127.0.0.1:8000.

## 2026-12-17 - feat(calendar): day-view polish - big date, 7-day strip, bundled font, view transitions

- Day view: large centered date (day number + month + year) with the weekday above; "Today" is now only a small chip, never a replacement for the date. Replaced the prev/next buttons with a 7-day strip (3 before + selected + 3 after), each day clickable, today dotted, selection pill-highlighted; day-nav arrows still step one day.
- Look & feel: Plus Jakarta Sans bundled locally via `@fontsource-variable/plus-jakarta-sans` (no CDN, local-first). Pill-shaped toolbar tabs, active-tab shadow, hover/active transitions, and a `view-enter` rise-in animation on every view change (disabled under `prefers-reduced-motion`).
- Icons stay on the installed Lucide SVG set rather than adding a Google icon font (extra dependency + network for a local-first app).
- Verified: `npm.cmd run typecheck` and `run build` clean; server restarted on 127.0.0.1:8000 (health ok). Not browser-tested.

## 2026-12-17 - fix(calendar): Today opens day view; day attendance in a bento grid

- Toolbar: Today now navigates to the day view for today (was staying on month). Active state is per-mode only - Month no longer keeps Today purple, and Today is only highlighted when the day view is actually showing today.
- Day view: attendance details moved from one tiny strip into a bento grid - Status card, Check-in, Check-out, a large Combined floor (total), Total span, Break/outside. Missing attendance shows "No attendance recorded" with dashes instead of hiding the section.
- Verified: `npm.cmd run typecheck` and `run build` clean; server restarted on 127.0.0.1:8000 (health ok). Not browser-tested.

## 2026-12-17 - docs: EGM bootstrap README maps

- Ran the EGM bootstrap orchestrator over the repo (documentation only, no source changes). Created 16 colocated README.md maps: backend, app, routers, services, etl, migrations, tests; frontend root, src, pages, components, lib; documents root, decisions, implementation, test_reports.
- Root README test counts refreshed 56 -> 63 to match the current suite. Root README otherwise untouched.

## 2026-12-17 - feat(ui): landing page at /welcome + Motion/Lenis foundation

- Added `motion` and `lenis` to the frontend. New `LandingPage` (nav, hero with ambient CSS orb + live month preview card, bento feature grid, local-first section, CTA, footer), lazy-loaded so landing-only deps stay out of the app shell chunk (landing 48 KB gzip; shell unchanged at 229 KB).
- Routing: BrowserRouter now wraps both states. Logged out: `/welcome` = landing, `/login` = auth, anything else redirects to `/welcome`. Logged in: the app routes as before.
- Motion discipline (from egm-design/egm-zoom-out audits): Lenis only on the landing and destroyed on unmount, disabled under prefers-reduced-motion; Motion entrances gated the same way; no 3D yet (CSS ambient visual instead of three/drei).
- Verified: `npm.cmd run typecheck` and `run build` clean; server restarted on 127.0.0.1:8000 (health ok, /welcome served 200).

## 2026-12-17 - feat(ui): app shell - grouped nav, command palette, page transitions

- Sidebar nav grouped into Overview / Tracking / Data / System with section labels, hover icon motion and an active dot; sidebar footer states the local-only nature.
- Ctrl+K command palette (also a header trigger): fuzzy-ish filter over all pages, Enter jumps to the first match, Esc/backdrop closes.
- Route transitions: Outlet wrapped in a keyed `view-enter` container so every page change fades/rises (reduced-motion safe).
- Header: current page label, pill controls, palette shortcut hint. Rounder controls throughout.
- Verified: `npm.cmd run typecheck` and `run build` clean (shell 230 KB gzip); server restarted, health ok.

## 2026-12-17 - feat(dashboard): live Today hero card

- Dashboard now opens with a Today card: full date, attendance status badge (or "No attendance recorded"), large combined floor, check-in, check-out, today's spend and event count - fetched from `/calendar` for the current month.
- All existing month intelligence (KPIs, chart, leave planner, excluded days, exit calculator) kept unchanged.
- Verified: `npm.cmd run typecheck` and `run build` clean; server restarted, health ok.

## 2026-12-17 - feat(landing): lazy-loaded 3D hero (three + R3F + drei)

- Installed `three`, `@react-three/fiber`, `@react-three/drei` (+ `@types/three`). New `components/Hero3D.tsx`: floating torus knot + wireframe icosahedra with simple lights (no CDN Environment presets), transparent canvas over the hero.
- Loaded with `React.lazy` + `Suspense` + a quiet error boundary, only when prefers-reduced-motion is off. Hero3D chunk is 251 KB gzip and never enters the shell; landing chunk stays 48 KB and the app shell 231 KB.
- Verified: `npm.cmd run typecheck` and `run build` clean; server restarted, health ok. Not browser-tested (WebGL not exercised here).

## 2026-12-17 - feat(landing): cursor-reactive 3D + local image band

- Hero3D objects now tilt toward the cursor (window-level pointermove tracking in a CursorRig, lerped in useFrame; canvas stays pointer-events-none so hero buttons remain clickable).
- Downloaded 3 photos (Picsum/Unsplash) once and saved them under `frontend/src/assets/landing/` with a `CREDITS.md`; displayed as a decorative lazy-loaded image band on the landing (empty alt, width/height set, no hotlinking).
- Added `vite-env.d.ts` so image imports typecheck.
- Verified: `npm.cmd run typecheck` and `run build` clean; server restarted, health ok. Not browser-tested (WebGL and cursor feel unverified here).

## 2026-12-17 - feat(landing): editorial pass inspired by leoparpeix.com

- Browsed https://www.leoparpeix.com (Home/About/Work/Playground) with the in-app browser to study its UI/UX: typography-led hero, numbered project index, scroll-driven storytelling, Lenis smooth scroll, custom cursor, heavy video use, OG metadata; no prefers-reduced-motion handling and user-scalable=no (both deliberately NOT copied).
- Landing updated: hero headline enlarged; features converted from a card grid to a numbered editorial index (01..06) with hover states; new oversized statement section ("Built for one person. Yours only."); Motion `whileInView` scroll reveals (once, reduced-motion safe) on features, statement, privacy band and CTA.
- Verified: `npm.cmd run typecheck` and `run build` clean (landing chunk 49 KB gzip); server restarted, health ok. Not browser-tested.

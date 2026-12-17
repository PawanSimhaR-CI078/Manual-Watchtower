# requirements.md — Functional and non-functional requirements

Identifiers are stable: `FR-<area>-nn`, `NFR-<area>-nn`. Status: `PROPOSED` (initial draft, to be
confirmed in Phase 1) or `OPEN` (depends on a business-rule decision).
Priority: M = must (initial release), S = should, C = could, O = optional post-release.

## Functional requirements

### Authentication & account (AUTH)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-AUTH-01 | On an empty database the app offers first-time owner account setup (username, display name, password ≥ 10 chars with strength check); no default credentials exist | M | PROPOSED |
| FR-AUTH-02 | Passwords stored only as Argon2 hashes (pwdlib) | M | PROPOSED |
| FR-AUTH-03 | Login issues a signed JWT in an HTTP-only, SameSite=Lax cookie with expiry; logout clears it | M | PROPOSED |
| FR-AUTH-04 | State-changing requests require a CSRF token bound to the session | M | PROPOSED |
| FR-AUTH-05 | Login attempts are rate-limited per username+IP (in-memory) | M | PROPOSED |
| FR-AUTH-06 | No public registration endpoint after the first account exists | M | PROPOSED |
| FR-AUTH-07 | Access to `/api/v1/**` except auth/setup/health requires a valid session | M | PROPOSED |

### Attendance (ATT)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-ATT-01 | Display and store per day: `floor_2_seconds`, `floor_1_seconds`, `combined_floor_seconds`, `break_outside_seconds`, `total_span_seconds`, `first_check_in`, `last_check_out`, status, remarks | M | PROPOSED |
| FR-ATT-02 | Status catalogue (code, display label, working-day class, average-policy metadata, badge colours) lives in `attendance_statuses`, editable metadata | M | PROPOSED |
| FR-ATT-03 | Initial statuses: `ATTENDANCE`, `WEEKLY_OFF`, `PAID_LEAVE`, `HOLIDAY`, `HOLIDAY_WEEKLY_OFF`, `MISSING_PUNCH`, `NOT_LOGGED` | M | PROPOSED |
| FR-ATT-04 | A day flagged with `combined_floor_seconds != floor_2 + floor_1` is surfaced as a discrepancy; values are never auto-corrected | M | PROPOSED |
| FR-ATT-05 | Missing values (`—`) are stored as NULL and displayed as `—`, distinct from `0s` | M | PROPOSED |
| FR-ATT-06 | Manual create/edit of attendance rows with validation; every write records audit fields | M | PROPOSED |
| FR-ATT-07 | Attendance list with date range, status, floor-presence filters, sorting, pagination | M | PROPOSED |
| FR-ATT-08 | Punch records attached to an attendance log; incomplete punches allowed; historical rows have no punches | S | PROPOSED |
| FR-ATT-09 | Calendar month view showing status badge, combined floor, span and daily expense total per day | M | PROPOSED |
| FR-ATT-10 | Day drawer with attendance details, floor breakdown, break, punches (if any), remarks, expenses | M | PROPOSED |

### Analytics & leave intelligence (INT)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-INT-01 | Daily, weekly (ISO week), monthly and yearly aggregates computed by the backend for both Combined Floor Time and Total Span | M | PROPOSED |
| FR-INT-02 | Target daily duration configurable among 9h, 9h30, 10h (seconds: 32400, 34200, 36000) | M | PROPOSED |
| FR-INT-03 | Surplus/deficit = achieved − target (per period policy, OPEN-5) | M | OPEN |
| FR-INT-04 | Averages are computed over the policy-defined denominator (OPEN-3..7); denominator size and which statuses count are returned with every average | M | OPEN |
| FR-INT-05 | Leave planner: simulate k paid leaves in a period, return projected average, remaining working days, required daily duration for remaining days, max leave possible under the active policy | M | OPEN |
| FR-INT-06 | Exit-time calculator: first check-in + target + break (+ basis) → required exit time `HH:MM:SS`, handles day rollover, rejects invalid/missing input | M | PROPOSED |
| FR-INT-07 | Distributions: status, break trend, missing-punch count; floor comparison | S | PROPOSED |

### Expenses & budgets (EXP)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-EXP-01 | Expense CRUD with date, category, payment method, title, amount (integer minor units), currency (default INR), notes | M | PROPOSED |
| FR-EXP-02 | Editable categories with `category_type` ∈ {`NEED`,`WANT`,`SAVINGS_INVESTMENT`}, default monthly budget, colour | M | PROPOSED |
| FR-EXP-03 | Payment methods: UPI, Credit Card, Debit Card, Cash, Net Banking, Other (editable) | M | PROPOSED |
| FR-EXP-04 | Search/filter (date range, category, type, method, text), sort, paginate | M | PROPOSED |
| FR-EXP-05 | Delete requires explicit confirmation | M | PROPOSED |
| FR-EXP-06 | Monthly budget per category (unique category+year+month); returns budget, spent, remaining, overspend | M | PROPOSED |
| FR-EXP-07 | Projected month-end spending for current budget period | S | PROPOSED |
| FR-EXP-08 | `SAVINGS_INVESTMENT` excluded from ordinary consumption totals; reported separately | M | PROPOSED |
| FR-EXP-09 | Analytics: daily/weekly/monthly/yearly spend, category, type, payment method, budget vs actual, month comparison, office-day vs non-office-day | M | OPEN (office-day definition = FR-ATT status working-day class) |

### Data ingestion (DATA)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-DATA-01 | One-time local loader ingests the Oct 20 – Dec 16, 2026 attendance dataset from a gitignored local source; never committed | M | PROPOSED |
| FR-DATA-02 | Loader preserves supplied duration strings' exact second values and status codes; `—` → NULL; source file SHA-256 + row counts recorded in `import_batches` | M | PROPOSED |
| FR-DATA-03 | Loader runs in a single transaction (all-or-nothing), is idempotent by date, and reports validation errors without partial writes | M | PROPOSED |
| FR-DATA-04 | Loader never creates punch timestamps | M | PROPOSED |
| FR-DATA-05 | Excel import/export (multi-sheet, preview, conflict policy) | O | DEFERRED — optional post-release |

### Database inspector (DBI)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-DBI-01 | Read-only inspection of tables, columns, types, PKs, FKs, unique constraints, indexes, triggers, row counts, filtered rows | M | PROPOSED |
| FR-DBI-02 | Table/column/operator allow-lists; no arbitrary SQL from the client; no secrets (`password_hash`, tokens) ever returned | M | PROPOSED |
| FR-DBI-03 | Metadata reads use `sqlite_master`/`PRAGMA` against a read-only connection | M | PROPOSED |

### Backup & restore, settings (MNT)

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-MNT-01 | Manual backup via SQLite Online Backup API into `backend/data/backups/` with timestamped filename; list history with size/date | M | PROPOSED |
| FR-MNT-02 | Integrity check (`PRAGMA integrity_check`) before reporting a backup valid | M | PROPOSED |
| FR-MNT-03 | Restore only from a verified backup after explicit confirmation; automatic pre-restore safety backup; integrity check after restore | M | PROPOSED |
| FR-MNT-04 | Settings: target duration, calculation basis, leave policy flags, default currency, theme, account password change | M | PROPOSED |
| FR-MNT-05 | Dashboard overview: today's status, month average vs target, surplus/deficit, month spend, budget status, data warnings | M | PROPOSED |

## Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | Fully local: binds `127.0.0.1:8000`; no outbound network required at runtime; no CDN assets |
| NFR-02 | Single user, single process; SQLite with WAL, `foreign_keys=ON`, `synchronous=FULL`, `busy_timeout=5000`; writes via `BEGIN IMMEDIATE` |
| NFR-03 | All durations in integer seconds; all money in integer minor units |
| NFR-04 | Auth: Argon2id, JWT cookie (HttpOnly, SameSite=Lax, Secure optional local), CSRF, rate limiting, session expiry, secure error messages |
| NFR-05 | Backend is authoritative for all calculations; frontend never recomputes averages/surplus |
| NFR-06 | p95 dashboard API < 500 ms and calendar month < 300 ms on the owner's dataset; list endpoints paginated |
| NFR-07 | Frontend: React 19 + TS strict; accessible (keyboard nav, focus visible, contrast ≥ WCAG AA), light/dark themes, desktop-first, usable ≤ 768 px |
| NFR-08 | Test coverage: every calculation rule and API contract has an automated test; E2E covers the core flow (setup → load → calendar → leaves → expenses → inspector → backup/restore) |
| NFR-09 | No secrets or personal data in Git; `.env`, DB, backups, data files ignored |
| NFR-10 | Windows PowerShell 5.1 compatible scripts (`scripts/setup.ps1`, `start.ps1`, `backup.ps1`, `restore.ps1`); npm via `npm.cmd` |
| NFR-11 | Python ≥ 3.11 target (verified on 3.14.10); Node 22 LTS |
| NFR-12 | Audit columns on every table; timestamps UTC; one mechanism updates `updated_at` |

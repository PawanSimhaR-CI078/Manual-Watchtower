# schema.md — Database design (Phase 2 baseline)

Status: **draft** — to be frozen and implemented in Phase 2 with Alembic. Target: SQLite 3,
SQLAlchemy 2.0. File: `backend/data/manual_watchtower.db` (gitignored).

## Conventions

- Table names plural snake_case. PKs `INTEGER PRIMARY KEY AUTOINCREMENT` named `<entity>_id`.
- **Every table** carries the audit block:
  `created_by INTEGER NULL REFERENCES users(user_id)`, `created_at TEXT NOT NULL` (UTC ISO-8601
  `YYYY-MM-DDTHH:MM:SS.ffffffZ`), `updated_by INTEGER NULL REFERENCES users(user_id)`,
  `updated_at TEXT NOT NULL`, `reserved_col_1 TEXT NULL`, `reserved_col_2 TEXT NULL`.
- Timestamps are UTC, set in **one** place: the ORM `TimestampMixin` (`default`/`onupdate` in
  Python UTC) — no SQLite triggers duplicating that logic. (Alembic migrations keep raw `server_default` only where needed for non-ORM writes.)
- `updated_at` changes on every UPDATE through the ORM mixin; services set `updated_by` to the
  session user. Built-in/seed rows have `created_by = NULL` (system), so no assumption about user
  id 1. The first real user is created by first-run setup with `created_by = own id` after insert
  within the same transaction (documented controlled exception).
- Booleans stored as INTEGER 0/1 with `CHECK (col IN (0,1))`.
- Durations `INTEGER CHECK (col IS NULL OR col >= 0)` (NULL = `—`).
- Money `INTEGER` (minor units). No REAL columns anywhere.
- `updated_at` is required; dates as `TEXT 'YYYY-MM-DD'` (sortable, SQLite-friendly).

## ERD (logical)

```
users ──(audit FKs)──> all tables
work_years 1──* attendance_logs *──1 attendance_statuses
attendance_logs 1──* attendance_punches
expense_categories 1──* expenses *──1 payment_methods
expense_categories 1──* category_budgets
import_batches (standalone)
```

## Tables

### users
`user_id` PK · `username TEXT NOT NULL UNIQUE CHECK(length(username) BETWEEN 3 AND 32)` ·
`password_hash TEXT NOT NULL` · `display_name TEXT NOT NULL` · `target_daily_seconds INTEGER NOT NULL
DEFAULT 34200 CHECK(target_daily_seconds IN (32400,34200,36000))` · `calculation_basis TEXT NOT NULL
DEFAULT 'COMBINED_FLOOR' CHECK(... IN ('COMBINED_FLOOR','TOTAL_SPAN'))` · `default_currency TEXT NOT
NULL DEFAULT 'INR' CHECK(length=3)` · `theme TEXT NOT NULL DEFAULT 'system' CHECK(IN('light','dark','system'))` ·
`leave_policy_json TEXT NULL` (stores OPEN-1..10 answers; NULL = provisional defaults) ·
`account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(IN('ACTIVE','DISABLED'))` · audit block.

### work_years
`year_id` PK · `calendar_year INTEGER NOT NULL UNIQUE CHECK(BETWEEN 2000 AND 2100)` ·
`sheet_name TEXT NULL` · `notes TEXT NULL` · audit block.

### attendance_statuses
`status_id` PK · `status_code TEXT NOT NULL UNIQUE` · `display_label TEXT NOT NULL` ·
`counts_as_working_day INTEGER NOT NULL CHECK(IN(0,1))` · `average_policy TEXT NOT NULL`
(e.g. `INCLUDE`, `EXCLUDE`, `CREDIT_TARGET`, `COUNT_AS_ZERO` — final set follows OPEN answers) ·
`sort_order INTEGER NOT NULL DEFAULT 0` · `badge_bg_hex TEXT NOT NULL CHECK(GLOB '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]')` ·
`badge_text_hex TEXT NOT NULL` (same CHECK) · audit block.
Seed rows: ATTENDANCE, WEEKLY_OFF, PAID_LEAVE, HOLIDAY, HOLIDAY_WEEKLY_OFF, MISSING_PUNCH,
NOT_LOGGED.

### attendance_logs
`attendance_id` PK · `year_id INTEGER NOT NULL REFERENCES work_years(year_id) ON DELETE RESTRICT` ·
`log_date TEXT NOT NULL UNIQUE CHECK(log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')` ·
`day_of_week TEXT NULL` · `status_id INTEGER NOT NULL REFERENCES attendance_statuses(status_id) ON DELETE RESTRICT` ·
`floor_2_seconds INTEGER NULL CHECK(>=0 OR NULL)` · `floor_1_seconds` same · `combined_floor_seconds` same ·
`break_outside_seconds` same · `total_span_seconds` same ·
`first_check_in TEXT NULL CHECK(HH:MM:SS)` · `last_check_out TEXT NULL` · `remarks TEXT NULL` ·
`source_kind TEXT NOT NULL DEFAULT 'MANUAL' CHECK(IN('HISTORICAL','MANUAL','IMPORT'))` ·
`source_batch_id INTEGER NULL REFERENCES import_batches(import_id)` ·
`data_quality_flags TEXT NULL` (JSON array of codes, e.g. `["COMBINED_FLOOR_MISMATCH"]`; written by
loader/service, never auto-corrects values) · audit block.
Indexes: `ix_attendance_logs_status_id`, `ix_attendance_logs_year_id`, `ix_attendance_logs_log_date` (covered by UNIQUE).
**Decision:** `combined_floor_seconds` is a plain stored column (supplied value), **not** a generated
column, because the supplied figure can legitimately differ from the sum and must be preserved; the
sum comparison is computed in the service layer.

### attendance_punches
`punch_id` PK · `attendance_id INTEGER NOT NULL REFERENCES attendance_logs(attendance_id) ON DELETE CASCADE` ·
`zone_name TEXT NULL` · `segment_type TEXT NOT NULL CHECK(IN('FLOOR_2','FLOOR_1','BREAK_OUTSIDE','OTHER'))` ·
`punch_in_time TEXT NULL` (HH:MM:SS) · `punch_out_time TEXT NULL` · `is_missing_punch INTEGER NOT NULL
DEFAULT 0 CHECK(IN(0,1))` · `CHECK(punch_in_time IS NOT NULL OR punch_out_time IS NOT NULL OR is_missing_punch = 1)` · audit block.
Index: `ix_attendance_punches_attendance_id`.

### expense_categories
`category_id` PK · `category_name TEXT NOT NULL UNIQUE` · `category_type TEXT NOT NULL
CHECK(IN('NEED','WANT','SAVINGS_INVESTMENT'))` · `default_monthly_budget_minor INTEGER NULL CHECK(>=0 OR NULL)` ·
`color_hex TEXT NOT NULL` (hex CHECK) · `is_active INTEGER NOT NULL DEFAULT 1 CHECK(IN(0,1))` · audit block.
Seeds: Food and Dining, Commute and Fuel, Rent and Utilities (NEED), Shopping, Health, Entertainment,
Other (WANT), Investments (SAVINGS_INVESTMENT).

### payment_methods
`payment_method_id` PK · `method_name TEXT NOT NULL UNIQUE` · `is_active INTEGER NOT NULL DEFAULT 1` · audit block.
Seeds: UPI, Credit Card, Debit Card, Cash, Net Banking, Other.

### expenses
`expense_id` PK · `expense_date TEXT NOT NULL` (YYYY-MM-DD CHECK) · `category_id INTEGER NOT NULL
REFERENCES expense_categories(category_id) ON DELETE RESTRICT` · `payment_method_id INTEGER NOT NULL
REFERENCES payment_methods(payment_method_id) ON DELETE RESTRICT` · `title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120)` ·
`amount_minor INTEGER NOT NULL CHECK(amount_minor > 0)` · `currency_code TEXT NOT NULL DEFAULT 'INR' CHECK(length=3)` ·
`notes TEXT NULL` · audit block.
Indexes: `ix_expenses_expense_date`, `ix_expenses_category_id`, `ix_expenses_payment_method_id`.
No `is_working_day` column (derived via attendance join).

### category_budgets
`budget_id` PK · `category_id INTEGER NOT NULL REFERENCES expense_categories(category_id) ON DELETE CASCADE` ·
`budget_year INTEGER NOT NULL CHECK(BETWEEN 2000 AND 2100)` · `budget_month INTEGER NOT NULL CHECK(BETWEEN 1 AND 12)` ·
`budget_amount_minor INTEGER NOT NULL CHECK(>=0)` · `currency_code TEXT NOT NULL DEFAULT 'INR'` · audit block.
`UNIQUE(category_id, budget_year, budget_month)` · index `ix_category_budgets_period(budget_year, budget_month)`.

### import_batches
`import_id` PK · `source_filename TEXT NOT NULL` · `file_hash TEXT NOT NULL` (64 hex) ·
`source_kind TEXT NOT NULL DEFAULT 'HISTORICAL_LOADER' CHECK(IN('HISTORICAL_LOADER','EXCEL','MANUAL'))` ·
`import_started_at TEXT NOT NULL` · `import_completed_at TEXT NULL` ·
`import_status TEXT NOT NULL CHECK(IN('STARTED','COMPLETED','FAILED','ROLLED_BACK'))` ·
`total_rows INTEGER NOT NULL DEFAULT 0` · `inserted_rows INTEGER NOT NULL DEFAULT 0` ·
`updated_rows INTEGER NOT NULL DEFAULT 0` · `skipped_rows INTEGER NOT NULL DEFAULT 0` ·
`error_summary TEXT NULL` · audit block. Index: `ix_import_batches_file_hash`.

## Integrity & migration rules

- FKs enforced per connection (`PRAGMA foreign_keys=ON`); `ON DELETE RESTRICT` protects lookups
  referenced by history; deleting a category with expenses must be blocked (deactivate instead).
- CHECK constraints for enums, non-negative durations/money, date/time format, hex colours.
- Schema changes only via Alembic revisions in `backend/migrations/versions`; every migration has
  `upgrade()` and `downgrade()`; tests run `alembic upgrade head` on a fresh temp DB.
- Backup/restore copies the DB via SQLite Online Backup API — never a raw file copy of a live WAL DB.

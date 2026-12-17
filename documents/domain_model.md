# domain_model.md — Entities, relationships, workflows

Draft for Phase 1 review. Terms here are the project's shared vocabulary.

## Core entities

### User (owner)
Single owner account. Fields: `user_id`, `username` (unique), `password_hash`, `display_name`,
`target_daily_seconds` (default 34200 = 9h30), `calculation_basis` (`COMBINED_FLOOR` | `TOTAL_SPAN`),
`default_currency` (default `INR`), policy flags, `account_status`. Audit columns as every table.

### WorkYear
A calendar year of attendance. `year_id`, `calendar_year` (unique), `sheet_name` (legacy Excel
worksheet name; retained as metadata even though Excel is optional), `notes`.

### AttendanceStatus (lookup, seeded)
`status_code`, `display_label`, `counts_as_working_day`, `average_policy` (how the status enters
daily averages — values pending OPEN-3..7), `badge_bg_hex`, `badge_text_hex`. Seeded codes:
`ATTENDANCE`, `WEEKLY_OFF`, `PAID_LEAVE`, `HOLIDAY`, `HOLIDAY_WEEKLY_OFF`, `MISSING_PUNCH`,
`NOT_LOGGED`. The UI reads labels and colours from this table only.

### AttendanceLog
One row per calendar date (unique `log_date`). Belongs to a `WorkYear` and an `AttendanceStatus`.
Aggregate measures in integer seconds, each nullable (source `—` → NULL):
- `floor_2_seconds` — time on 2nd floor
- `floor_1_seconds` — time on 1st floor
- `combined_floor_seconds` — supplied combined floor time; **expected** = floor_2 + floor_1 but a
  mismatch is a data-quality flag, not a correction trigger
- `break_outside_seconds` — break / outside time
- `total_span_seconds` — supplied elapsed span (first check-in → last check-out); **not assumed**
  to equal floor + break
- `first_check_in`, `last_check_out` — nullable wall-clock times; NULL for all historical rows
- `day_of_week`, `remarks`

Normalised form derived on the fly (never stored twice): `combined_floor_seconds` is the supplied
value; the check `floor_2 + floor_1` is computed in the service layer. (See `schema.md` §decision.)

### AttendancePunch (optional, future-facing)
`attendance_id`, `zone_name` / `segment_type`, `punch_in_time`, `punch_out_time`,
`is_missing_punch`. Historical data creates **no** punches.

### ExpenseCategory
`category_name`, `category_type` ∈ {`NEED`, `WANT`, `SAVINGS_INVESTMENT`}, `default_monthly_budget_minor`,
`color_hex`. Seeded: Food and Dining, Commute and Fuel, Rent and Utilities, Shopping, Health,
Entertainment, Investments, Other. Editable by owner.

### PaymentMethod
`method_name`. Seeded: UPI, Credit Card, Debit Card, Cash, Net Banking, Other. Editable.

### Expense
`expense_date`, `category_id`, `payment_method_id`, `title`, `amount_minor` (integer paise > 0),
`currency_code` (default `INR`), `notes`. Office-day classification is **derived** by joining the
date to `attendance_logs.status` → `attendance_statuses.counts_as_working_day`; not stored.

### CategoryBudget
`category_id`, `budget_year`, `budget_month` (1–12), `budget_amount_minor` (≥ 0), `currency_code`.
Unique (`category_id`, `budget_year`, `budget_month`).

### ImportBatch
History of a data ingestion run (one-time historical loader today, optional Excel later):
`source_filename`, `file_hash` (SHA-256 hex), `import_started_at`, `import_completed_at`,
`import_status`, `total_rows`, `inserted_rows`, `updated_rows`, `skipped_rows`, `error_summary`.

## Relationships

```
users 1──* (audit columns on all tables)
work_years 1──* attendance_logs *──1 attendance_statuses
attendance_logs 1──* attendance_punches
expense_categories 1──* expenses *──1 payment_methods
expense_categories 1──* category_budgets
attendance_logs (by log_date) 1──* expenses (by expense_date)   [loose date join, no FK]
import_batches (independent; records ingestion runs)
```

## Domain definitions

| Term | Meaning |
|---|---|
| Combined Floor Time | Time physically on office floors = 2nd floor + 1st floor (as supplied; validated, not recomputed) |
| Total Span | Elapsed time from first check-in to last check-out, as supplied. Does not necessarily equal floor + break |
| Target | Desired daily working duration: 9h00m / 9h30m / 10h00m |
| Calculation basis | Which measure ("Combined Floor Time" or "Total Span") is compared against the target and averaged |
| Working day | A date whose attendance status has `counts_as_working_day = true` (exact set is OPEN-1/2) |
| Discrepancy | A row where `combined_floor_seconds != floor_2 + floor_1` (both sides non-null), or where a status/measure combination is contradictory |
| Missing value | `—` in source → SQL NULL. Never converted to 0 |
| Historical dataset | Attendance records covering 2026-10-20 … 2026-12-16 (58 rows, seed file `backend/data/attendance_seed_2026.json`, gitignored), aggregate durations + status, no punch times |

## Historical dataset profile (validated 2026-12-17)

| Measure | Observed |
|---|---|
| Records | 58 (contiguous dates, weekdays verified) |
| Statuses | Attendance 37 · Weekly off 15 · Paid leave 3 · Holiday + weekly off 1 · Attendance – missing punch 1 · Not logged 1 |
| Period | 2026-10-20 → 2026-12-16 |
| NULL durations | floor_2 20 · floor_1 38 · combined 20 · break 20 · span 20 (no zeros) |
| Consistency | 0 combined mismatches, 0 span gaps in supplied data |
| Punch timestamps | none (`first_check_in` / `last_check_out` NULL for all historical rows) |
| Source integrity | SHA-256 `c1dad1de626f8943a5dbbb90a462c32ea465ba2025d39060d0bb434ea599fd0e` |

## Key workflows

1. **Bootstrap → first login:** empty DB → owner creates account → session cookie.
2. **Load history (one-time, local):** source file → validate → atomic insert into
   `attendance_logs`, record `import_batches` row. No overwrite of existing manual edits without
   explicit choice.
3. **Daily logging:** owner opens calendar → selects day → edits attendance / adds expense.
4. **Leave planning:** pick period + target + basis + k simulated paid leaves → backend returns
   projection, required daily average, surplus/deficit, max possible leave.
5. **Month review:** dashboard + intelligence pages read aggregates from the backend.
6. **Maintenance:** backup → verify → (if needed) restore with safety copy.

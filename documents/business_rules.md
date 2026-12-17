# business_rules.md — Calculation rules and open policy questions

Rules marked **DECIDED BY OWNER** are fixed. Rules marked **OPEN-n** are not yet decided; the
implementation must not silently assume an answer. Where a default is shown it is *provisional*,
centralised in one settings object and clearly surfaced in the UI until the owner confirms it.

## 1. Time and units (DECIDED BY OWNER)

- BR-T-01 All durations are stored and calculated as **integer seconds**.
- BR-T-02 Display format is `Xh Ym Zs` (omit zero leading units, e.g. `8m 29s`, `43s`). Parsing
  accepts `5h 14m 18s`, `8m 29s`, `43s`, `HH:MM:SS` and integer seconds. Parsing never rounds.
- BR-T-03 The em dash `—` / `-` / empty cell means **missing (NULL)**, never `0`.
- BR-T-04 Targets: 9h = 32400 s, 9h30 = 34200 s, 10h = 36000 s.

## 2. Attendance measures (DECIDED BY OWNER)

- BR-A-01 `combined_floor_seconds` is the **supplied** value. Expected value is
  `floor_2_seconds + floor_1_seconds`. If both are present and differ:
  - raise a `COMBINED_FLOOR_MISMATCH` data-quality flag on the row and in import/audit reports;
  - never overwrite or auto-correct the supplied totals;
  - analytics use the supplied `combined_floor_seconds` (if it is NULL while floor values exist,
    the row is flagged `COMBINED_MISSING` and combined is treated as NULL — not derived silently).
- BR-A-02 `total_span_seconds` is the supplied elapsed span. It is **not** asserted to equal
  `floor_1 + floor_2 + break`. A mismatch beyond tolerance is reported as informational
  (`SPAN_GAP`), never corrected.
- BR-A-03 No punch timestamps are invented for historical records. `first_check_in` /
  `last_check_out` stay NULL unless actually supplied.
- BR-A-04 Status codes are the seven seeded codes. Status label/colour come only from
  `attendance_statuses`.
- BR-A-05 Working-day classification for expenses (office-day vs non-office-day) = attendance row
  exists for that date AND its status `counts_as_working_day = true`. Dates without an attendance
  row are "unknown/no record", reported separately from non-office days.
- BR-A-06 A date with no attendance row is distinct from a row with status `NOT_LOGGED`.

### Dataset validation findings (2026-12-17, 58 records Oct 20 – Dec 16 2026)

- Status distribution: 37 Attendance, 1 Attendance – missing punch, 3 Paid leave, 15 Weekly off,
  1 Holiday + weekly off, 1 Not logged. No `HOLIDAY`-only row in this range.
- No `COMBINED_FLOOR_MISMATCH` and no `SPAN_GAP` in the dataset: `combined = floor_2 + floor_1`
  and `span = combined + break` hold on every worked row. The checks remain active for future
  manual entries.
- NULL counts: floor_2 20, floor_1 38, combined 20, break 20, span 20; zero values: none.
- Open policies are listed in `decisions/0003-open-leave-and-average-policies.md` and remain
  **unresolved**; policy-dependent results carry a provisional marker.

## 3. Leave, weekly-off and holiday policy — OPEN

These directly change averages, surplus/deficit, projections and max-leave. **Do not implement a
guess as final.** Until answered, provisional defaults are isolated in one settings object and
labelled "provisional" in API responses (`policy_status: "provisional"`).

| ID | Question | Why it matters | Provisional default (NOT final) |
|---|---|---|---|
| OPEN-1 | Does a `PAID_LEAVE` day receive full target-hour credit for that day? | Changes achieved total vs target | no credit; excluded (see OPEN-3) |
| OPEN-2 | Does the credited day still count in the average denominator? | With credit: adds target & +1 denominator; without: excluded | excluded with OPEN-1 |
| OPEN-3 | Are `WEEKLY_OFF` days excluded from the average denominator? | Sunday/off days otherwise drag the average down | excluded |
| OPEN-4 | Are `HOLIDAY` / `HOLIDAY_WEEKLY_OFF` days excluded from the denominator (or credited like a holiday-pay day)? | Same as OPEN-3 | excluded |
| OPEN-5 | What is "surplus/deficit"? (a) Σ(daily achieved − target) over counted days; or (b) (avg − target) × counted days | Dashboard number & leave planner | (a) over counted days |
| OPEN-6 | Are `MISSING_PUNCH` / `NOT_LOGGED` days counted in the denominator with 0 achieved, or excluded? | Incomplete days can look like a deficit | excluded, reported separately |
| OPEN-7 | Does a missing measure (`—`) on a counted `ATTENDANCE` day count as 0 s or drop the day? | Affects average of partial days | drop day from that metric's denominator and flag |
| OPEN-8 | What does "maximum leave possible" mean — max paid leaves keeping projected avg ≥ target, or keeping total surplus ≥ 0? | Leave planner output | max k such that projected avg ≥ target |
| OPEN-9 | Should the average be over *elapsed counted days* or over *all working days remaining in month* for projections? | Projection values | averaged over counted days; remaining working days derived from calendar + weekly-off pattern (which weekday is weekly off is also unconfirmed — see OPEN-10) |
| OPEN-10 | Which weekday(s) are weekly off, and are holidays a fixed list (which?) | Remaining working days in projections | derive from observed `WEEKLY_OFF` rows only; no hardcoded holiday calendar |

### Formulas that are exact once policies are chosen

Let `D` = multiset of counted days in the period for the chosen basis `M` ∈ {combined floor,
total span}, `a(d)` = achieved seconds for day `d`, `T` = target seconds.

- Average: `avg = Σ a(d) / |D|` (integer floor division + remainder, or exact rational for
  display: report `avg_seconds` rounded half-up to nearest second and expose `total_seconds`,
  `counted_days`).
- Daily surplus: `a(d) − T`; period surplus (OPEN-5a): `Σ (a(d) − T) = Σ a(d) − |D|·T`.
- Remaining working days: `R` = dates in the rest of the period whose status is working-day or
  not yet logged, excluding weekly offs/holidays, minus simulated leaves.
- Required daily duration to hit target average over the period:
  `required = ceil((T·|D_total| − Σ a(d)) / R)` where `|D_total|` is the denominator after policy
  (for OPEN-2 default excluded policies, still `|D| + R`).
- Projection: `projected_avg = (Σ a(d) + R·required) / (|D| + R)`; with no change,
  `(Σ a(d) + R·avg_recent) / (|D| + R)` where `avg_recent` is current average (document the choice).
- Simulated paid leave `k`: apply policy (credit/exclude) to `k` remaining working days and
  recompute.
- Max leave: largest `k ≥ 0` with `projected_avg(k) ≥ T`.
- Exit time: `exit = check_in + target + break` when basis is Total Span (span includes break by
  definition), or `check_in + target + break` when basis is Combined Floor (must spend target on floors
  plus break out). Result rendered as `HH:MM:SS`, wraps modulo 24h with a `+1 day` flag when it
  crosses midnight. Invalid input (missing/invalid time, negative duration) → validation error;
  zero target allowed but must be explicit.

## 4. Expenses and budgets (DECIDED BY OWNER unless marked)

- BR-E-01 Money is integer minor units (paise for INR). `amount_minor > 0`; budgets `≥ 0`.
- BR-E-02 Default currency `INR`; `currency_code` stored per expense/budget (3-letter ISO).
- BR-E-03 `SAVINGS_INVESTMENT` expenses are excluded from consumption totals
  (spend, budget "spent", need/want split) and reported as a separate savings figure. (Owner may
  still set a budget on an investment category; budget vs actual for it is tracked separately.)
- BR-E-04 Budget "spent" for a category-month = Σ `amount_minor` of expenses in that month for
  that category (excluding `SAVINGS_INVESTMENT` categories from the consumption aggregate).
  Remaining = budget − spent (can be negative = overspend).
- BR-E-05 Projected month-end spend = `spent_so_far × days_in_month / elapsed_days` (integer
  rounding half-up; elapsed_days = today's day-of-month). *Provisional* until owner confirms.
- BR-E-06 Need vs Want split uses `category_type` of the expense's category. Editing a category's
  type reclassifies history (derived, not stored per expense).
- BR-E-07 Aggregations: daily = by `expense_date`; weekly = ISO week (Mon–Sun); monthly =
  calendar month; yearly = calendar year.
- BR-E-08 Deletion is hard delete after confirmation (no soft-delete table in initial scope).

## 5. Data ingestion (DECIDED BY OWNER)

- BR-D-01 Loader validates everything first, then writes all rows in one transaction; any failure
  rolls back completely.
- BR-D-02 Unchanged existing rows are skipped; existing rows differing from the source are only
  updated when the caller passes an explicit conflict policy `overwrite` (default `skip`), and
  rows marked as manually edited are never overwritten silently.
- BR-D-03 `import_batches` records SHA-256 of source, timestamps, counts, error summary.
- BR-D-04 Status label mapping (e.g. "Attendance – missing punch" → `MISSING_PUNCH`,
  "Holiday + weekly off" → `HOLIDAY_WEEKLY_OFF`) lives in one explicit mapping table.

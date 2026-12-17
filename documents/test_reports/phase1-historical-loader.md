# Phase 1 test report — historical seed validation + loader

Date: 2026-12-17 · Commands run from workspace root with `.venv\Scripts\python.exe` (Python 3.14.10).

## Dataset validation (real file `backend/data/attendance_seed_2026.json`, gitignored)

Observed output of the validation script:

```
declared 58 actual 58
status counts: {'Not logged': 1, 'Attendance': 37, 'Weekly off': 15, 'Paid leave': 3,
                'Holiday + weekly off': 1, 'Attendance – missing punch': 1}
problems: 0
floor_2_seconds nulls: 20 zero: 0
floor_1_seconds nulls: 38 zero: 0
combined_floor_seconds nulls: 20 zero: 0
break_outside_seconds nulls: 20 zero: 0
total_span_seconds nulls: 20 zero: 0
```

Checks performed: 58 records, contiguous 2026-10-20 → 2026-12-16, weekday matches ISO date,
every `*_seconds` equals the parsed `source_durations` string, `combined = floor_2 + floor_1`
where both present, `span = combined + break` on all worked days, no zero values masquerading as
`—`.

SHA-256 of seed file: `c1dad1de626f8943a5dbbb90a462c32ea465ba2025d39060d0bb434ea599fd0e`.

## Loader dry-run on real seed (temp in-memory schema, not the app DB)

```
total=58 insert=58 update=0 unchanged=0 errors=0 warnings=0
actions: Counter({'insert': 58})
flags: Counter()
```

## Automated tests

Command: `.\.venv\Scripts\pytest.exe`

```
................................                                         [100%]
32 passed in 3.05s
```

Coverage of loader behaviours (`backend/tests/test_historical_seed.py`, synthetic fixtures only):

- duration parsing (`5h 14m 18s`, `8m 29s`, `43s`, `0s`, `—`, invalid strings rejected)
- `—` → NULL, never 0
- seed validation: duplicate dates, weekday mismatch, unknown status, seconds disagreeing with
  source string, record_count mismatch, en-dash status label mapping
- quality flags raised without altering supplied values
- preview: counts + zero writes
- apply: exact values and NULLs inserted; no punch timestamps; batch row with SHA-256; work_year
  auto-created
- idempotency: second run → 0 inserted / 0 updated / N unchanged
- conflict policy: differing row skipped by default, updated only with `overwrite`
- manual rows (`source_kind='MANUAL'`) never overwritten even with `overwrite`
- rollback: trigger-induced failure on row 3 → 0 attendance rows, 0 batches, 0 work_years;
  connection usable afterwards
- missing seeded status → SeedValidationError, no writes
- implicit-transaction connection rejected

## Static checks

```
ruff check backend            -> All checks passed!
ruff format --check backend   -> 3 files already formatted
mypy backend\app              -> Success: no issues found in 2 source files
```

## Not yet done

- Loader has not written to the real application DB: no schema/migration exists yet (Phase 2).
  Wiring `apply()` to the app DB happens in milestone 2.15.

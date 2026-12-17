# ADR 0002 — Historical attendance dataset (Oct 20 – Dec 16, 2026)

- **Date:** 2026-12-17
- **Status:** Accepted; dataset **received and validated 2026-12-17**

## Context

The owner's historical attendance spans 2026-10-20 to 2026-12-16 and is the initial dataset.
The original source is a multi-sheet workbook, but the owner asked not to make Excel a dependency
and to keep personal data out of GitHub.

## Decisions

- The dataset is ingested through a **one-time local loader** (`backend/scripts/load_historical.py`
  or the Data Management page, implemented in milestone 2.15). It reads a local file under
  `backend/data/` (gitignored) and writes `attendance_logs` + an `import_batches` record.
- Source format for the loader: a local JSON/CSV transcription with the columns
  `date, day, floor_2, floor_1, combined_floor, break_outside, total_span, status, remarks`.
  Accepts duration strings (`5h 14m 18s`, `8m 29s`, `43s`) and `—`/empty for missing.
- **Preservation rules:** supplied numbers converted exactly to integer seconds; never recomputed;
  `—` stored as NULL; status labels mapped through one explicit table to the seven status codes;
  no punch rows created; `combined_floor != floor_2 + floor_1` raises a flag, not a change.
- **Idempotency:** keyed on `log_date`. Re-running skips identical rows; differing rows are
  updated only with `conflict_policy=overwrite`; rows with `source_kind='MANUAL'` are never
  overwritten by the loader.
- Loader source files, the DB and backups stay out of Git (`backend/data/` ignored except `.gitkeep`).

## Resolution (2026-12-17)

- Source file placed at `backend/data/attendance_seed_2026.json` (gitignored via `backend/data/*`).
- 58 records, 2026-10-20 → 2026-12-16, validated with **0 problems** (SHA-256
  `c1dad1de626f8943a5dbbb90a462c32ea465ba2025d39060d0bb434ea599fd0e`).
- Status counts: Attendance 37 · Weekly off 15 · Paid leave 3 · Holiday + weekly off 1 ·
  Attendance – missing punch 1 · Not logged 1. NULLs are real NULLs (`—`), zero counts = 0.
- Loader implemented: `backend/app/etl/historical_seed.py` (`preview` / `apply`, CLI
  `python -m app.etl.historical_seed preview|apply --file ... --db ...`), 32 tests in
  `backend/tests/test_historical_seed.py`. It is never invoked at app startup.
- Real-DB apply is wired in milestone 2.15 once the schema/migration exists; see
  `documents/test_reports/phase1-historical-loader.md`.

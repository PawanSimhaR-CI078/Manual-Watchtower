# backend/app/etl/ — import and parsing pipelines

Data ingestion code shared by the CLI and the `/imports` routes.

| Module | Responsibility |
|---|---|
| `historical_seed.py` | One-time historical attendance seed loader. CLI: `python -m app.etl.historical_seed preview|apply`; also imported by `/imports/historical/*` |
| `keka_raw.py` | Parser for raw Keka copy-paste attendance text → daily rows and punch pairs (`parse_keka_text`) |

## Invariants — historical_seed

- Durations are stored exactly as integer seconds; source `—` becomes `None`, never `0`.
- No punch timestamps are invented.
- `combined_floor != floor_1 + floor_2` raises a data-quality flag, never a correction.
- `apply` runs in one `BEGIN IMMEDIATE` transaction, is idempotent on `log_date`, skips differing
  rows unless `conflict_policy=overwrite`, and never overwrites `MANUAL` rows.

## Invariants — keka_raw

- Consecutive timestamps pair as (in, out); `MISSING` marks an incomplete pair.
- Combined floor is the union of floor intervals (overlap counted once); total span is the Day
  Logs first/last (punch fallback); break = span − combined.
- Missing values stay `None`; parse problems are reported, never guessed.

Tests: `backend/tests/test_historical_seed.py`, `backend/tests/test_keka_parser.py`.

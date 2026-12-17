# api_specification.md — HTTP API contract (draft)

Base URL: `http://127.0.0.1:8000/api/v1`. All responses JSON (except backup download).
Auth: session cookie `mw_session` (JWT, HttpOnly, SameSite=Lax, Path=/) + CSRF header
`X-CSRF-Token` on every non-GET request. Error envelope:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "human text", "details": [{"field":"amount_minor","message":"must be > 0"}], "request_id": "uuid" } }
```

Common errors: 400 `BAD_REQUEST`, 401 `UNAUTHENTICATED`, 403 `CSRF_FAILED`/`FORBIDDEN`,
404 `NOT_FOUND`, 409 `CONFLICT`, 413 `FILE_TOO_LARGE`, 422 `VALIDATION_ERROR`,
429 `RATE_LIMITED` (+ `Retry-After`), 500 `INTERNAL_ERROR`, 503 `SERVICE_UNAVAILABLE`.

## Auth & setup

| Method | Path | Auth | Body / Result |
|---|---|---|---|
| GET | `/health` | none | `{status:"ok", version, db:"ok"}` |
| GET | `/auth/status` | none | `{setup_required: bool, authenticated: bool, user?: {user_id, username, display_name}}` |
| POST | `/auth/setup` | none, only if no user exists (else 409 `ALREADY_SET_UP`) | `{username, display_name, password}` → 201 sets cookie + `csrf_token` |
| POST | `/auth/login` | none, rate-limited | `{username, password}` → 200 sets cookie + `csrf_token`; 401 `INVALID_CREDENTIALS` |
| POST | `/auth/logout` | cookie+CSRF | 204 clears cookie |
| GET | `/auth/me` | cookie | user profile + settings |
| POST | `/auth/change-password` | cookie+CSRF | `{current_password, new_password}` → 204 |

## Settings

| Method | Path | Body |
|---|---|---|
| GET | `/settings` | user settings + `policy_status` (`provisional`/`confirmed`) |
| PATCH | `/settings` | any of `display_name`, `target_daily_seconds`, `calculation_basis`, `default_currency`, `theme`, `leave_policy` |

## Attendance

| Method | Path | Notes |
|---|---|---|
| GET | `/attendance?from&to&status_code&floor=1\|2\|both&has_punches&page&page_size&sort_by&sort_dir` | paginated `{items, total, page, page_size}`; each item includes `flags[]` and status label/colours |
| POST | `/attendance` | create manual row `{log_date, status_code, floor_2_seconds?, floor_1_seconds?, combined_floor_seconds?, break_outside_seconds?, total_span_seconds?, first_check_in?, last_check_out?, remarks?}` → 201; 409 if date exists |
| GET | `/attendance/{log_date}` | single day with punches, flags, expenses summary |
| PATCH | `/attendance/{log_date}` | partial update; NULL clears a value; recomputes flags only |
| DELETE | `/attendance/{log_date}` | 204; requires `?confirm=true`; blocked (409) if punches/derived data attached unless `cascade=true` (Phase 2) |
| GET | `/attendance/statuses` | lookup list with colours |
| GET | `/attendance/{log_date}/punches` · POST · PATCH `/{punch_id}` · DELETE `/{punch_id}` | punch records (incomplete allowed) |

## Intelligence

| Method | Path | Query / Body |
|---|---|---|
| GET | `/intelligence/summary` | `period=week\|month\|year`, `anchor=YYYY-MM-DD`, `basis=COMBINED_FLOOR\|TOTAL_SPAN`, `target=32400\|34200\|36000` → totals, avg, counted_days, target, surplus_deficit, policy_used, provisional flag |
| GET | `/intelligence/series` | same + `granularity=day\|week\|month` → daily achieved/target/break/span + status distribution |
| POST | `/intelligence/leave-simulation` | `{period, anchor, basis, target, leave_dates:[YYYY-MM-DD]}` or `{count:k}` → `{current_avg, projected_avg, remaining_working_days, required_daily_seconds, surplus_deficit_after, max_leave_possible, assumptions[]}` |
| POST | `/intelligence/exit-time` | `{check_in:"HH:MM:SS", target_seconds, break_seconds, basis}` → `{exit_time:"HH:MM:SS", crosses_midnight:bool, explanation:[steps]}` |

## Expenses, lookups, budgets

| Method | Path | Notes |
|---|---|---|
| GET | `/expenses?from&to&category_id&category_type&payment_method_id&q&min_amount&max_amount&page&page_size&sort_by&sort_dir` | paginated ledger |
| POST | `/expenses` | `{expense_date, category_id, payment_method_id, title, amount_minor, currency_code?, notes?}` → 201 |
| GET/PATCH/DELETE | `/expenses/{expense_id}` | DELETE requires confirm; hard delete |
| GET/POST/PATCH/DELETE | `/categories` , `/categories/{id}` | delete → 409 if expenses exist (deactivate instead) |
| GET/POST/PATCH/DELETE | `/payment-methods` , `/payment-methods/{id}` | same protection |
| GET | `/budgets?year&month` | budgets + spent + remaining + over_budget |
| PUT | `/budgets` | upsert `{category_id, budget_year, budget_month, budget_amount_minor, currency_code?}` |
| DELETE | `/budgets/{budget_id}` | 204 |
| GET | `/expenses/analytics?from&to&group_by=day\|week\|month\|category\|type\|method\|budget\|office_day` | integer minor-unit aggregates; `SAVINGS_INVESTMENT` separated |

## Calendar

| Method | Path | Notes |
|---|---|---|
| GET | `/calendar?year&month` | per-day: attendance summary (status code/label/colours, combined, span, break, flags), expense total, has_expense, events list; plus month totals |
| GET | `/calendar/events?date` or `?from&to` | events ordered by date/time; `date` and range filters combine |
| POST | `/calendar/events` | `{event_date, title, event_time? HH:MM, notes?}` → 201 |
| PATCH/DELETE | `/calendar/events/{event_id}` | PATCH takes the full event body; DELETE → 204 |

## Data management

| Method | Path | Notes |
|---|---|---|
| POST | `/imports/historical/preview` | multipart file (json/csv/xlsx ≤ 5 MB, extension + content checked) → `{file_hash, batches..., inserted, updated, unchanged, errors:[{row, field, message}], warnings:[...], rows_sample}` — no DB writes |
| POST | `/imports/historical/commit` | `{file_hash, conflict_policy:"skip"\|"overwrite"}` → atomic, returns `import_id` + report; 409 if `file_hash` preview missing/expired; existing manual edits never silently overwritten |
| GET | `/imports` / `/imports/{import_id}` | batch history / report |
| *(optional post-release)* `/exports/attendance.xlsx` | Excel export | deferred |

## Database inspector (read-only)

| Method | Path | Notes |
|---|---|---|
| GET | `/inspector/tables` | allow-listed tables: name, row_count, column_count |
| GET | `/inspector/tables/{table}` | columns (name, type, notnull, pk, default), foreign keys, unique constraints, indexes, triggers |
| GET | `/inspector/tables/{table}/rows?page&page_size&filter_col&filter_op&filter_value` | allow-listed columns only; denied columns (e.g. `password_hash`, `leave_policy_json` secrets) omitted; ops `eq,neq,gt,gte,lt,lte,contains,is_null,not_null`; no raw SQL |

## Maintenance

| Method | Path | Notes |
|---|---|---|
| GET | `/maintenance/backups` | `[{filename, size_bytes, created_at, integrity:"ok"\|"unknown"}]` |
| POST | `/maintenance/backups` | creates verified backup → 201 `{filename, size_bytes, sha256}` |
| POST | `/maintenance/backups/{filename}/verify` | runs `PRAGMA integrity_check` on a copy |
| POST | `/maintenance/restore` | `{filename, confirm:"RESTORE"}` → pre-restore safety backup, restore, integrity check → `{restored_from, safety_backup, integrity:"ok"}` |
| GET | `/maintenance/info` | version, db path (relative), size, table counts, last backup |

Exact request/response schemas are finalised with Pydantic models in Phase 4 and kept in sync with
contract tests (`documents/testing_strategy.md`).

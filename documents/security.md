# security.md — Security & privacy model

Context: a **private, single-owner, local** app with sensitive personal data (attendance, salary-like
expense habits, leave patterns). Localhost is not treated as a security boundary by itself — any
process or user on the machine could reach the port and the files.

## Assets

1. SQLite DB (`backend/data/manual_watchtower.db`) + WAL/SHM files.
2. Backups (`backend/data/backups/*.db`).
3. Loaded historical source files (local, gitignored).
4. Password hash, JWT signing secret (`MW_JWT_SECRET`), session cookie, CSRF token.
5. `.env` file.

## Threats & mitigations

| Threat | Mitigation |
|---|---|
| Anyone reaching `127.0.0.1:8000` reads data | Auth required on all `/api/v1/**` except health/auth status/setup/login; bind 127.0.0.1 only (config) |
| Weak/blank credentials or default admin/admin | No seeded account; setup requires username + display name + password ≥ 10 chars; **no default admin**; setup disabled (409) once a user exists |
| Password hash disclosure | Argon2id via `pwdlib.PasswordHash.recommended()`; hash never returned by any schema, never logged |
| Session theft / fixation | JWT (HS256, `sub`, `iat`, `exp`, `jti`) in cookie `mw_session`; HttpOnly, SameSite=Lax, `Secure` when `MW_COOKIE_SECURE=true`; short TTL (`MW_SESSION_TTL_MINUTES=480`); token signed with secret generated locally; changing password rotates secret version / invalidates existing sessions (implement as `password_changed_at` claim check) |
| CSRF | Per-session CSRF token derived from JWT (`HMAC(secret, jti)`), returned at login/setup (body) and stored in memory by the SPA; required in `X-CSRF-Token` header for POST/PUT/PATCH/DELETE; SameSite=Lax as second layer; Origin/Referer check on state-changing requests |
| Brute force login | In-memory sliding-window rate limiter per username and per client IP (`MW_LOGIN_MAX_ATTEMPTS=5` / `MW_LOGIN_WINDOW_SECONDS=300`) → 429 + `Retry-After`; constant-time verify; generic error message |
| Session not invalidated on logout | Cookie cleared + `jti` added to an in-memory revocation set until `exp` (single-process app; resets on restart, documented limit) |
| Logout/expiry mismatch | Frontend clears cached user state on any 401 |
| SQL injection | SQLAlchemy parameterised queries only; inspector has an allow-list of tables/columns/operators and never accepts SQL text; filter values bound as parameters |
| Inspector leaks secrets | Deny-list: any column named `password_hash`, columns containing `hash`, `secret`, `token` (except `file_hash` which is a non-secret checksum) are never serialised; read-only SQLite connection (`file:...?mode=ro`) |
| Malicious upload (loader) | Extension allow-list (`.json`, `.csv`, `.xlsx`), size cap 5 MB, parsed with `json`/`csv`/`openpyxl` with `read_only=True, data_only=True`; **never** `eval`, never execute formulas/macros; UTF-8 with errors rejected; ZIP-bomb guard for xlsx (uncompressed size cap) |
| Path traversal in backup/restore filenames | Filenames validated against strict regex `^mw-backup-\d{8}-\d{6}\.db$` and resolved under backup dir; no user-supplied paths |
| Restoring a corrupt or hostile file | Only files in backup dir and matching the naming pattern; integrity check + `PRAGMA quick_check` before replacing; pre-restore safety backup always created; explicit `confirm:"RESTORE"` |
| Secrets in Git | `.env*` ignored (except `.env.example` with placeholder secret); pre-commit `detect-private-key`; `.gitignore` blocks DB, WAL, backups, data files; `.env.example` never contains a real secret |
| Secrets/personal data in logs | Log only request id, route, status, duration; never bodies, passwords, tokens, amounts or remarks; uvicorn access log kept minimal; error handler logs exception class + request id only |
| Error messages leak internals | Uniform error envelope; generic 500 message; stack traces only in local console when `MW_ENV=development` |
| Personal data in Git history | Data lives only in `backend/data/` (ignored). Loader sources ignored (`backend/data/*.json|csv|xlsx`, `data/`, `backups/`). Historical loader never writes personal data into tracked fixtures — tests use synthetic rows |
| Backup exposure on disk | Backups stay inside `backend/data/backups/` (gitignored); documented as plain files the OS user should protect (optionally Windows EFS/BitLocker); no backup ever uploaded |
| XSS | React escapes by default; no `dangerouslySetInnerHTML`; remarks rendered as text |
| Dependency risk | Versions pinned in lockfile; `pip list` evidence in session log; `npm audit` during Phase 5/7 |

## Local machine & backup protection (operational guidance)

- The DB and backups are only as protected as the Windows user profile. Use a Windows account
  password, disk encryption (BitLocker) if available, and a separate restricted folder for backups
  outside the repo drive if desired.
- Do not commit, sync or upload `backend/data/` to cloud-synced folders without understanding the
  exposure.
- `MW_JWT_SECRET` must be generated per installation; rotating it signs everyone out.

## Security verification checklist (Phase 7)

- [ ] All non-auth routes return 401 without cookie.
- [ ] Login rate limit triggers at configured threshold.
- [ ] CSRF missing → 403; wrong token → 403.
- [ ] `password_hash` never appears in any response or log line.
- [ ] Inspector rejects unknown table/column/operator; injection payloads return empty/400.
- [ ] Restore rejects path traversal, corrupt file, wrong confirm phrase.
- [ ] `git ls-files` contains no `.env`, `*.db*`, backup, or personal data file.

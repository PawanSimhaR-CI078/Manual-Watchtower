"""One-time historical attendance seed loader.

Explicitly invoked (CLI ``python -m app.etl.historical_seed preview|apply``); never run at
application startup. Rules (see documents/decisions/0002-historical-dataset.md):

- supplied durations are stored exactly as integer seconds, never recomputed;
- source ``—`` entries are ``None``, never zero;
- no punch timestamps are created;
- a mismatch between ``combined_floor_seconds`` and ``floor_1 + floor_2`` is flagged, not fixed;
- ``apply`` is one transaction (BEGIN IMMEDIATE) and idempotent on ``log_date``: unchanged rows are
  skipped, differing rows are updated only with ``conflict_policy="overwrite"`` and never when
  the existing row was entered manually.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sqlite3
import sys
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

# Source label -> status_code. Normalised before lookup (see _norm_label).
STATUS_LABEL_TO_CODE: dict[str, str] = {
    "attendance": "ATTENDANCE",
    "weekly off": "WEEKLY_OFF",
    "paid leave": "PAID_LEAVE",
    "holiday": "HOLIDAY",
    "holiday + weekly off": "HOLIDAY_WEEKLY_OFF",
    "attendance - missing punch": "MISSING_PUNCH",
    "not logged": "NOT_LOGGED",
}

_DURATION_RE = re.compile(r"^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$")
_DASH_CHARS = "\u2013\u2014\u2212"
_DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")

DURATION_FIELDS = (
    "floor_2_seconds",
    "floor_1_seconds",
    "combined_floor_seconds",
    "break_outside_seconds",
    "total_span_seconds",
)
_SOURCE_DURATION_KEYS = {
    "floor_2_seconds": "floor_2",
    "floor_1_seconds": "floor_1",
    "combined_floor_seconds": "combined_floor_time",
    "break_outside_seconds": "break_outside",
    "total_span_seconds": "total_span",
}
_FIELD_ALIASES = {
    "floor_2_seconds": "floor_2_seconds",
    "floor_1_seconds": "floor_1_seconds",
    "combined_floor_seconds": "combined_floor_seconds",
    "break_outside_seconds": "break_outside_seconds",
    "total_span_seconds": "total_span_seconds",
}


class SeedValidationError(ValueError):
    """Raised when a seed file cannot be applied."""

    def __init__(self, errors: list[Issue]) -> None:
        self.errors = errors
        super().__init__("; ".join(f"{e.where}: {e.message}" for e in errors[:5]))


@dataclass(frozen=True)
class Issue:
    where: str
    message: str
    severity: str = "error"  # "error" | "warning"


@dataclass(frozen=True)
class SeedRecord:
    log_date: str
    day: str
    status_code: str
    source_status: str
    durations: dict[str, int | None]
    source_durations: dict[str, str]


@dataclass
class SeedDocument:
    path: Path
    sha256: str
    records: list[SeedRecord]
    warnings: list[Issue] = field(default_factory=list)


def parse_duration(value: Any) -> int | None:
    """Parse ``5h 14m 18s`` / ``8m 29s`` / ``43s`` / ``—`` into integer seconds or None."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"duration must be a string, got {type(value).__name__}")
    text = value.strip()
    if text in ("", "-") or any(ch in text for ch in _DASH_CHARS):
        return None
    match = _DURATION_RE.match(text)
    if not match or not any(g is not None for g in match.groups()):
        raise ValueError(f"unrecognised duration {value!r}")
    hours, minutes, seconds = (int(g) if g else 0 for g in match.groups())
    if minutes >= 60 or seconds >= 60:
        raise ValueError(f"duration out of range {value!r}")
    return hours * 3600 + minutes * 60 + seconds


def _norm_label(label: str) -> str:
    text = label
    for ch in _DASH_CHARS:
        text = text.replace(ch, "-")
    return " ".join(text.split()).lower()


def map_status(label: str) -> str | None:
    return STATUS_LABEL_TO_CODE.get(_norm_label(label))


def _parse_date(value: Any) -> date | None:
    if not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def _validate_record(raw: Any, index: int) -> tuple[SeedRecord | None, list[Issue]]:
    where = f"record[{index}]"
    errors: list[Issue] = []
    if not isinstance(raw, dict):
        return None, [Issue(where, "record is not an object")]
    log_date_raw = raw.get("date")
    parsed_date = _parse_date(log_date_raw)
    if parsed_date is None:
        return None, [Issue(where, f"invalid or missing date {log_date_raw!r}")]
    where = f"record[{log_date_raw}]"
    day = raw.get("day")
    if day != _DAYS[parsed_date.weekday()]:
        errors.append(
            Issue(
                where, f"day {day!r} does not match {log_date_raw} ({_DAYS[parsed_date.weekday()]})"
            )
        )
    status_label = raw.get("status")
    status_code = map_status(status_label) if isinstance(status_label, str) else None
    if status_code is None:
        errors.append(Issue(where, f"unknown status label {status_label!r}"))
    durations: dict[str, int | None] = {}
    source_raw = raw.get("source_durations")
    source: dict[str, Any] = source_raw if isinstance(source_raw, dict) else {}
    for key in DURATION_FIELDS:
        value = raw.get(key)
        if value is not None and (
            not isinstance(value, int) or isinstance(value, bool) or value < 0
        ):
            errors.append(
                Issue(where, f"{key} must be a non-negative integer or null, got {value!r}")
            )
        durations[key] = value
        src_key = _SOURCE_DURATION_KEYS[key]
        if src_key in source:
            try:
                parsed = parse_duration(source[src_key])
            except ValueError as exc:
                errors.append(Issue(where, f"source_durations.{src_key}: {exc}"))
                continue
            if parsed != value:
                errors.append(
                    Issue(
                        where,
                        f"{key}={value!r} differs from source_durations.{src_key}={parsed!r}",
                    )
                )
    if errors:
        return None, errors
    assert status_code is not None and isinstance(log_date_raw, str)
    return (
        SeedRecord(
            log_date=log_date_raw,
            day=str(day),
            status_code=status_code,
            source_status=str(status_label),
            durations=durations,
            source_durations={k: str(v) for k, v in source.items()},
        ),
        [],
    )


def quality_flags(durations: dict[str, int | None]) -> list[str]:
    """Advisory flags; never modifies supplied values."""
    flags: list[str] = []
    f2, f1, cf = (
        durations["floor_2_seconds"],
        durations["floor_1_seconds"],
        durations["combined_floor_seconds"],
    )
    if f2 is not None and f1 is not None and cf is not None and cf != f2 + f1:
        flags.append("COMBINED_FLOOR_MISMATCH")
    br, ts = durations["break_outside_seconds"], durations["total_span_seconds"]
    if cf is not None and br is not None and ts is not None and ts != cf + br:
        flags.append("SPAN_GAP")
    if cf is None and (f2 is not None or f1 is not None):
        flags.append("COMBINED_MISSING")
    return flags


def read_seed(path: Path) -> SeedDocument:
    """Load and structurally validate a seed JSON file. Raises SeedValidationError on errors."""
    raw_bytes = path.read_bytes()
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    try:
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise SeedValidationError([Issue("file", f"not valid UTF-8 JSON: {exc}")]) from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("records"), list):
        raise SeedValidationError([Issue("file", "expected an object with a 'records' array")])
    raw_records: list[Any] = payload["records"]
    errors: list[Issue] = []
    warnings: list[Issue] = []
    declared = payload.get("record_count")
    if declared is not None and declared != len(raw_records):
        errors.append(Issue("file", f"record_count {declared} != actual {len(raw_records)}"))
    records: list[SeedRecord] = []
    seen: dict[str, int] = {}
    for idx, raw in enumerate(raw_records):
        rec, issues = _validate_record(raw, idx)
        errors.extend(i for i in issues if i.severity == "error")
        if rec is None:
            continue
        if rec.log_date in seen:
            errors.append(Issue(f"record[{rec.log_date}]", "duplicate date in seed file"))
            continue
        seen[rec.log_date] = idx
        records.append(rec)
    if errors:
        raise SeedValidationError(errors)
    records.sort(key=lambda r: r.log_date)
    for rec in records:
        for flag in quality_flags(rec.durations):
            warnings.append(Issue(f"record[{rec.log_date}]", flag, severity="warning"))
    return SeedDocument(path=path, sha256=sha256, records=records, warnings=warnings)


@dataclass
class Preview:
    total: int
    inserted: int
    updated: int
    unchanged: int
    errors: list[str]
    warnings: list[str]
    rows: list[dict[str, Any]]

    def summary_lines(self) -> list[str]:
        return [
            f"total={self.total} insert={self.inserted} update={self.updated} "
            f"unchanged={self.unchanged} errors={len(self.errors)} warnings={len(self.warnings)}"
        ]


@dataclass
class ApplyReport:
    import_id: int | None
    total: int
    inserted: int
    updated: int
    unchanged: int
    status: str


_LOG_COLUMNS = (
    "floor_2_seconds",
    "floor_1_seconds",
    "combined_floor_seconds",
    "break_outside_seconds",
    "total_span_seconds",
)


def _utc_now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def _rows_by_date(conn: sqlite3.Connection) -> dict[str, sqlite3.Row]:
    cur = conn.cursor()
    cur.row_factory = sqlite3.Row
    rows = cur.execute(
        "SELECT log_date, status_id, floor_2_seconds, floor_1_seconds, combined_floor_seconds, "
        "break_outside_seconds, total_span_seconds, source_kind FROM attendance_logs"
    ).fetchall()
    return {str(r["log_date"]): r for r in rows}


def _status_ids(conn: sqlite3.Connection) -> dict[str, int]:
    rows = conn.execute("SELECT status_id, status_code FROM attendance_statuses").fetchall()
    return {str(r[1]): int(r[0]) for r in rows}


def _differs(existing: sqlite3.Row, rec: SeedRecord, status_id: int) -> bool:
    if int(existing["status_id"]) != status_id:
        return True
    return any(existing[k] != rec.durations[k] for k in _LOG_COLUMNS)


def preview(doc: SeedDocument, conn: sqlite3.Connection) -> Preview:
    """Dry-run against an existing database connection. Reads only; never writes."""
    status_ids = _status_ids(conn)
    existing = _rows_by_date(conn)
    errors: list[str] = []
    warnings = [f"{w.where}: {w.message}" for w in doc.warnings]
    rows: list[dict[str, Any]] = []
    counts = {"insert": 0, "update": 0, "unchanged": 0}
    for rec in doc.records:
        sid = status_ids.get(rec.status_code)
        if sid is None:
            errors.append(f"{rec.log_date}: status {rec.status_code} is not seeded in the database")
            action = "error"
        elif rec.log_date not in existing:
            counts["insert"] += 1
            action = "insert"
        elif (
            _differs(existing[rec.log_date], rec, sid)
            and existing[rec.log_date]["source_kind"] == "MANUAL"
        ):
            counts["unchanged"] += 1
            action = "skip_manual"
            warnings.append(
                f"{rec.log_date}: manual row differs from seed; will not be overwritten"
            )
        elif _differs(existing[rec.log_date], rec, sid):
            counts["update"] += 1
            action = "update"
        else:
            counts["unchanged"] += 1
            action = "unchanged"
        rows.append(
            {
                "date": rec.log_date,
                "status": rec.status_code,
                "action": action,
                "flags": quality_flags(rec.durations),
            }
        )
    return Preview(
        total=len(doc.records),
        inserted=counts["insert"],
        updated=counts["update"],
        unchanged=counts["unchanged"],
        errors=errors,
        warnings=warnings,
        rows=rows,
    )


def apply(
    doc: SeedDocument,
    conn: sqlite3.Connection,
    *,
    conflict_policy: str = "skip",
    now: str | None = None,
) -> ApplyReport:
    """Apply the seed atomically. Rolls back completely on any error.

    ``conn`` must be a sqlite3 connection in autocommit mode (``isolation_level=None``) so this
    function controls the transaction explicitly with BEGIN IMMEDIATE / COMMIT / ROLLBACK.
    """
    if conflict_policy not in ("skip", "overwrite"):
        raise ValueError("conflict_policy must be 'skip' or 'overwrite'")
    if conn.isolation_level is not None:
        raise ValueError("connection must use isolation_level=None (explicit transactions)")
    status_ids = _status_ids(conn)
    missing = sorted({r.status_code for r in doc.records} - set(status_ids))
    if missing:
        raise SeedValidationError([Issue("database", f"statuses not seeded: {', '.join(missing)}")])
    timestamp = now or _utc_now()
    conn.execute("BEGIN IMMEDIATE")
    try:
        existing = _rows_by_date(conn)
        years: dict[int, int] = {
            int(y[1]): int(y[0])
            for y in conn.execute("SELECT year_id, calendar_year FROM work_years").fetchall()
        }
        inserted = updated = unchanged = 0
        batch_id = _insert_batch(conn, doc, timestamp)
        for rec in doc.records:
            status_id = status_ids[rec.status_code]
            year = int(rec.log_date[:4])
            if year not in years:
                cur = conn.execute(
                    "INSERT INTO work_years (calendar_year, sheet_name, notes, created_by, "
                    "created_at, updated_by, updated_at) VALUES (?, NULL, NULL, NULL, ?, NULL, ?)",
                    (year, timestamp, timestamp),
                )
                assert cur.lastrowid is not None
                years[year] = int(cur.lastrowid)
            row = existing.get(rec.log_date)
            if row is None:
                conn.execute(
                    "INSERT INTO attendance_logs (year_id, log_date, day_of_week, status_id, "
                    "floor_2_seconds, floor_1_seconds, combined_floor_seconds, break_outside_seconds, "
                    "total_span_seconds, first_check_in, last_check_out, remarks, source_kind, "
                    "source_batch_id, data_quality_flags, created_by, created_at, updated_by, "
                    "updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, 'HISTORICAL', "
                    "?, ?, NULL, ?, NULL, ?)",
                    (
                        years[year],
                        rec.log_date,
                        rec.day,
                        status_id,
                        rec.durations["floor_2_seconds"],
                        rec.durations["floor_1_seconds"],
                        rec.durations["combined_floor_seconds"],
                        rec.durations["break_outside_seconds"],
                        rec.durations["total_span_seconds"],
                        batch_id,
                        json.dumps(quality_flags(rec.durations))
                        if quality_flags(rec.durations)
                        else None,
                        timestamp,
                        timestamp,
                    ),
                )
                inserted += 1
                continue
            if not _differs(row, rec, status_id):
                unchanged += 1
                continue
            if conflict_policy != "overwrite" or row["source_kind"] == "MANUAL":
                unchanged += 1
                continue
            conn.execute(
                "UPDATE attendance_logs SET year_id = ?, day_of_week = ?, status_id = ?, "
                "floor_2_seconds = ?, floor_1_seconds = ?, combined_floor_seconds = ?, "
                "break_outside_seconds = ?, total_span_seconds = ?, source_kind = 'HISTORICAL', "
                "source_batch_id = ?, data_quality_flags = ?, updated_at = ? WHERE log_date = ?",
                (
                    years[year],
                    rec.day,
                    status_id,
                    rec.durations["floor_2_seconds"],
                    rec.durations["floor_1_seconds"],
                    rec.durations["combined_floor_seconds"],
                    rec.durations["break_outside_seconds"],
                    rec.durations["total_span_seconds"],
                    batch_id,
                    json.dumps(quality_flags(rec.durations))
                    if quality_flags(rec.durations)
                    else None,
                    timestamp,
                    rec.log_date,
                ),
            )
            updated += 1
        _finish_batch(conn, batch_id, timestamp, len(doc.records), inserted, updated, unchanged)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return ApplyReport(
        import_id=batch_id,
        total=len(doc.records),
        inserted=inserted,
        updated=updated,
        unchanged=unchanged,
        status="COMPLETED",
    )


def _insert_batch(conn: sqlite3.Connection, doc: SeedDocument, timestamp: str) -> int:
    cur = conn.execute(
        "INSERT INTO import_batches (source_filename, file_hash, source_kind, import_started_at, "
        "import_completed_at, import_status, total_rows, inserted_rows, updated_rows, skipped_rows, "
        "error_summary, created_by, created_at, updated_by, updated_at) "
        "VALUES (?, ?, 'HISTORICAL_LOADER', ?, NULL, 'STARTED', 0, 0, 0, 0, NULL, NULL, ?, NULL, ?)",
        (doc.path.name, doc.sha256, timestamp, timestamp, timestamp),
    )
    assert cur.lastrowid is not None
    return int(cur.lastrowid)


def _finish_batch(
    conn: sqlite3.Connection,
    batch_id: int,
    timestamp: str,
    total: int,
    inserted: int,
    updated: int,
    unchanged: int,
) -> None:
    conn.execute(
        "UPDATE import_batches SET import_completed_at = ?, import_status = 'COMPLETED', "
        "total_rows = ?, inserted_rows = ?, updated_rows = ?, skipped_rows = ?, updated_at = ? "
        "WHERE import_id = ?",
        (timestamp, total, inserted, updated, unchanged, timestamp, batch_id),
    )


def _cli(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Manual Watchtower historical seed loader")
    parser.add_argument("command", choices=["preview", "apply"])
    parser.add_argument("--file", required=True, type=Path, help="seed JSON path")
    parser.add_argument("--db", required=True, type=Path, help="SQLite database path")
    parser.add_argument(
        "--conflict-policy",
        choices=["skip", "overwrite"],
        default="skip",
        help="what to do with existing differing historical rows (default: skip)",
    )
    args = parser.parse_args(list(argv) if argv is not None else None)
    doc = read_seed(args.file)
    conn = sqlite3.connect(args.db, isolation_level=None)
    try:
        if args.command == "preview":
            p = preview(doc, conn)
            for line in p.summary_lines():
                print(line)
            for err in p.errors:
                print(f"ERROR {err}")
            for warn in p.warnings:
                print(f"WARN  {warn}")
            return 1 if p.errors else 0
        report = apply(doc, conn, conflict_policy=args.conflict_policy)
        print(
            f"applied import_id={report.import_id} total={report.total} inserted={report.inserted} "
            f"updated={report.updated} unchanged={report.unchanged} status={report.status}"
        )
        return 0
    finally:
        conn.close()


if __name__ == "__main__":  # pragma: no cover
    sys.exit(_cli())

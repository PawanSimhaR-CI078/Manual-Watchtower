"""Tests for the one-time historical seed loader (synthetic fixtures only, no real data)."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path
from typing import Any

import pytest

from app.etl import historical_seed as hs
from app.etl.historical_seed import (
    SeedDocument,
    SeedValidationError,
    apply,
    parse_duration,
    preview,
    quality_flags,
    read_seed,
)

STATUSES = [
    ("ATTENDANCE", "Attendance"),
    ("WEEKLY_OFF", "Weekly off"),
    ("PAID_LEAVE", "Paid leave"),
    ("HOLIDAY", "Holiday"),
    ("HOLIDAY_WEEKLY_OFF", "Holiday + weekly off"),
    ("MISSING_PUNCH", "Attendance – missing punch"),
    ("NOT_LOGGED", "Not logged"),
]

SCHEMA = """
CREATE TABLE work_years (
    year_id INTEGER PRIMARY KEY AUTOINCREMENT,
    calendar_year INTEGER NOT NULL UNIQUE,
    sheet_name TEXT, notes TEXT,
    created_by INTEGER, created_at TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL,
    reserved_col_1 TEXT, reserved_col_2 TEXT
);
CREATE TABLE attendance_statuses (
    status_id INTEGER PRIMARY KEY AUTOINCREMENT,
    status_code TEXT NOT NULL UNIQUE, display_label TEXT NOT NULL,
    counts_as_working_day INTEGER NOT NULL DEFAULT 0, average_policy TEXT NOT NULL DEFAULT 'EXCLUDE',
    sort_order INTEGER NOT NULL DEFAULT 0, badge_bg_hex TEXT NOT NULL DEFAULT '#CCCCCC',
    badge_text_hex TEXT NOT NULL DEFAULT '#000000',
    created_by INTEGER, created_at TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL,
    reserved_col_1 TEXT, reserved_col_2 TEXT
);
CREATE TABLE import_batches (
    import_id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_filename TEXT NOT NULL, file_hash TEXT NOT NULL, source_kind TEXT NOT NULL DEFAULT 'HISTORICAL_LOADER',
    import_started_at TEXT NOT NULL, import_completed_at TEXT,
    import_status TEXT NOT NULL, total_rows INTEGER NOT NULL DEFAULT 0,
    inserted_rows INTEGER NOT NULL DEFAULT 0, updated_rows INTEGER NOT NULL DEFAULT 0,
    skipped_rows INTEGER NOT NULL DEFAULT 0, error_summary TEXT,
    created_by INTEGER, created_at TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL,
    reserved_col_1 TEXT, reserved_col_2 TEXT
);
CREATE TABLE attendance_logs (
    attendance_id INTEGER PRIMARY KEY AUTOINCREMENT,
    year_id INTEGER NOT NULL REFERENCES work_years(year_id),
    log_date TEXT NOT NULL UNIQUE, day_of_week TEXT, status_id INTEGER NOT NULL REFERENCES attendance_statuses(status_id),
    floor_2_seconds INTEGER, floor_1_seconds INTEGER, combined_floor_seconds INTEGER,
    break_outside_seconds INTEGER, total_span_seconds INTEGER,
    first_check_in TEXT, last_check_out TEXT, remarks TEXT,
    source_kind TEXT NOT NULL DEFAULT 'MANUAL', source_batch_id INTEGER, data_quality_flags TEXT,
    created_by INTEGER, created_at TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL,
    reserved_col_1 TEXT, reserved_col_2 TEXT
);
"""


def _rec(
    date: str,
    day: str,
    status: str = "Attendance",
    f2: str = "5h 14m 18s",
    f1: str = "8m 29s",
    cf: str = "5h 22m 47s",
    br: str = "17m 10s",
    ts: str = "5h 39m 57s",
) -> dict[str, Any]:
    return {
        "date": date,
        "day": day,
        "floor_2_seconds": parse_duration(f2),
        "floor_1_seconds": parse_duration(f1),
        "combined_floor_seconds": parse_duration(cf),
        "break_outside_seconds": parse_duration(br),
        "total_span_seconds": parse_duration(ts),
        "status": status,
        "source_durations": {
            "floor_2": f2,
            "floor_1": f1,
            "combined_floor_time": cf,
            "break_outside": br,
            "total_span": ts,
        },
    }


def _write_seed(tmp_path: Path, records: list[dict[str, Any]], name: str = "seed.json") -> Path:
    path = tmp_path / name
    path.write_text(
        json.dumps(
            {"dataset_name": "test", "record_count": len(records), "records": records},
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    return path


def _db(tmp_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(tmp_path / "test.db", isolation_level=None)
    conn.executescript(SCHEMA)
    for code, label in STATUSES:
        conn.execute(
            "INSERT INTO attendance_statuses (status_code, display_label, created_at, updated_at) "
            "VALUES (?, ?, '2026-01-01T00:00:00.000000Z', '2026-01-01T00:00:00.000000Z')",
            (code, label),
        )
    return conn


def _three_records() -> list[dict[str, Any]]:
    return [
        _rec("2026-10-20", "Tue", status="Not logged", f2="—", f1="—", cf="—", br="—", ts="—"),
        _rec("2026-10-21", "Wed"),
        _rec(
            "2026-10-22",
            "Thu",
            f2="10h 22m 33s",
            f1="15m 18s",
            cf="10h 37m 51s",
            br="8m 56s",
            ts="10h 46m 47s",
        ),
    ]


# --- duration parsing -------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "seconds"),
    [
        ("5h 14m 18s", 18858),
        ("8m 29s", 509),
        ("43s", 43),
        ("10h 55m 52s", 39352),
        ("0s", 0),
        ("—", None),
        ("–", None),
        ("", None),
    ],
)
def test_parse_duration(text: str, seconds: int | None) -> None:
    assert parse_duration(text) == seconds


@pytest.mark.parametrize("bad", ["5h 61m 0s", "abc", "12", "1h 2m 3s 4", "5h 14m 18x"])
def test_parse_duration_rejects_invalid(bad: str) -> None:
    with pytest.raises(ValueError):
        parse_duration(bad)


def test_dash_is_null_not_zero() -> None:
    assert parse_duration("—") is None
    assert parse_duration("0s") == 0


# --- seed file validation ---------------------------------------------------


def test_read_seed_valid_and_hash(tmp_path: Path) -> None:
    path = _write_seed(tmp_path, _three_records())
    doc = read_seed(path)
    assert len(doc.records) == 3
    assert doc.sha256 == hashlib.sha256(path.read_bytes()).hexdigest()
    first = doc.records[0]
    assert first.status_code == "NOT_LOGGED"
    assert all(v is None for v in first.durations.values())


def test_read_seed_duplicate_dates_rejected(tmp_path: Path) -> None:
    records = _three_records() + [_rec("2026-10-21", "Wed")]
    path = _write_seed(tmp_path, records)
    with pytest.raises(SeedValidationError, match="duplicate date"):
        read_seed(path)


def test_read_seed_rejects_day_mismatch(tmp_path: Path) -> None:
    records = [_rec("2026-10-20", "Wed")]
    with pytest.raises(SeedValidationError, match="does not match"):
        read_seed(_write_seed(tmp_path, records))


def test_read_seed_rejects_unknown_status(tmp_path: Path) -> None:
    records = [_rec("2026-10-20", "Tue", status="Vacation")]
    with pytest.raises(SeedValidationError, match="unknown status"):
        read_seed(_write_seed(tmp_path, records))


def test_read_seed_rejects_seconds_disagreeing_with_source_string(tmp_path: Path) -> None:
    bad = _rec("2026-10-20", "Tue")
    bad["floor_2_seconds"] = 1  # source string says 5h 14m 18s
    with pytest.raises(SeedValidationError, match="differs from source_durations"):
        read_seed(_write_seed(tmp_path, [bad]))


def test_read_seed_rejects_record_count_mismatch(tmp_path: Path) -> None:
    path = tmp_path / "seed.json"
    path.write_text(json.dumps({"record_count": 5, "records": _three_records()}), encoding="utf-8")
    with pytest.raises(SeedValidationError, match="record_count"):
        read_seed(path)


def test_missing_punch_en_dash_label_maps() -> None:
    assert hs.map_status("Attendance – missing punch") == "MISSING_PUNCH"
    assert hs.map_status("Holiday + weekly off") == "HOLIDAY_WEEKLY_OFF"


# --- quality flags ----------------------------------------------------------


def test_quality_flags_detect_mismatch_without_changing_values() -> None:
    durations = {
        "floor_2_seconds": 3600,
        "floor_1_seconds": 600,
        "combined_floor_seconds": 4000,
        "break_outside_seconds": 500,
        "total_span_seconds": 4500,
    }
    assert quality_flags(durations) == ["COMBINED_FLOOR_MISMATCH"]
    assert durations["combined_floor_seconds"] == 4000


def test_quality_flags_clean_row_has_none() -> None:
    durations = {
        "floor_2_seconds": 3600,
        "floor_1_seconds": 600,
        "combined_floor_seconds": 4200,
        "break_outside_seconds": 500,
        "total_span_seconds": 4700,
    }
    assert quality_flags(durations) == []


# --- preview & apply --------------------------------------------------------


def test_preview_reports_counts_and_writes_nothing(tmp_path: Path) -> None:
    doc = read_seed(_write_seed(tmp_path, _three_records()))
    conn = _db(tmp_path)
    p = preview(doc, conn)
    assert (p.total, p.inserted, p.updated, p.unchanged) == (3, 3, 0, 0)
    assert p.errors == []
    assert conn.execute("SELECT COUNT(*) FROM attendance_logs").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM import_batches").fetchone()[0] == 0


def test_apply_inserts_with_exact_values_and_nulls(tmp_path: Path) -> None:
    path = _write_seed(tmp_path, _three_records())
    doc = read_seed(path)
    conn = _db(tmp_path)
    report = apply(doc, conn, now="2026-12-17T10:00:00.000000Z")
    assert (report.total, report.inserted, report.updated, report.unchanged) == (3, 3, 0, 0)
    rows = conn.execute(
        "SELECT log_date, status_id, floor_2_seconds, floor_1_seconds, combined_floor_seconds, "
        "break_outside_seconds, total_span_seconds, first_check_in, last_check_out, source_kind, "
        "day_of_week FROM attendance_logs ORDER BY log_date"
    ).fetchall()
    assert len(rows) == 3
    # Not logged row: every duration is NULL (not 0), no punches invented.
    assert rows[0][2:] == (None, None, None, None, None, None, None, "HISTORICAL", "Tue")
    # Attendance row: supplied totals preserved bit-for-bit.
    assert rows[1][2:7] == (18858, 509, 19367, 1030, 20397)
    # 2026-10-22 values preserved as supplied.
    assert rows[2][2:7] == (37353, 918, 38271, 536, 38807)
    # No punch rows exist at all (table not even used by loader).
    batch = conn.execute(
        "SELECT source_filename, file_hash, import_status, total_rows, inserted_rows, "
        "updated_rows, skipped_rows FROM import_batches"
    ).fetchone()
    assert batch == ("seed.json", doc.sha256, "COMPLETED", 3, 3, 0, 0)
    assert conn.execute("SELECT calendar_year FROM work_years").fetchall() == [(2026,)]
    flags = conn.execute(
        "SELECT data_quality_flags FROM attendance_logs WHERE log_date = '2026-10-21'"
    ).fetchone()[0]
    assert flags is None


def test_apply_is_idempotent(tmp_path: Path) -> None:
    doc = read_seed(_write_seed(tmp_path, _three_records()))
    conn = _db(tmp_path)
    apply(doc, conn)
    second = apply(doc, conn)
    assert (second.inserted, second.updated, second.unchanged) == (0, 0, 3)
    assert conn.execute("SELECT COUNT(*) FROM attendance_logs").fetchone()[0] == 3
    assert conn.execute("SELECT COUNT(*) FROM import_batches").fetchone()[0] == 2
    p = preview(doc, conn)
    assert (p.inserted, p.updated, p.unchanged) == (0, 0, 3)


def test_differing_row_skipped_by_default_updated_with_overwrite(tmp_path: Path) -> None:
    original = _three_records()
    conn = _db(tmp_path)
    apply(read_seed(_write_seed(tmp_path, original, "seed1.json")), conn)

    changed = _three_records()
    changed[1]["floor_2_seconds"] = 20000
    changed[1]["source_durations"]["floor_2"] = "5h 33m 20s"
    doc2 = read_seed(_write_seed(tmp_path, changed, "seed2.json"))

    skip = apply(doc2, conn, conflict_policy="skip")
    assert (skip.inserted, skip.updated, skip.unchanged) == (0, 0, 3)
    assert (
        conn.execute(
            "SELECT floor_2_seconds FROM attendance_logs WHERE log_date='2026-10-21'"
        ).fetchone()[0]
        == 18858
    )

    over = apply(doc2, conn, conflict_policy="overwrite")
    assert (over.inserted, over.updated, over.unchanged) == (0, 1, 2)
    assert (
        conn.execute(
            "SELECT floor_2_seconds FROM attendance_logs WHERE log_date='2026-10-21'"
        ).fetchone()[0]
        == 20000
    )


def test_manual_row_never_overwritten(tmp_path: Path) -> None:
    doc = read_seed(_write_seed(tmp_path, _three_records()))
    conn = _db(tmp_path)
    apply(doc, conn)
    conn.execute(
        "UPDATE attendance_logs SET source_kind='MANUAL', floor_2_seconds=999 WHERE log_date='2026-10-21'"
    )
    report = apply(doc, conn, conflict_policy="overwrite")
    assert report.updated == 0
    assert conn.execute(
        "SELECT floor_2_seconds, source_kind FROM attendance_logs WHERE log_date='2026-10-21'"
    ).fetchone() == (999, "MANUAL")


def test_apply_rolls_back_everything_on_failure(tmp_path: Path) -> None:
    doc = read_seed(_write_seed(tmp_path, _three_records()))
    conn = _db(tmp_path)
    conn.execute(
        "CREATE TRIGGER fail_second BEFORE INSERT ON attendance_logs "
        "WHEN NEW.log_date = '2026-10-22' BEGIN SELECT RAISE(ABORT, 'boom'); END;"
    )
    with pytest.raises(sqlite3.IntegrityError, match="boom"):
        apply(doc, conn)
    assert conn.execute("SELECT COUNT(*) FROM attendance_logs").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM import_batches").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM work_years").fetchone()[0] == 0
    # Connection is usable after rollback.
    conn.execute("DROP TRIGGER fail_second")
    report = apply(doc, conn)
    assert report.inserted == 3


def test_apply_requires_seeded_statuses(tmp_path: Path) -> None:
    doc = read_seed(_write_seed(tmp_path, _three_records()))
    conn = _db(tmp_path)
    conn.execute("DELETE FROM attendance_statuses WHERE status_code='NOT_LOGGED'")
    with pytest.raises(SeedValidationError, match="NOT_LOGGED"):
        apply(doc, conn)
    assert conn.execute("SELECT COUNT(*) FROM attendance_logs").fetchone()[0] == 0


def test_apply_rejects_implicit_transaction_connection(tmp_path: Path) -> None:
    doc = read_seed(_write_seed(tmp_path, _three_records()))
    conn = sqlite3.connect(tmp_path / "implicit.db")
    try:
        with pytest.raises(ValueError, match="isolation_level"):
            apply(doc, conn)
    finally:
        conn.close()


def test_document_type_is_usable(tmp_path: Path) -> None:
    # Typing guard: the public API takes SeedDocument.
    doc: SeedDocument = read_seed(_write_seed(tmp_path, _three_records()))
    assert doc.path.name == "seed.json"

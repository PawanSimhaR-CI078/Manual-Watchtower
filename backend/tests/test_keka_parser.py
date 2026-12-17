"""Unit tests for the raw Keka copy-paste parser (no DB)."""

from __future__ import annotations

from app.etl.keka_raw import parse_keka_text

SAMPLE_A = """dec 16
2nd Floor
8:34:58
14:00:46
14:32:47
17:42:02
17:43:53
19:45:34
Day Logs
8:34:58
19:45:34
"""

SAMPLE_B = """28 oct
First Floor
9:05:34
9:52:49
9:54:38
10:20:52
10:22:06
MISSING
2nd Floor
9:10:56
9:52:24
9:54:57
10:20:34
10:22:26
13:33:22
14:03:04
17:06:16
17:12:32
19:13:13
Day Logs
9:05:34
19:13:13
"""


def test_sample_a_single_floor_durations() -> None:
    res = parse_keka_text(SAMPLE_A, 2026)
    assert res.errors == []
    assert len(res.days) == 1
    d = res.days[0]
    assert d.log_date == "2026-12-16"
    assert d.status_code == "ATTENDANCE"
    f2 = (14 * 3600 + 46) - (8 * 3600 + 34 * 60 + 58)
    f2 += (17 * 3600 + 42 * 60 + 2) - (14 * 3600 + 32 * 60 + 47)
    f2 += (19 * 3600 + 45 * 60 + 34) - (17 * 3600 + 43 * 60 + 53)
    span = (19 * 3600 + 45 * 60 + 34) - (8 * 3600 + 34 * 60 + 58)
    assert d.floor_2_seconds == f2
    assert d.floor_1_seconds is None
    assert d.combined_floor_seconds == f2
    assert d.total_span_seconds == span
    assert d.break_outside_seconds == span - f2
    assert d.first_check_in == "08:34:58"
    assert d.last_check_out == "19:45:34"
    assert d.flags == []
    assert len(d.punches) == 3


def test_sample_b_both_floors_missing_punch_and_overlap() -> None:
    res = parse_keka_text(SAMPLE_B, 2026)
    assert res.errors == []
    d = res.days[0]
    assert d.log_date == "2026-10-28"
    assert d.status_code == "MISSING_PUNCH"
    assert "MISSING_PUNCH" in d.flags
    assert "FLOOR_OVERLAP_DEDUPED" in d.flags
    # First floor completed pairs (the 5th timestamp is followed by MISSING -> incomplete)
    f1 = (9 * 3600 + 52 * 60 + 49 - (9 * 3600 + 5 * 60 + 34)) + (
        10 * 3600 + 20 * 60 + 52 - (9 * 3600 + 54 * 60 + 38)
    )
    assert d.floor_1_seconds == f1
    assert d.floor_2_seconds is not None and d.floor_2_seconds > 0
    # Combined must count overlap once: less than naive floor2 + floor1.
    assert d.combined_floor_seconds is not None
    assert d.combined_floor_seconds < d.floor_2_seconds + f1
    # Non-overlap parts of first floor still count.
    assert d.combined_floor_seconds > d.floor_2_seconds
    span = (19 * 3600 + 13 * 60 + 13) - (9 * 3600 + 5 * 60 + 34)
    assert d.total_span_seconds == span
    assert d.break_outside_seconds == span - d.combined_floor_seconds
    assert any("Missing punch" in w for w in d.warnings)
    # Missing punch is stored as an incomplete punch pair.
    missing = [p for p in d.punches if p["is_missing_punch"]]
    assert len(missing) == 1 and missing[0]["punch_out_time"] is None


def test_flexible_date_headers_and_multi_day_batch() -> None:
    text = """26oct
2nd Floor
9:00:00
10:00:00
Day Logs
9:00:00
10:00:00
29th oct
2nd Floor
9:00:00
10:30:00
Day Logs
9:00:00
10:30:00
nov 2
2nd Floor
9:00:00
9:45:00
Day Logs
9:00:00
9:45:00
16-Dec
2nd Floor
9:00:00
10:00:00
Day Logs
9:00:00
10:00:00
"""
    res = parse_keka_text(text, 2026)
    assert res.errors == []
    assert [d.log_date for d in res.days] == [
        "2026-10-26",
        "2026-10-29",
        "2026-11-02",
        "2026-12-16",
    ]
    assert res.days[1].floor_2_seconds == 5400
    assert res.days[2].floor_2_seconds == 2700


def test_invalid_inputs_reported_not_guessed() -> None:
    res = parse_keka_text("2nd Floor\n9:00:00\n10:00:00", 2026)
    assert res.days == []
    assert any("before any date header" in e for e in res.errors)
    res2 = parse_keka_text("feb 30\n2nd Floor\n9:00:00\n10:00:00", 2026)
    assert res2.days == []
    assert any("invalid date" in e for e in res2.errors)
    res3 = parse_keka_text("", 2026)
    assert res3.errors

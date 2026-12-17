"""Parse raw Keka copy-paste attendance logs into daily rows and punch pairs.

Text shape (one or more days concatenated)::

    dec 16
    2nd Floor
    8:34:58
    14:00:46
    ...
    Day Logs
    8:34:58
    19:45:34

Rules:
- Consecutive timestamps within a floor pair as (in, out).
- ``MISSING`` marks an incomplete pair; completed pairs before it still count.
- ``combined_floor_seconds`` is the union of 2nd Floor and 1st Floor intervals so
  overlapping time is never counted twice.
- ``total_span_seconds`` is Day Logs last minus first (fallback: earliest/latest punch).
- ``break_outside_seconds`` is span minus combined floor time.
- Durations are integer seconds; missing values stay None, never 0.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from app.utils import format_hms

MONTHS = {
    "jan": 1,
    "feb": 2,
    "mar": 3,
    "apr": 4,
    "may": 5,
    "jun": 6,
    "jul": 7,
    "aug": 8,
    "sep": 9,
    "oct": 10,
    "nov": 11,
    "dec": 12,
}

_DATE_MONTH_FIRST = re.compile(
    r"^(?P<mon>[a-zA-Z]{3,9})\.?\s+(?P<day>\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(?P<year>\d{4}))?$"
)
_DATE_DAY_FIRST = re.compile(
    r"^(?P<day>\d{1,2})(?:st|nd|rd|th)?[\s\-/]*"
    r"(?P<mon>[a-zA-Z]{3,9})\.?(?:[\s,\-/]+(?P<year>\d{4}))?$"
)
_TIME = re.compile(r"^(?P<h>\d{1,2}):(?P<m>[0-5]\d):(?P<s>[0-5]\d)$")
_ZONES = {
    "2nd floor": "FLOOR_2",
    "first floor": "FLOOR_1",
    "1st floor": "FLOOR_1",
    "day logs": "DAY_LOGS",
}
_ZONE_NAMES = {"FLOOR_2": "2nd Floor", "FLOOR_1": "First Floor", "DAY_LOGS": "Day Logs"}


@dataclass
class ParsedDay:
    log_date: str
    status_code: str
    floor_2_seconds: int | None
    floor_1_seconds: int | None
    combined_floor_seconds: int | None
    break_outside_seconds: int | None
    total_span_seconds: int | None
    first_check_in: str | None
    last_check_out: str | None
    flags: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    punches: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class ParsedResult:
    days: list[ParsedDay] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _match_date_header(line: str) -> tuple[int, int, int | None] | None:
    for pattern in (_DATE_MONTH_FIRST, _DATE_DAY_FIRST):
        m = pattern.match(line.strip())
        if not m:
            continue
        mon = m.group("mon").lower()[:3]
        if mon not in MONTHS:
            return None
        year = int(m.group("year")) if m.group("year") else None
        return int(m.group("day")), MONTHS[mon], year
    return None


def _parse_time(line: str) -> int | None:
    m = _TIME.match(line.strip())
    if not m:
        return None
    h, mi, s = int(m.group("h")), int(m.group("m")), int(m.group("s"))
    if h > 23:
        return None
    return h * 3600 + mi * 60 + s


def _pair_zone(
    tokens: list[str], segment_type: str
) -> tuple[list[tuple[int, int]], list[dict[str, Any]], bool, list[int]]:
    """Return (intervals, punches, missing, all_timestamp_seconds)."""
    intervals: list[tuple[int, int]] = []
    punches: list[dict[str, Any]] = []
    timestamps: list[int] = []
    missing = False
    open_start: int | None = None
    zone_name = _ZONE_NAMES[segment_type]

    for token in tokens:
        if token == "MISSING":
            missing = True
            if open_start is not None:
                punches.append(
                    {
                        "zone_name": zone_name,
                        "segment_type": segment_type,
                        "punch_in_time": format_hms(open_start),
                        "punch_out_time": None,
                        "is_missing_punch": True,
                    }
                )
                open_start = None
            else:
                punches.append(
                    {
                        "zone_name": zone_name,
                        "segment_type": segment_type,
                        "punch_in_time": None,
                        "punch_out_time": None,
                        "is_missing_punch": True,
                    }
                )
            continue
        sec = _parse_time(token)
        if sec is None:
            continue
        timestamps.append(sec)
        if open_start is None:
            open_start = sec
        else:
            end = sec
            if end < open_start:
                end += 86400
            intervals.append((open_start, end))
            punches.append(
                {
                    "zone_name": zone_name,
                    "segment_type": segment_type,
                    "punch_in_time": format_hms(open_start),
                    "punch_out_time": format_hms(end),
                    "is_missing_punch": False,
                }
            )
            open_start = None

    if open_start is not None:
        missing = True
        punches.append(
            {
                "zone_name": zone_name,
                "segment_type": segment_type,
                "punch_in_time": format_hms(open_start),
                "punch_out_time": None,
                "is_missing_punch": True,
            }
        )
    return intervals, punches, missing, timestamps


def _union_seconds(intervals: list[tuple[int, int]]) -> int:
    if not intervals:
        return 0
    merged: list[list[int]] = []
    for start, end in sorted(intervals):
        if end <= start:
            continue
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return sum(end - start for start, end in merged)


def _has_cross_overlap(floor_2: list[tuple[int, int]], floor_1: list[tuple[int, int]]) -> bool:
    return any(
        a_start < b_end and b_start < a_end
        for a_start, a_end in floor_2
        for b_start, b_end in floor_1
    )


def _build_day(log_date: str, zones: dict[str, list[str]], raw_warnings: list[str]) -> ParsedDay:
    f2_intervals, f2_punches, f2_missing, f2_times = _pair_zone(zones.get("FLOOR_2", []), "FLOOR_2")
    f1_intervals, f1_punches, f1_missing, f1_times = _pair_zone(zones.get("FLOOR_1", []), "FLOOR_1")
    day_tokens = zones.get("DAY_LOGS", [])
    day_missing = "MISSING" in day_tokens
    day_times = [s for s in (_parse_time(t) for t in day_tokens) if s is not None]

    missing = f2_missing or f1_missing or day_missing
    warnings = list(raw_warnings)
    flags: list[str] = []
    if missing:
        flags.append("MISSING_PUNCH")
        warnings.append("Missing punch: incomplete pair ignored; completed pairs counted")
    if _has_cross_overlap(f2_intervals, f1_intervals):
        flags.append("FLOOR_OVERLAP_DEDUPED")
        warnings.append("First Floor overlaps 2nd Floor; combined floor counts overlap once")

    floor_2_seconds = sum(e - s for s, e in f2_intervals) if f2_intervals else None
    floor_1_seconds = sum(e - s for s, e in f1_intervals) if f1_intervals else None
    combined = _union_seconds(f2_intervals + f1_intervals)
    combined_floor_seconds = combined if (f2_intervals or f1_intervals) else None

    all_times = f2_times + f1_times
    first_check_in: str | None = None
    last_check_out: str | None = None
    total_span_seconds: int | None = None
    if len(day_times) >= 2:
        start, end = day_times[0], day_times[-1]
        if end < start:
            end += 86400
        total_span_seconds = end - start
        first_check_in = format_hms(day_times[0])
        last_check_out = format_hms(day_times[-1])
    elif all_times:
        start, end = min(all_times), max(all_times)
        if end < start:
            end += 86400
        total_span_seconds = end - start
        first_check_in = format_hms(start)
        last_check_out = format_hms(end)
        warnings.append("No Day Logs span found; total span computed from earliest/latest punch")
    else:
        warnings.append("No timestamps found for this day")

    break_outside_seconds: int | None = None
    if total_span_seconds is not None and combined_floor_seconds is not None:
        diff = total_span_seconds - combined_floor_seconds
        if diff < 0:
            flags.append("COMBINED_EXCEEDS_SPAN")
            warnings.append("Combined floor exceeds total span; break clamped to 0")
            diff = 0
        break_outside_seconds = diff

    return ParsedDay(
        log_date=log_date,
        status_code="MISSING_PUNCH" if missing else "ATTENDANCE",
        floor_2_seconds=floor_2_seconds,
        floor_1_seconds=floor_1_seconds,
        combined_floor_seconds=combined_floor_seconds,
        break_outside_seconds=break_outside_seconds,
        total_span_seconds=total_span_seconds,
        first_check_in=first_check_in,
        last_check_out=last_check_out,
        flags=flags,
        warnings=warnings,
        punches=f2_punches + f1_punches,
    )


def parse_keka_text(text: str, year: int) -> ParsedResult:  # noqa: PLR0915
    """Parse concatenated Keka day blocks into ParsedDay rows (no DB access)."""
    result = ParsedResult()
    current_date: str | None = None
    current_zones: dict[str, list[str]] = {}
    current_warnings: list[str] = []
    active_zone: str | None = None
    seen_dates: set[str] = set()

    def flush() -> None:
        nonlocal current_date, current_zones, current_warnings, active_zone
        if current_date is None:
            return
        if not current_zones:
            result.errors.append(f"{current_date}: no floor or Day Logs sections found")
        else:
            result.days.append(_build_day(current_date, current_zones, current_warnings))
        current_date = None
        current_zones = {}
        current_warnings = []
        active_zone = None

    for lineno, raw_line in enumerate(text.splitlines(), start=1):
        line = raw_line.strip()
        if not line:
            continue

        date_match = _match_date_header(line)
        if date_match is not None:
            day, month, explicit_year = date_match
            use_year = explicit_year or year
            try:
                log_date = date(use_year, month, day).isoformat()
            except ValueError as exc:
                result.errors.append(f"Line {lineno}: invalid date {line!r}: {exc}")
                continue
            if log_date in seen_dates:
                result.errors.append(f"Line {lineno}: duplicate date {log_date}")
                flush()
                continue
            flush()
            seen_dates.add(log_date)
            current_date = log_date
            continue

        zone = _ZONES.get(" ".join(line.lower().split()))
        if zone is not None:
            if current_date is None:
                result.errors.append(f"Line {lineno}: zone {line!r} before any date header")
                continue
            current_zones.setdefault(zone, [])
            active_zone = zone
            continue

        if line.upper() == "MISSING" or _parse_time(line) is not None:
            if current_date is None or active_zone is None:
                result.errors.append(
                    f"Line {lineno}: punch {line!r} has no date/floor/Day Logs header"
                )
                continue
            entry = "MISSING" if line.upper() == "MISSING" else line
            current_zones.setdefault(active_zone, []).append(entry)
            continue

        if re.search(r"\d", line) and re.search(r"\d{1,2}:\d{2}", line):
            result.errors.append(f"Line {lineno}: unrecognised time format {line!r}")
        else:
            result.warnings.append(f"Line {lineno}: ignored text {line!r}")

    flush()
    if not result.days and not result.errors:
        result.errors.append("No Keka day blocks found in the pasted text")
    return result

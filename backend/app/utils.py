"""Pure helpers: durations, times, dates, money."""

from __future__ import annotations

import re
from datetime import date, datetime, timedelta

_DUR_RE = re.compile(r"^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$")
_HMS_RE = re.compile(r"^(\d{2}):([0-5]\d):([0-5]\d)$")
_DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
DASHES = "\u2013\u2014\u2212"


def parse_duration(value: str | None) -> int | None:
    if value is None:
        return None
    text = value.strip()
    if text in ("", "-") or any(c in text for c in DASHES):
        return None
    m = _DUR_RE.match(text)
    if not m or not any(g is not None for g in m.groups()):
        raise ValueError(f"unrecognised duration {value!r}")
    h, mi, s = (int(g) if g else 0 for g in m.groups())
    if mi >= 60 or s >= 60:
        raise ValueError(f"duration out of range {value!r}")
    return h * 3600 + mi * 60 + s


def format_duration(seconds: int | None) -> str:
    if seconds is None:
        return "—"
    seconds = int(seconds)
    sign = "-" if seconds < 0 else ""
    seconds = abs(seconds)
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    parts: list[str] = []
    if h:
        parts.append(f"{h}h")
    if m or h:
        parts.append(f"{m:02d}m" if h else f"{m}m")
    parts.append(f"{s:02d}s" if (h or m) else f"{s}s")
    return sign + " ".join(parts)


def parse_hms(value: str) -> int:
    m = _HMS_RE.match(value.strip())
    if not m:
        raise ValueError(f"invalid time {value!r}, expected HH:MM:SS")
    h, mi, s = (int(g) for g in m.groups())
    if h > 23:
        raise ValueError("hour out of range (00-23)")
    return h * 3600 + mi * 60 + s


def format_hms(seconds: int) -> str:
    seconds = int(seconds) % 86400
    h, rem = divmod(seconds, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


def parse_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(f"invalid date {value!r}, expected YYYY-MM-DD") from exc


def day_name(d: date) -> str:
    return _DAYS[d.weekday()]


def month_bounds(year: int, month: int) -> tuple[date, date]:
    start = date(year, month, 1)
    end = (start.replace(day=28) + timedelta(days=4)).replace(day=1) - timedelta(days=1)
    return start, end


def period_bounds(period: str, anchor: date) -> tuple[date, date]:
    if period == "day":
        return anchor, anchor
    if period == "week":
        start = anchor - timedelta(days=anchor.weekday())
        return start, start + timedelta(days=6)
    if period == "month":
        return month_bounds(anchor.year, anchor.month)
    if period == "year":
        return date(anchor.year, 1, 1), date(anchor.year, 12, 31)
    raise ValueError("period must be day, week, month or year")


def quality_flags(
    floor_2: int | None,
    floor_1: int | None,
    combined: int | None,
    brk: int | None,
    span: int | None,
) -> list[str]:
    flags: list[str] = []
    if (
        floor_2 is not None
        and floor_1 is not None
        and combined is not None
        and combined != floor_2 + floor_1
    ):
        flags.append("COMBINED_FLOOR_MISMATCH")
    if combined is not None and brk is not None and span is not None and span != combined + brk:
        flags.append("SPAN_GAP")
    if combined is None and (floor_2 is not None or floor_1 is not None):
        flags.append("COMBINED_MISSING")
    return flags


def paise_to_rupees_str(amount_minor: int) -> str:
    sign = "-" if amount_minor < 0 else ""
    a = abs(int(amount_minor))
    return f"{sign}{a // 100}.{a % 100:02d}"


def rupees_str_to_paise(value: str) -> int:
    """Parse '1234.5' / '1234.50' / '1234' into integer paise without float arithmetic."""
    text = value.strip().replace(",", "")
    if not re.fullmatch(r"\d+(\.\d{1,2})?", text):
        raise ValueError("amount must be a positive number with up to 2 decimals")
    whole, _, frac = text.partition(".")
    return int(whole) * 100 + int((frac + "00")[:2])


def utc_now_hms() -> str:
    return datetime.now().strftime("%H:%M:%S")

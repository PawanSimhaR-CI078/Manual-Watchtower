"""Attendance intelligence: averages, surplus/deficit, leave simulation, exit time.

All arithmetic is integer seconds. Policy-dependent outcomes carry ``policy_status``
('provisional' until the owner confirms OPEN-1..10).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from app.utils import day_name, format_duration, format_hms, parse_hms

BASIS_ATTR = {"COMBINED_FLOOR": "combined_floor_seconds", "TOTAL_SPAN": "total_span_seconds"}


@dataclass(frozen=True)
class DayRow:
    log_date: str
    status_code: str
    combined_floor_seconds: int | None
    total_span_seconds: int | None
    break_outside_seconds: int | None


def measure(row: DayRow, basis: str) -> int | None:
    return getattr(row, BASIS_ATTR[basis])


def counted_days(
    rows: list[DayRow], basis: str, target: int, policy: dict[str, Any]
) -> tuple[list[tuple[DayRow, int]], list[dict[str, Any]]]:
    """Return ([(row, achieved_seconds)], excluded[{date, status, reason}]).

    Implements the provisional policy object; see documents/business_rules.md §3.
    """
    counted: list[tuple[DayRow, int]] = []
    excluded: list[dict[str, Any]] = []
    for row in sorted(rows, key=lambda r: r.log_date):
        code = row.status_code
        value = measure(row, basis)

        def skip(reason: str) -> None:
            excluded.append({"date": row.log_date, "status": code, "reason": reason})

        if code == "ATTENDANCE":
            if value is None:
                if policy["missing_measure_as_zero"]:
                    counted.append((row, 0))
                else:
                    skip("missing measure")
            else:
                counted.append((row, value))
        elif code == "MISSING_PUNCH":
            if policy["count_missing_as_zero"]:
                counted.append((row, value or 0))
            else:
                skip("missing punch")
        elif code == "PAID_LEAVE":
            if policy["credit_paid_leave"] and policy["paid_leave_in_denominator"]:
                counted.append((row, target))
            elif policy["credit_paid_leave"]:
                # credited but excluded from denominator: neutral, report as excluded
                skip("paid leave credited (excluded)")
            else:
                skip("paid leave")
        elif code == "WEEKLY_OFF":
            if policy["exclude_weekly_off"]:
                skip("weekly off")
            else:
                counted.append((row, 0))
        elif code in ("HOLIDAY", "HOLIDAY_WEEKLY_OFF"):
            if policy["exclude_holiday"] or row.log_date in policy.get("holiday_dates", []):
                skip("holiday")
            else:
                counted.append((row, 0))
        elif code == "NOT_LOGGED":
            if policy["count_missing_as_zero"]:
                counted.append((row, 0))
            else:
                skip("not logged")
        else:
            skip("unknown status")
    return counted, excluded


def summary(
    rows: list[DayRow],
    basis: str,
    target: int,
    policy: dict[str, Any],
    policy_status: str = "provisional",
) -> dict[str, Any]:
    counted, excluded = counted_days(rows, basis, target, policy)
    total = sum(v for _, v in counted)
    n = len(counted)
    avg = (total + n // 2) // n if n else None
    if policy["surplus_definition"] == "avg_gap_days":
        surplus = (avg - target) * n if avg is not None else None
    else:
        surplus = total - n * target
    return {
        "basis": basis,
        "target_seconds": target,
        "target_display": format_duration(target),
        "total_seconds": total,
        "total_display": format_duration(total),
        "counted_days": n,
        "avg_seconds": avg,
        "avg_display": format_duration(avg) if avg is not None else "—",
        "avg_delta_seconds": (avg - target) if avg is not None else None,
        "surplus_deficit_seconds": surplus,
        "surplus_deficit_display": format_duration(surplus) if surplus is not None else "—",
        "is_surplus": (surplus >= 0) if surplus is not None else None,
        "excluded": excluded,
        "policy_used": policy,
        "policy_status": policy_status,
    }


def series(
    rows: list[DayRow],
    basis: str,
    target: int,
    policy: dict[str, Any],
    policy_status: str = "provisional",
) -> dict[str, Any]:
    counted, _ = counted_days(rows, basis, target, policy)
    achieved = {r.log_date: v for r, v in counted}
    status_dist: dict[str, int] = {}
    points = []
    for r in sorted(rows, key=lambda x: x.log_date):
        status_dist[r.status_code] = status_dist.get(r.status_code, 0) + 1
        val = achieved.get(r.log_date)
        points.append(
            {
                "date": r.log_date,
                "day": day_name(date.fromisoformat(r.log_date)),
                "status": r.status_code,
                "achieved_seconds": val,
                "combined_floor_seconds": r.combined_floor_seconds,
                "total_span_seconds": r.total_span_seconds,
                "break_outside_seconds": r.break_outside_seconds,
                "counted": val is not None,
                "surplus_deficit_seconds": (val - target) if val is not None else None,
            }
        )
    return {
        "target_seconds": target,
        "points": points,
        "status_distribution": status_dist,
        "policy_status": policy_status,
    }


def remaining_working_days(month_end: date, today: date, policy: dict[str, Any]) -> int:
    offs = set(policy.get("weekly_off_days", [5, 6]))
    holidays = set(policy.get("holiday_dates", []))
    cursor = today + timedelta(days=1)
    count = 0
    while cursor <= month_end:
        if cursor.weekday() not in offs and cursor.isoformat() not in holidays:
            count += 1
        cursor += timedelta(days=1)
    return count


def leave_simulation(
    rows: list[DayRow],
    basis: str,
    target: int,
    policy: dict[str, Any],
    policy_status: str,
    month_end: date,
    today: date,
    leave_days: int,
) -> dict[str, Any]:
    """Simulate ``leave_days`` paid leaves among remaining working days of the month."""
    counted, _ = counted_days(rows, basis, target, policy)
    total = sum(v for _, v in counted)
    n = len(counted)
    rem = remaining_working_days(month_end, today, policy)
    rem_after = max(rem - leave_days, 0)
    assumptions = [
        "Provisional policy object applied (OPEN-1..10 unresolved).",
        "Remaining working days assume target hours are worked on each day.",
    ]
    # Required daily duration to finish the month at target average.
    required: int | None
    if rem_after > 0:
        required = max(0, math.ceil((target * (n + rem_after) - total) / rem_after))
    else:
        required = None
    # Projected average if remaining days achieve target and leave days are removed.
    projected_num = total + rem_after * target
    projected_den = n + rem_after
    projected_avg = (projected_num + projected_den // 2) // projected_den if projected_den else None
    surplus_after = projected_num - projected_den * target if projected_den else None
    # Max k such that projected avg >= target
    max_leave = 0
    for k in range(rem, -1, -1):
        r = rem - k
        num = total + r * target
        den = n + r
        if den == 0 or num >= target * den:
            max_leave = k
            break
    return {
        "basis": basis,
        "target_seconds": target,
        "current_total_seconds": total,
        "counted_days": n,
        "current_avg_seconds": (total + n // 2) // n if n else None,
        "remaining_working_days": rem,
        "leave_days": leave_days,
        "remaining_after_leave": rem_after,
        "required_daily_seconds": required,
        "required_daily_display": format_duration(required) if required is not None else "—",
        "projected_avg_seconds": projected_avg,
        "projected_avg_display": format_duration(projected_avg)
        if projected_avg is not None
        else "—",
        "surplus_deficit_after_seconds": surplus_after,
        "max_leave_possible": max_leave,
        "assumptions": assumptions,
        "policy_status": policy_status,
        "policy_used": policy,
    }


def exit_time(check_in: str, target_seconds: int, break_seconds: int, basis: str) -> dict[str, Any]:
    start = parse_hms(check_in)
    if target_seconds < 0:
        raise ValueError("target duration must be zero or positive")
    if break_seconds < 0:
        raise ValueError("break duration must be zero or positive")
    raw = start + target_seconds + break_seconds
    crosses = raw >= 86400
    exit_hms = format_hms(raw)
    return {
        "check_in": format_hms(start),
        "target_seconds": target_seconds,
        "break_seconds": break_seconds,
        "basis": basis,
        "exit_time": exit_hms,
        "crosses_midnight": crosses,
        "explanation": [
            f"Check-in {format_hms(start)}",
            f"+ target {format_duration(target_seconds)} ({basis})",
            f"+ break {format_duration(break_seconds)}",
            f"= exit {exit_hms}" + (" (next day)" if crosses else ""),
        ],
    }

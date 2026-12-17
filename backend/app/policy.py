"""Leave / average policy object (OPEN-1..10 in documents/decisions/0003-...).

Provisional defaults only. Never treat them as final; responses expose ``policy_status``.
"""

from __future__ import annotations

import json
from typing import Any

from app.models import User

DEFAULT_POLICY: dict[str, Any] = {
    "credit_paid_leave": False,  # OPEN-1
    "paid_leave_in_denominator": False,  # OPEN-2
    "exclude_weekly_off": True,  # OPEN-3
    "exclude_holiday": True,  # OPEN-4
    "surplus_definition": "sum_daily",  # OPEN-5: sum_daily | avg_gap_days
    "count_missing_as_zero": False,  # OPEN-6
    "missing_measure_as_zero": False,  # OPEN-7
    "max_leave_rule": "avg_ge_target",  # OPEN-8
    "projection_mode": "counted_plus_remaining",  # OPEN-9
    "weekly_off_days": [5, 6],  # OPEN-10 (Mon=0 .. Sun=6)
    "holiday_dates": [],
}

# 7h 00m … 12h 00m in 15-minute steps (flexible daily target).
VALID_TARGETS = tuple(range(25200, 43201, 900))
VALID_BASES = ("COMBINED_FLOOR", "TOTAL_SPAN")


def get_policy(user: User | None) -> tuple[dict[str, Any], str]:
    """Return (policy, status) where status is 'provisional' or 'confirmed'."""
    if user is None or not user.leave_policy_json:
        return dict(DEFAULT_POLICY), "provisional"
    try:
        stored = json.loads(user.leave_policy_json)
    except json.JSONDecodeError:
        return dict(DEFAULT_POLICY), "provisional"
    merged = dict(DEFAULT_POLICY)
    merged.update(stored)
    status = "confirmed" if stored.get("confirmed") else "provisional"
    return merged, status

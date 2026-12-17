"""JSON serializers shared by routers."""

from __future__ import annotations

import json
from typing import Any

from app.models import AttendanceLog, AttendancePunch, AttendanceStatus
from app.utils import format_duration, quality_flags


def status_dict(s: AttendanceStatus) -> dict[str, Any]:
    return {
        "status_id": s.status_id,
        "status_code": s.status_code,
        "display_label": s.display_label,
        "counts_as_working_day": bool(s.counts_as_working_day),
        "average_policy": s.average_policy,
        "sort_order": s.sort_order,
        "badge_bg_hex": s.badge_bg_hex,
        "badge_text_hex": s.badge_text_hex,
    }


def flags_for(a: AttendanceLog) -> list[str]:
    stored: list[str] = []
    if a.data_quality_flags:
        try:
            stored = list(json.loads(a.data_quality_flags))
        except json.JSONDecodeError:
            stored = []
    computed = quality_flags(
        a.floor_2_seconds,
        a.floor_1_seconds,
        a.combined_floor_seconds,
        a.break_outside_seconds,
        a.total_span_seconds,
    )
    return sorted(set(stored) | set(computed))


def attendance_dict(a: AttendanceLog, status: AttendanceStatus) -> dict[str, Any]:
    return {
        "attendance_id": a.attendance_id,
        "log_date": a.log_date,
        "day_of_week": a.day_of_week,
        "status": status_dict(status),
        "floor_2_seconds": a.floor_2_seconds,
        "floor_1_seconds": a.floor_1_seconds,
        "combined_floor_seconds": a.combined_floor_seconds,
        "break_outside_seconds": a.break_outside_seconds,
        "total_span_seconds": a.total_span_seconds,
        "floor_2_display": format_duration(a.floor_2_seconds),
        "floor_1_display": format_duration(a.floor_1_seconds),
        "combined_floor_display": format_duration(a.combined_floor_seconds),
        "break_outside_display": format_duration(a.break_outside_seconds),
        "total_span_display": format_duration(a.total_span_seconds),
        "first_check_in": a.first_check_in,
        "last_check_out": a.last_check_out,
        "remarks": a.remarks,
        "source_kind": a.source_kind,
        "flags": flags_for(a),
    }


def punch_dict(p: AttendancePunch) -> dict[str, Any]:
    return {
        "punch_id": p.punch_id,
        "attendance_id": p.attendance_id,
        "zone_name": p.zone_name,
        "segment_type": p.segment_type,
        "punch_in_time": p.punch_in_time,
        "punch_out_time": p.punch_out_time,
        "is_missing_punch": bool(p.is_missing_punch),
    }


def expense_dict(e: Any) -> dict[str, Any]:
    return {
        "expense_id": e.expense_id,
        "expense_date": e.expense_date,
        "category_id": e.category_id,
        "category_name": e.category.category_name,
        "category_type": e.category.category_type,
        "category_color_hex": e.category.color_hex,
        "payment_method_id": e.payment_method_id,
        "payment_method_name": e.payment_method.method_name,
        "title": e.title,
        "amount_minor": e.amount_minor,
        "currency_code": e.currency_code,
        "notes": e.notes,
    }

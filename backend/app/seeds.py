"""Seed reference data (statuses, categories, payment methods). Idempotent by unique key."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AttendanceStatus, ExpenseCategory, PaymentMethod

STATUS_SEEDS = [
    # code, label, working_day, average_policy, bg, text
    ("ATTENDANCE", "Attendance", 1, "INCLUDE", "#DCFCE7", "#166534"),
    ("WEEKLY_OFF", "Weekly off", 0, "EXCLUDE", "#E2E8F0", "#334155"),
    ("PAID_LEAVE", "Paid leave", 0, "EXCLUDE", "#DBEAFE", "#1E40AF"),
    ("HOLIDAY", "Holiday", 0, "EXCLUDE", "#FEF3C7", "#92400E"),
    ("HOLIDAY_WEEKLY_OFF", "Holiday + weekly off", 0, "EXCLUDE", "#FDE68A", "#78350F"),
    ("MISSING_PUNCH", "Attendance – missing punch", 1, "EXCLUDE", "#FFEDD5", "#9A3412"),
    ("NOT_LOGGED", "Not logged", 0, "EXCLUDE", "#F1F5F9", "#64748B"),
]

CATEGORY_SEEDS = [
    ("Food and Dining", "NEED", "#F97316"),
    ("Commute and Fuel", "NEED", "#0EA5E9"),
    ("Rent and Utilities", "NEED", "#6366F1"),
    ("Shopping", "WANT", "#EC4899"),
    ("Health", "NEED", "#14B8A6"),
    ("Entertainment", "WANT", "#A855F7"),
    ("Investments", "SAVINGS_INVESTMENT", "#22C55E"),
    ("Other", "WANT", "#64748B"),
]

PAYMENT_METHOD_SEEDS = ["UPI", "Credit Card", "Debit Card", "Cash", "Net Banking", "Other"]


def seed_reference_data(session: Session) -> None:
    existing = set(session.scalars(select(AttendanceStatus.status_code)).all())
    for i, (code, label, working, policy, bg, text) in enumerate(STATUS_SEEDS):
        if code not in existing:
            session.add(
                AttendanceStatus(
                    status_code=code,
                    display_label=label,
                    counts_as_working_day=working,
                    average_policy=policy,
                    sort_order=i,
                    badge_bg_hex=bg,
                    badge_text_hex=text,
                )
            )
    existing_cats = set(session.scalars(select(ExpenseCategory.category_name)).all())
    for name, ctype, colour in CATEGORY_SEEDS:
        if name not in existing_cats:
            session.add(ExpenseCategory(category_name=name, category_type=ctype, color_hex=colour))
    existing_pm = set(session.scalars(select(PaymentMethod.method_name)).all())
    for name in PAYMENT_METHOD_SEEDS:
        if name not in existing_pm:
            session.add(PaymentMethod(method_name=name))
    session.commit()

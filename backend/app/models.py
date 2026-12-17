"""SQLAlchemy 2.0 ORM models. See documents/schema.md."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utcnow() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


class Base(DeclarativeBase):
    pass


class AuditMixin:
    created_by: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False, default=utcnow)
    updated_by: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[str] = mapped_column(Text, nullable=False, default=utcnow, onupdate=utcnow)
    reserved_col_1: Mapped[str | None] = mapped_column(Text, nullable=True)
    reserved_col_2: Mapped[str | None] = mapped_column(Text, nullable=True)


class User(AuditMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("length(username) BETWEEN 3 AND 32", name="ck_users_username_len"),
        CheckConstraint(
            "target_daily_seconds BETWEEN 25200 AND 43200 AND target_daily_seconds % 900 = 0",
            name="ck_users_target",
        ),
        CheckConstraint(
            "calculation_basis IN ('COMBINED_FLOOR','TOTAL_SPAN')", name="ck_users_basis"
        ),
        CheckConstraint("theme IN ('light','dark','system')", name="ck_users_theme"),
        CheckConstraint("account_status IN ('ACTIVE','DISABLED')", name="ck_users_status"),
    )
    user_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    target_daily_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=34200)
    # Company expectation (informational): e.g. 9h/day within a 09:00–18:00 window.
    company_expected_daily_seconds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=32400
    )
    work_window_start: Mapped[str] = mapped_column(String(5), nullable=False, default="09:00")
    work_window_end: Mapped[str] = mapped_column(String(5), nullable=False, default="18:00")
    calculation_basis: Mapped[str] = mapped_column(
        String(20), nullable=False, default="COMBINED_FLOOR"
    )
    default_currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    theme: Mapped[str] = mapped_column(String(10), nullable=False, default="system")
    leave_policy_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    account_status: Mapped[str] = mapped_column(String(10), nullable=False, default="ACTIVE")
    password_changed_at: Mapped[str | None] = mapped_column(Text, nullable=True)


class WorkYear(AuditMixin, Base):
    __tablename__ = "work_years"
    year_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    calendar_year: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    sheet_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class AttendanceStatus(AuditMixin, Base):
    __tablename__ = "attendance_statuses"
    status_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    status_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    display_label: Mapped[str] = mapped_column(String(64), nullable=False)
    counts_as_working_day: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    average_policy: Mapped[str] = mapped_column(String(20), nullable=False, default="EXCLUDE")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    badge_bg_hex: Mapped[str] = mapped_column(String(7), nullable=False, default="#E2E8F0")
    badge_text_hex: Mapped[str] = mapped_column(String(7), nullable=False, default="#0F172A")


class ImportBatch(AuditMixin, Base):
    __tablename__ = "import_batches"
    import_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_filename: Mapped[str] = mapped_column(Text, nullable=False)
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    source_kind: Mapped[str] = mapped_column(
        String(20), nullable=False, default="HISTORICAL_LOADER"
    )
    import_started_at: Mapped[str] = mapped_column(Text, nullable=False)
    import_completed_at: Mapped[str | None] = mapped_column(Text, nullable=True)
    import_status: Mapped[str] = mapped_column(String(16), nullable=False)
    total_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    inserted_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    skipped_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    __table_args__ = (Index("ix_import_batches_file_hash", "file_hash"),)


class AttendanceLog(AuditMixin, Base):
    __tablename__ = "attendance_logs"
    __table_args__ = (
        CheckConstraint(
            "log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'", name="ck_att_date"
        ),
        *[
            CheckConstraint(f"{c} IS NULL OR {c} >= 0", name=f"ck_att_{c}")
            for c in (
                "floor_2_seconds",
                "floor_1_seconds",
                "combined_floor_seconds",
                "break_outside_seconds",
                "total_span_seconds",
            )
        ],
        Index("ix_attendance_logs_status_id", "status_id"),
        Index("ix_attendance_logs_year_id", "year_id"),
    )
    attendance_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    year_id: Mapped[int] = mapped_column(ForeignKey("work_years.year_id"), nullable=False)
    log_date: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)
    day_of_week: Mapped[str | None] = mapped_column(String(3), nullable=True)
    status_id: Mapped[int] = mapped_column(
        ForeignKey("attendance_statuses.status_id"), nullable=False
    )
    floor_2_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    floor_1_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    combined_floor_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    break_outside_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_span_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    first_check_in: Mapped[str | None] = mapped_column(String(8), nullable=True)
    last_check_out: Mapped[str | None] = mapped_column(String(8), nullable=True)
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_kind: Mapped[str] = mapped_column(String(12), nullable=False, default="MANUAL")
    source_batch_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    data_quality_flags: Mapped[str | None] = mapped_column(Text, nullable=True)


class AttendancePunch(AuditMixin, Base):
    __tablename__ = "attendance_punches"
    __table_args__ = (
        CheckConstraint(
            "segment_type IN ('FLOOR_2','FLOOR_1','BREAK_OUTSIDE','OTHER')", name="ck_punch_segment"
        ),
        CheckConstraint(
            "punch_in_time IS NOT NULL OR punch_out_time IS NOT NULL OR is_missing_punch = 1",
            name="ck_punch_has_time",
        ),
        Index("ix_attendance_punches_attendance_id", "attendance_id"),
    )
    punch_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    attendance_id: Mapped[int] = mapped_column(
        ForeignKey("attendance_logs.attendance_id", ondelete="CASCADE"), nullable=False
    )
    zone_name: Mapped[str | None] = mapped_column(String(40), nullable=True)
    segment_type: Mapped[str] = mapped_column(String(16), nullable=False)
    punch_in_time: Mapped[str | None] = mapped_column(String(8), nullable=True)
    punch_out_time: Mapped[str | None] = mapped_column(String(8), nullable=True)
    is_missing_punch: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class ExpenseCategory(AuditMixin, Base):
    __tablename__ = "expense_categories"
    __table_args__ = (
        CheckConstraint(
            "category_type IN ('NEED','WANT','SAVINGS_INVESTMENT')", name="ck_cat_type"
        ),
        CheckConstraint(
            "default_monthly_budget_minor IS NULL OR default_monthly_budget_minor >= 0",
            name="ck_cat_budget",
        ),
    )
    category_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    category_name: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    category_type: Mapped[str] = mapped_column(String(20), nullable=False, default="WANT")
    default_monthly_budget_minor: Mapped[int | None] = mapped_column(Integer, nullable=True)
    color_hex: Mapped[str] = mapped_column(String(7), nullable=False, default="#64748B")
    is_active: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class PaymentMethod(AuditMixin, Base):
    __tablename__ = "payment_methods"
    payment_method_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    method_name: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    is_active: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class Expense(AuditMixin, Base):
    __tablename__ = "expenses"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="ck_exp_amount"),
        CheckConstraint(
            "expense_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'", name="ck_exp_date"
        ),
        Index("ix_expenses_expense_date", "expense_date"),
        Index("ix_expenses_category_id", "category_id"),
        Index("ix_expenses_payment_method_id", "payment_method_id"),
    )
    expense_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    expense_date: Mapped[str] = mapped_column(String(10), nullable=False)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("expense_categories.category_id"), nullable=False
    )
    payment_method_id: Mapped[int] = mapped_column(
        ForeignKey("payment_methods.payment_method_id"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency_code: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    category: Mapped[ExpenseCategory] = relationship(lazy="joined")
    payment_method: Mapped[PaymentMethod] = relationship(lazy="joined")


class CalendarEvent(AuditMixin, Base):
    __tablename__ = "calendar_events"
    __table_args__ = (
        CheckConstraint(
            "event_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'", name="ck_event_date"
        ),
        Index("ix_calendar_events_event_date", "event_date"),
    )
    event_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_date: Mapped[str] = mapped_column(String(10), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    event_time: Mapped[str | None] = mapped_column(String(5), nullable=True)  # HH:MM
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class CategoryBudget(AuditMixin, Base):
    __tablename__ = "category_budgets"
    __table_args__ = (
        UniqueConstraint("category_id", "budget_year", "budget_month", name="uq_budget_period"),
        CheckConstraint("budget_month BETWEEN 1 AND 12", name="ck_budget_month"),
        CheckConstraint("budget_amount_minor >= 0", name="ck_budget_amount"),
        Index("ix_category_budgets_period", "budget_year", "budget_month"),
    )
    budget_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("expense_categories.category_id", ondelete="CASCADE"), nullable=False
    )
    budget_year: Mapped[int] = mapped_column(Integer, nullable=False)
    budget_month: Mapped[int] = mapped_column(Integer, nullable=False)
    budget_amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency_code: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")

"""Expenses, categories, payment methods, budgets and analytics (integer minor units)."""

from __future__ import annotations

import calendar as pycal
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import (
    AttendanceLog,
    AttendanceStatus,
    CategoryBudget,
    Expense,
    ExpenseCategory,
    PaymentMethod,
    User,
)
from app.security import get_current_user, require_csrf
from app.serializers import expense_dict
from app.utils import month_bounds, parse_date

router = APIRouter(tags=["expenses"])
CAT_TYPES = ("NEED", "WANT", "SAVINGS_INVESTMENT")


class CategoryIn(BaseModel):
    category_name: str = Field(min_length=1, max_length=60)
    category_type: str = "WANT"
    default_monthly_budget_minor: int | None = Field(default=None, ge=0)
    color_hex: str = "#64748B"

    @field_validator("category_type")
    @classmethod
    def _type(cls, v: str) -> str:
        if v not in CAT_TYPES:
            raise ValueError("category_type must be NEED, WANT or SAVINGS_INVESTMENT")
        return v


class PaymentMethodIn(BaseModel):
    method_name: str = Field(min_length=1, max_length=40)


class ExpenseIn(BaseModel):
    expense_date: str
    category_id: int
    payment_method_id: int
    title: str = Field(min_length=1, max_length=120)
    amount_minor: int = Field(gt=0)
    currency_code: str = "INR"
    notes: str | None = None

    @field_validator("expense_date")
    @classmethod
    def _date(cls, v: str) -> str:
        return parse_date(v).isoformat()

    @field_validator("currency_code")
    @classmethod
    def _cur(cls, v: str) -> str:
        code = v.strip().upper()
        if len(code) != 3 or not code.isalpha():
            raise ValueError("currency_code must be 3 letters")
        return code


class BudgetIn(BaseModel):
    category_id: int
    budget_year: int = Field(ge=2000, le=2100)
    budget_month: int = Field(ge=1, le=12)
    budget_amount_minor: int = Field(ge=0)
    currency_code: str = "INR"


# --- categories -------------------------------------------------------------


@router.get("/categories")
def list_categories(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(select(ExpenseCategory).order_by(ExpenseCategory.category_id)).all()
    return [
        {
            "category_id": c.category_id,
            "category_name": c.category_name,
            "category_type": c.category_type,
            "default_monthly_budget_minor": c.default_monthly_budget_minor,
            "color_hex": c.color_hex,
            "is_active": bool(c.is_active),
        }
        for c in rows
    ]


@router.post("/categories", status_code=201)
def create_category(
    body: CategoryIn, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> dict[str, Any]:
    if db.scalars(
        select(ExpenseCategory).where(ExpenseCategory.category_name == body.category_name)
    ).first():
        raise HTTPException(409, detail="Category already exists")
    c = ExpenseCategory(**body.model_dump(), created_by=user.user_id, updated_by=user.user_id)
    db.add(c)
    db.commit()
    db.refresh(c)
    return {"category_id": c.category_id, **body.model_dump(), "is_active": True}


@router.patch("/categories/{category_id}")
def patch_category(
    category_id: int,
    body: CategoryIn,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    c = db.get(ExpenseCategory, category_id)
    if c is None:
        raise HTTPException(404, detail="Category not found")
    for k, v in body.model_dump().items():
        setattr(c, k, v)
    c.updated_by = user.user_id
    db.commit()
    return {"category_id": c.category_id, **body.model_dump(), "is_active": bool(c.is_active)}


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(
    category_id: int, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> None:
    c = db.get(ExpenseCategory, category_id)
    if c is None:
        raise HTTPException(404, detail="Category not found")
    used = (
        db.scalar(
            select(func.count()).select_from(Expense).where(Expense.category_id == category_id)
        )
        or 0
    )
    if used:
        raise HTTPException(409, detail="Category has expenses; deactivate or reassign instead")
    db.delete(c)
    db.commit()


# --- payment methods --------------------------------------------------------


@router.get("/payment-methods")
def list_methods(
    _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = db.scalars(select(PaymentMethod).order_by(PaymentMethod.payment_method_id)).all()
    return [
        {
            "payment_method_id": m.payment_method_id,
            "method_name": m.method_name,
            "is_active": bool(m.is_active),
        }
        for m in rows
    ]


@router.post("/payment-methods", status_code=201)
def create_method(
    body: PaymentMethodIn, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> dict[str, Any]:
    if db.scalars(
        select(PaymentMethod).where(PaymentMethod.method_name == body.method_name)
    ).first():
        raise HTTPException(409, detail="Payment method already exists")
    m = PaymentMethod(
        method_name=body.method_name, created_by=user.user_id, updated_by=user.user_id
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return {
        "payment_method_id": m.payment_method_id,
        "method_name": m.method_name,
        "is_active": True,
    }


@router.delete("/payment-methods/{method_id}", status_code=204)
def delete_method(
    method_id: int, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> None:
    m = db.get(PaymentMethod, method_id)
    if m is None:
        raise HTTPException(404, detail="Payment method not found")
    used = (
        db.scalar(
            select(func.count()).select_from(Expense).where(Expense.payment_method_id == method_id)
        )
        or 0
    )
    if used:
        raise HTTPException(409, detail="Payment method has expenses; cannot delete")
    db.delete(m)
    db.commit()


# --- expenses ---------------------------------------------------------------


def _expense_base():  # type: ignore[no-untyped-def]
    return select(Expense).options(
        selectinload(Expense.category), selectinload(Expense.payment_method)
    )


@router.get("/expenses")
def list_expenses(
    from_: str | None = Query(None, alias="from"),
    to: str | None = None,
    category_id: int | None = None,
    category_type: str | None = None,
    payment_method_id: int | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = _expense_base().join(ExpenseCategory, Expense.category_id == ExpenseCategory.category_id)
    if from_:
        stmt = stmt.where(Expense.expense_date >= parse_date(from_).isoformat())
    if to:
        stmt = stmt.where(Expense.expense_date <= parse_date(to).isoformat())
    if category_id:
        stmt = stmt.where(Expense.category_id == category_id)
    if category_type:
        stmt = stmt.where(ExpenseCategory.category_type == category_type)
    if payment_method_id:
        stmt = stmt.where(Expense.payment_method_id == payment_method_id)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Expense.title.ilike(like), Expense.notes.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.scalars(
        stmt.order_by(Expense.expense_date.desc(), Expense.expense_id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [expense_dict(e) for e in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("/expenses", status_code=201)
def create_expense(
    body: ExpenseIn, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> dict[str, Any]:
    if db.get(ExpenseCategory, body.category_id) is None:
        raise HTTPException(422, detail="Unknown category")
    if db.get(PaymentMethod, body.payment_method_id) is None:
        raise HTTPException(422, detail="Unknown payment method")
    e = Expense(**body.model_dump(), created_by=user.user_id, updated_by=user.user_id)
    db.add(e)
    db.commit()
    e = db.scalars(_expense_base().where(Expense.expense_id == e.expense_id)).one()
    return expense_dict(e)


@router.get("/expenses/{expense_id:int}")
def get_expense(
    expense_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    e = db.scalars(_expense_base().where(Expense.expense_id == expense_id)).first()
    if e is None:
        raise HTTPException(404, detail="Expense not found")
    return expense_dict(e)


@router.patch("/expenses/{expense_id:int}")
def patch_expense(
    expense_id: int,
    body: ExpenseIn,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    e = db.get(Expense, expense_id)
    if e is None:
        raise HTTPException(404, detail="Expense not found")
    if db.get(ExpenseCategory, body.category_id) is None:
        raise HTTPException(422, detail="Unknown category")
    if db.get(PaymentMethod, body.payment_method_id) is None:
        raise HTTPException(422, detail="Unknown payment method")
    for k, v in body.model_dump().items():
        setattr(e, k, v)
    e.updated_by = user.user_id
    db.commit()
    e = db.scalars(_expense_base().where(Expense.expense_id == expense_id)).one()
    return expense_dict(e)


@router.delete("/expenses/{expense_id:int}", status_code=204)
def delete_expense(
    expense_id: int,
    confirm: bool = False,
    user: User = Depends(require_csrf),
    db: Session = Depends(get_db),
) -> None:
    if not confirm:
        raise HTTPException(422, detail="confirm=true is required to delete")
    e = db.get(Expense, expense_id)
    if e is None:
        raise HTTPException(404, detail="Expense not found")
    db.delete(e)
    db.commit()


# --- budgets ----------------------------------------------------------------


def _budget_rows(db: Session, year: int, month: int) -> list[dict[str, Any]]:
    budgets = db.execute(
        select(CategoryBudget, ExpenseCategory)
        .join(ExpenseCategory, CategoryBudget.category_id == ExpenseCategory.category_id)
        .where(CategoryBudget.budget_year == year, CategoryBudget.budget_month == month)
    ).all()
    spent_rows = db.execute(
        select(Expense.category_id, ExpenseCategory.category_type, func.sum(Expense.amount_minor))
        .join(ExpenseCategory, Expense.category_id == ExpenseCategory.category_id)
        .where(
            Expense.expense_date >= date(year, month, 1).isoformat(),
            Expense.expense_date <= month_bounds(year, month)[1].isoformat(),
        )
        .group_by(Expense.category_id, ExpenseCategory.category_type)
    ).all()
    spent = {
        cid: int(total or 0) for cid, ctype, total in spent_rows if ctype != "SAVINGS_INVESTMENT"
    }
    out = []
    for b, c in budgets:
        s = spent.get(c.category_id, 0)
        remaining = b.budget_amount_minor - s
        out.append(
            {
                "budget_id": b.budget_id,
                "category_id": c.category_id,
                "category_name": c.category_name,
                "category_type": c.category_type,
                "color_hex": c.color_hex,
                "budget_year": b.budget_year,
                "budget_month": b.budget_month,
                "budget_amount_minor": b.budget_amount_minor,
                "currency_code": b.currency_code,
                "spent_minor": s,
                "remaining_minor": remaining,
                "over_budget": remaining < 0,
            }
        )
    return out


@router.get("/budgets")
def get_budgets(
    year: int = Query(ge=2000, le=2100),
    month: int = Query(ge=1, le=12),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rows = _budget_rows(db, year, month)
    today = date.today()
    elapsed = (
        today.day
        if (today.year, today.month) == (year, month)
        else calendar_month_days(year, month)
    )
    days_in_month = calendar_month_days(year, month)
    for r in rows:
        r["projected_month_end_minor"] = (
            (r["spent_minor"] * days_in_month * 2 + elapsed) // (2 * elapsed) if elapsed else 0
        )
    return {
        "year": year,
        "month": month,
        "items": rows,
        "total_budget_minor": sum(r["budget_amount_minor"] for r in rows),
        "total_spent_minor": sum(r["spent_minor"] for r in rows),
    }


def calendar_month_days(year: int, month: int) -> int:
    return pycal.monthrange(year, month)[1]


@router.put("/budgets")
def upsert_budget(
    body: BudgetIn, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> dict[str, Any]:
    if db.get(ExpenseCategory, body.category_id) is None:
        raise HTTPException(422, detail="Unknown category")
    b = db.scalars(
        select(CategoryBudget).where(
            CategoryBudget.category_id == body.category_id,
            CategoryBudget.budget_year == body.budget_year,
            CategoryBudget.budget_month == body.budget_month,
        )
    ).first()
    if b is None:
        b = CategoryBudget(**body.model_dump(), created_by=user.user_id, updated_by=user.user_id)
        db.add(b)
    else:
        for k, v in body.model_dump().items():
            setattr(b, k, v)
        b.updated_by = user.user_id
    db.commit()
    db.refresh(b)
    return {
        "budget_id": b.budget_id,
        **{
            k: getattr(b, k)
            for k in (
                "category_id",
                "budget_year",
                "budget_month",
                "budget_amount_minor",
                "currency_code",
            )
        },
    }


@router.delete("/budgets/{budget_id}", status_code=204)
def delete_budget(
    budget_id: int, user: User = Depends(require_csrf), db: Session = Depends(get_db)
) -> None:
    b = db.get(CategoryBudget, budget_id)
    if b is None:
        raise HTTPException(404, detail="Budget not found")
    db.delete(b)
    db.commit()


# --- analytics --------------------------------------------------------------


@router.get("/expenses/analytics")
def expense_analytics(
    from_: str | None = Query(None, alias="from"),
    to: str | None = None,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(Expense, ExpenseCategory).join(
        ExpenseCategory, Expense.category_id == ExpenseCategory.category_id
    )
    if from_:
        stmt = stmt.where(Expense.expense_date >= parse_date(from_).isoformat())
    if to:
        stmt = stmt.where(Expense.expense_date <= parse_date(to).isoformat())
    rows = db.execute(stmt).all()
    by_category: dict[str, int] = {}
    by_type: dict[str, int] = {}
    by_method: dict[str, int] = {}
    by_day: dict[str, int] = {}
    by_month: dict[str, int] = {}
    by_category_name: dict[str, int] = {}
    att_status = dict(
        db.execute(
            select(AttendanceLog.log_date, AttendanceStatus.status_code).join(
                AttendanceStatus, AttendanceLog.status_id == AttendanceStatus.status_id
            )
        ).all()
    )
    working = set(
        db.scalars(
            select(AttendanceStatus.status_code).where(AttendanceStatus.counts_as_working_day == 1)
        ).all()
    )
    office = non_office = unknown = 0
    savings = 0
    for e, c in rows:
        amt = int(e.amount_minor)
        if c.category_type == "SAVINGS_INVESTMENT":
            savings += amt
        else:
            by_category[c.category_name] = by_category.get(c.category_name, 0) + amt
            by_type[c.category_type] = by_type.get(c.category_type, 0) + amt
            by_method[e.payment_method.method_name] = (
                by_method.get(e.payment_method.method_name, 0) + amt
            )
            by_day[e.expense_date] = by_day.get(e.expense_date, 0) + amt
            by_month[e.expense_date[:7]] = by_month.get(e.expense_date[:7], 0) + amt
            code = att_status.get(e.expense_date)
            if code in working:
                office += amt
            elif code is not None:
                non_office += amt
            else:
                unknown += amt
        by_category_name[c.category_name] = by_category_name.get(c.category_name, 0) + amt
    return {
        "total_consumption_minor": sum(by_category.values()),
        "savings_investment_minor": savings,
        "by_category": by_category,
        "by_category_including_savings": by_category_name,
        "by_type": by_type,
        "by_payment_method": by_method,
        "by_day": by_day,
        "by_month": by_month,
        "office_day_minor": office,
        "non_office_day_minor": non_office,
        "unknown_day_minor": unknown,
        "expense_count": len(rows),
    }

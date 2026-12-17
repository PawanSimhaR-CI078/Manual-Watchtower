"""Read-only SQLite Database Inspector (allow-listed metadata + filtered rows, no raw SQL)."""

from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text

from app.config import get_settings
from app.database import create_sqlite_engine
from app.models import Base, User
from app.security import get_current_user

router = APIRouter(prefix="/inspector", tags=["inspector"])
ALLOWED_TABLES = sorted(Base.metadata.tables.keys())
DENIED_COLUMNS = {"password_hash", "password_changed_at", "leave_policy_json"}
OPS = {"eq", "neq", "gt", "gte", "lt", "lte", "contains", "is_null", "not_null"}
_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _engine():  # type: ignore[no-untyped-def]
    return create_sqlite_engine(get_settings().db_file, immediate=False, readonly=True)


def _table(name: str) -> str:
    if name not in ALLOWED_TABLES:
        raise HTTPException(404, detail="Unknown table")
    return name


def _columns(conn, table: str) -> list[dict[str, Any]]:  # type: ignore[no-untyped-def]
    rows = conn.execute(text(f"PRAGMA table_info({table})")).all()
    return [
        {
            "name": r[1],
            "type": r[2],
            "notnull": bool(r[3]),
            "default": r[4],
            "pk": bool(r[5]),
            "sensitive": r[1] in DENIED_COLUMNS or r[1] == "password_hash",
        }
        for r in rows
    ]


@router.get("/tables")
def tables(_: User = Depends(get_current_user)) -> list[dict[str, Any]]:
    eng = _engine()
    try:
        with eng.connect() as conn:
            out = []
            for t in ALLOWED_TABLES:
                count = conn.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar_one()
                cols = _columns(conn, t)
                out.append({"table": t, "row_count": int(count), "column_count": len(cols)})
            return out
    finally:
        eng.dispose()


@router.get("/tables/{table}")
def table_detail(table: str, _: User = Depends(get_current_user)) -> dict[str, Any]:
    t = _table(table)
    eng = _engine()
    try:
        with eng.connect() as conn:
            columns = _columns(conn, t)
            visible = [c for c in columns if not c["sensitive"]]
            fks = [
                {"from": r[3], "to_table": r[2], "to_column": r[4]}
                for r in conn.execute(text(f"PRAGMA foreign_key_list({t})")).all()
            ]
            indexes = []
            for idx in conn.execute(text(f"PRAGMA index_list({t})")).all():
                cols = [r[2] for r in conn.execute(text(f"PRAGMA index_info('{idx[1]}')")).all()]
                indexes.append({"name": idx[1], "unique": bool(idx[2]), "columns": cols})
            triggers = [
                {"name": r[0], "sql": r[1]}
                for r in conn.execute(
                    text(
                        "SELECT name, sql FROM sqlite_master WHERE type='trigger' AND tbl_name=:t"
                    ),
                    {"t": t},
                ).all()
            ]
            constraints = [
                {"name": r[0], "sql": r[1]}
                for r in conn.execute(
                    text("SELECT name, sql FROM sqlite_master WHERE type='table' AND name=:t"),
                    {"t": t},
                ).all()
            ]
            return {
                "table": t,
                "columns": visible,
                "hidden_columns": [c["name"] for c in columns if c["sensitive"]],
                "foreign_keys": fks,
                "indexes": indexes,
                "triggers": triggers,
                "table_constraints_sql": constraints[0]["sql"] if constraints else None,
                "row_count": int(conn.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar_one()),
            }
    finally:
        eng.dispose()


@router.get("/tables/{table}/rows")
def table_rows(
    table: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    filter_col: str | None = None,
    filter_op: str | None = None,
    filter_value: str | None = None,
    _: User = Depends(get_current_user),
) -> dict[str, Any]:
    t = _table(table)
    eng = _engine()
    try:
        with eng.connect() as conn:
            cols = _columns(conn, t)
            visible = [c["name"] for c in cols if not c["sensitive"]]
            where = ""
            params: dict[str, Any] = {}
            if filter_col or filter_op or filter_value is not None:
                if filter_col not in visible:
                    raise HTTPException(422, detail="filter column not allowed")
                if filter_op not in OPS:
                    raise HTTPException(422, detail="filter operator not allowed")
                op = filter_op
                if op in ("is_null", "not_null"):
                    where = f" WHERE {filter_col} IS {'NULL' if op == 'is_null' else 'NOT NULL'}"
                else:
                    if filter_value is None:
                        raise HTTPException(422, detail="filter_value required")
                    if op == "contains":
                        where = f" WHERE CAST({filter_col} AS TEXT) LIKE :val"
                        params["val"] = f"%{filter_value}%"
                    else:
                        sqlop = {
                            "eq": "=",
                            "neq": "!=",
                            "gt": ">",
                            "gte": ">=",
                            "lt": "<",
                            "lte": "<=",
                        }[op]
                        where = f" WHERE {filter_col} {sqlop} :val"
                        params["val"] = filter_value
            total = conn.execute(text(f"SELECT COUNT(*) FROM {t}{where}"), params).scalar_one()
            col_sql = ", ".join(visible)
            rows = conn.execute(
                text(f"SELECT {col_sql} FROM {t}{where} LIMIT :limit OFFSET :offset"),
                {**params, "limit": page_size, "offset": (page - 1) * page_size},
            ).all()
            return {
                "table": t,
                "columns": visible,
                "items": [
                    dict(zip(visible, [None if v is None else str(v) for v in row], strict=True))
                    for row in rows
                ],
                "total": int(total),
                "page": page,
                "page_size": page_size,
            }
    finally:
        eng.dispose()

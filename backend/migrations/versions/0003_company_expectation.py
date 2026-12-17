"""Store company expectation: expected daily seconds and work window.

Revision ID: 0003_company_expectation
Revises: 0002_flexible_target
Create Date: 2026-12-17
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_company_expectation"
down_revision: str | None = "0002_flexible_target"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Plain ADD COLUMN (no table rebuild); API validates range/HH:MM.
    # Skip columns already present (tests create tables from current ORM metadata first).
    existing = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("users")}
    if "company_expected_daily_seconds" not in existing:
        op.add_column(
            "users",
            sa.Column(
                "company_expected_daily_seconds",
                sa.Integer(),
                nullable=False,
                server_default="32400",
            ),
        )
    if "work_window_start" not in existing:
        op.add_column(
            "users",
            sa.Column("work_window_start", sa.String(5), nullable=False, server_default="09:00"),
        )
    if "work_window_end" not in existing:
        op.add_column(
            "users",
            sa.Column("work_window_end", sa.String(5), nullable=False, server_default="18:00"),
        )


def downgrade() -> None:
    with op.batch_alter_table("users", recreate="always") as batch:
        batch.drop_column("work_window_end")
        batch.drop_column("work_window_start")
        batch.drop_column("company_expected_daily_seconds")

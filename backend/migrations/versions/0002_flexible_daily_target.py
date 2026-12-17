"""Widen daily target to 7h–12h in 15-minute steps.

Revision ID: 0002_flexible_target
Revises: 0001_initial
Create Date: 2026-12-17
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0002_flexible_target"
down_revision: str | None = "0001_initial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW_CHECK = "target_daily_seconds BETWEEN 25200 AND 43200 AND target_daily_seconds % 900 = 0"
OLD_CHECK = "target_daily_seconds IN (32400,34200,36000)"


def upgrade() -> None:
    with op.batch_alter_table("users", recreate="always") as batch:
        batch.drop_constraint("ck_users_target", type_="check")
        batch.create_check_constraint("ck_users_target", NEW_CHECK)


def downgrade() -> None:
    with op.batch_alter_table("users", recreate="always") as batch:
        batch.drop_constraint("ck_users_target", type_="check")
        batch.create_check_constraint("ck_users_target", OLD_CHECK)

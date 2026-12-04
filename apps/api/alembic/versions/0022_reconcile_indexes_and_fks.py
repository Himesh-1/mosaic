"""Reconcile missing indexes and foreign key constraints across PostgreSQL and SQLite.

Revision ID: 0022_reconcile_indexes_and_fks
Revises: 0021_memberships_role_tag
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0022_reconcile_indexes_and_fks"
down_revision: Union[str, None] = "0021_memberships_role_tag"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    # 1. Reconcile FK device_sessions.device_id -> devices.id (ondelete='SET NULL')
    ds_fks = inspector.get_foreign_keys("device_sessions")
    has_device_fk = any(
        fk.get("referred_table") == "devices" and fk.get("constrained_columns") == ["device_id"]
        for fk in ds_fks
    )
    if not has_device_fk:
        # Nullify any dangling device_id values before creating FK constraint
        op.execute(
            sa.text(
                "UPDATE device_sessions SET device_id = NULL "
                "WHERE device_id IS NOT NULL AND device_id NOT IN (SELECT id FROM devices)"
            )
        )
        with op.batch_alter_table("device_sessions") as batch_op:
            batch_op.create_foreign_key(
                "fk_device_sessions_device_id",
                "devices",
                ["device_id"],
                ["id"],
                ondelete="SET NULL",
            )

    # 2. Reconcile missing indexes defined in ORM models
    asset_indexes = {idx["name"] for idx in inspector.get_indexes("assets")}
    if "ix_assets_function_id" not in asset_indexes:
        op.create_index("ix_assets_function_id", "assets", ["function_id"])

    post_indexes = {idx["name"] for idx in inspector.get_indexes("posts")}
    if "ix_posts_feed_ranking" not in post_indexes:
        op.create_index("ix_posts_feed_ranking", "posts", ["visibility", "created_at"])

    report_indexes = {idx["name"] for idx in inspector.get_indexes("reports")}
    if "ix_reports_status_created" not in report_indexes:
        op.create_index("ix_reports_status_created", "reports", ["status", "created_at"])
    if "ix_reports_target_id" not in report_indexes:
        op.create_index("ix_reports_target_id", "reports", ["target_id"])


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    report_indexes = {idx["name"] for idx in inspector.get_indexes("reports")}
    if "ix_reports_target_id" in report_indexes:
        op.drop_index("ix_reports_target_id", table_name="reports")
    if "ix_reports_status_created" in report_indexes:
        op.drop_index("ix_reports_status_created", table_name="reports")

    post_indexes = {idx["name"] for idx in inspector.get_indexes("posts")}
    if "ix_posts_feed_ranking" in post_indexes:
        op.drop_index("ix_posts_feed_ranking", table_name="posts")

    asset_indexes = {idx["name"] for idx in inspector.get_indexes("assets")}
    if "ix_assets_function_id" in asset_indexes:
        op.drop_index("ix_assets_function_id", table_name="assets")

    ds_fks = inspector.get_foreign_keys("device_sessions")
    if any(fk.get("name") == "fk_device_sessions_device_id" for fk in ds_fks):
        with op.batch_alter_table("device_sessions") as batch_op:
            batch_op.drop_constraint("fk_device_sessions_device_id", type_="foreignkey")

"""0010_phase5_device_identity_and_retention

Revision ID: 0010_phase5_device_identity_and_retention
Revises: 0009_phase3_entity_versions
Create Date: 2026-10-10 20:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0010_phase5_device_identity_and_retention'
down_revision: Union[str, None] = '0009_phase3_entity_versions'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    tables = inspector.get_table_names()

    # 1. Create devices table if not exists
    if 'devices' not in tables:
        op.create_table(
            'devices',
            sa.Column('id', sa.String(length=36), primary_key=True),
            sa.Column('user_id', sa.String(length=36), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
            sa.Column('device_label', sa.String(length=255), nullable=True),
            sa.Column('client_type', sa.String(length=50), nullable=False, server_default='browser'),
            sa.Column('app_version', sa.String(length=50), nullable=True),
            sa.Column('status', sa.String(length=50), nullable=False, server_default='active'),
            sa.Column('registered_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('last_active_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index('ix_devices_user_id', 'devices', ['user_id'])

    # 2. Add device_id to device_sessions if not exists
    session_cols = [c['name'] for c in inspector.get_columns('device_sessions')]
    if 'device_id' not in session_cols:
        with op.batch_alter_table('device_sessions') as batch_op:
            batch_op.add_column(sa.Column('device_id', sa.String(length=36), nullable=True))
            batch_op.create_index('ix_device_sessions_device_id', ['device_id'])

    # 3. Add index on spaces.ends_at if not exists
    space_indexes = [ix['name'] for ix in inspector.get_indexes('spaces')]
    if 'ix_spaces_ends_at' not in space_indexes:
        with op.batch_alter_table('spaces') as batch_op:
            batch_op.create_index('ix_spaces_ends_at', ['ends_at'])


def downgrade() -> None:
    with op.batch_alter_table('spaces') as batch_op:
        batch_op.drop_index('ix_spaces_ends_at')

    with op.batch_alter_table('device_sessions') as batch_op:
        batch_op.drop_index('ix_device_sessions_device_id')
        batch_op.drop_column('device_id')

    op.drop_index('ix_devices_user_id', table_name='devices')
    op.drop_table('devices')

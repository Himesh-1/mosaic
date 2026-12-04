"""0009_phase3_entity_versions

Revision ID: 0009_phase3_entity_versions
Revises: 0008_phase1_core_completion
Create Date: 2026-10-10 14:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0009_phase3_entity_versions'
down_revision: Union[str, None] = '0008_phase1_core_completion'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add version column to artifacts
    with op.batch_alter_table('artifacts') as batch_op:
        batch_op.add_column(sa.Column('version', sa.Integer(), nullable=False, server_default='1'))

    # 2. Add version column to spaces
    with op.batch_alter_table('spaces') as batch_op:
        batch_op.add_column(sa.Column('version', sa.Integer(), nullable=False, server_default='1'))


def downgrade() -> None:
    with op.batch_alter_table('spaces') as batch_op:
        batch_op.drop_column('version')

    with op.batch_alter_table('artifacts') as batch_op:
        batch_op.drop_column('version')

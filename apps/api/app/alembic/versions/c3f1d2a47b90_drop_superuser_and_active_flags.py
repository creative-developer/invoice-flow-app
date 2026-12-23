"""Drop the superuser and active flags

Revision ID: c3f1d2a47b90
Revises: 8a1ee26044f4
Create Date: 2026-12-23 14:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c3f1d2a47b90'
down_revision = '8a1ee26044f4'
branch_labels = None
depends_on = None


def upgrade():
    op.drop_column('user', 'is_superuser')
    op.drop_column('user', 'is_active')


def downgrade():
    # The defaults fill existing rows; the original columns had none
    op.add_column('user', sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column('user', sa.Column('is_superuser', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.alter_column('user', 'is_active', server_default=None)
    op.alter_column('user', 'is_superuser', server_default=None)

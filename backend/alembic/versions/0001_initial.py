"""initial

Revision ID: 0001
Revises:
Create Date: 2026-06-13
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('username', sa.String(100), unique=True, nullable=False),
        sa.Column('password_hash', sa.String(255), nullable=False),
        sa.Column('role', sa.String(50), nullable=False, server_default='admin'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        'vouchers',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('code', sa.String(100), unique=True, nullable=False),
        sa.Column('profile', sa.String(100), nullable=False),
        sa.Column('uptime_limit', sa.String(50)),
        sa.Column('data_limit', sa.String(50)),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('used_by', sa.String(100)),
        sa.Column('used_at', sa.DateTime()),
        sa.Column('deleted_at', sa.DateTime()),
    )
    op.create_index('ix_vouchers_code', 'vouchers', ['code'])
    op.create_table(
        'sessions',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('mac', sa.String(50), unique=True, nullable=False),
        sa.Column('ip', sa.String(50)),
        sa.Column('username', sa.String(100)),
        sa.Column('uptime', sa.String(50)),
        sa.Column('idle_time', sa.String(50)),
        sa.Column('synced_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        'profiles',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(100), unique=True, nullable=False),
        sa.Column('price_tzs', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        'commands',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('type', sa.String(50), nullable=False),
        sa.Column('payload', postgresql.JSONB(), nullable=False),
        sa.Column('status', sa.String(50), nullable=False, server_default='pending'),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column('executed_at', sa.DateTime()),
        sa.Column('error', sa.Text()),
    )


def downgrade() -> None:
    op.drop_table('commands')
    op.drop_table('profiles')
    op.drop_table('sessions')
    op.drop_index('ix_vouchers_code', 'vouchers')
    op.drop_table('vouchers')
    op.drop_table('users')

"""Add a separate table for plant profile photos."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mysql import MEDIUMBLOB

revision = "b45df1ac902e"
down_revision = "84968d69201f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "plant_photos",
        sa.Column("plant_id", sa.Integer(), primary_key=True),
        sa.Column("data", sa.LargeBinary().with_variant(MEDIUMBLOB(), "mysql"), nullable=False),
        sa.ForeignKeyConstraint(["plant_id"], ["plants.id"], ondelete="CASCADE"),
    )


def downgrade() -> None:
    op.drop_table("plant_photos")

from datetime import datetime, timezone

from sqlalchemy import (
    Integer,
    Text,
    DateTime,
    ForeignKey
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class Analysis(Base):
    __tablename__ = "analyses"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    plant_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("plants.id"),
        nullable=False,
        index=True
    )

    symptoms: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )

    ai_response: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False
    )

    plant: Mapped["Plant"] = relationship(
        "Plant",
        back_populates="analyses"
    )
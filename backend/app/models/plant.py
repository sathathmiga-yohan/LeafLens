from datetime import datetime, timezone

from sqlalchemy import (
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey,
    LargeBinary,
    select,
)
from sqlalchemy.dialects.mysql import MEDIUMBLOB
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class PlantPhoto(Base):
    __tablename__ = "plant_photos"

    plant_id: Mapped[int] = mapped_column(
        ForeignKey("plants.id", ondelete="CASCADE"), primary_key=True
    )
    data: Mapped[bytes] = mapped_column(
        LargeBinary().with_variant(MEDIUMBLOB(), "mysql"), nullable=False
    )


class Plant(Base):
    __tablename__ = "plants"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True
    )

    has_photo: Mapped[bool] = column_property(
        select(PlantPhoto.plant_id)
        .where(PlantPhoto.plant_id == id)
        .correlate_except(PlantPhoto)
        .exists()
    )

    user_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    plant_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    plant_type: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    location: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False
    )

    owner: Mapped["User"] = relationship(
        "User",
        back_populates="plants"
    )

    analyses: Mapped[list["Analysis"]] = relationship(
        "Analysis",
        back_populates="plant",
        cascade="all, delete-orphan"
    )

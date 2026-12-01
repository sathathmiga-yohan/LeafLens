from datetime import datetime

from pydantic import BaseModel, Field, ConfigDict, field_validator


class PlantCreate(BaseModel):
    plant_name: str = Field(min_length=2, max_length=100)
    plant_type: str = Field(min_length=2, max_length=100)
    location: str | None = Field(default=None, max_length=255)
    description: str | None = None

    @field_validator("plant_name", "plant_type")
    @classmethod
    def validate_required_text(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("This field cannot be empty")

        return value


class PlantUpdate(BaseModel):
    plant_name: str | None = Field(
        default=None, min_length=2, max_length=100
    )
    plant_type: str | None = Field(
        default=None, min_length=2, max_length=100
    )
    location: str | None = Field(default=None, max_length=255)
    description: str | None = None

    @field_validator("plant_name", "plant_type")
    @classmethod
    def validate_updated_text(cls, value: str | None) -> str | None:
        if value is None:
            return value

        value = value.strip()

        if len(value) < 2:
            raise ValueError("Must contain at least 2 characters")

        return value


class PlantResponse(BaseModel):
    id: int
    user_id: int
    plant_name: str
    plant_type: str
    location: str | None
    description: str | None
    created_at: datetime
    updated_at: datetime
    has_photo: bool = False

    model_config = ConfigDict(from_attributes=True)


from datetime import datetime

from pydantic import (
    BaseModel,
    Field,
    ConfigDict,
    field_validator,
)


# Request schema
class AnalysisCreate(BaseModel):
    symptoms: str = Field(
        min_length=10,
        max_length=3000
    )

    @field_validator("symptoms")
    @classmethod
    def validate_symptoms(cls, value: str) -> str:
        value = value.strip()

        if len(value) < 10:
            raise ValueError(
                "Symptoms must contain at least 10 characters"
            )

        return value


# Structured Gemini AI result
class PlantAIResult(BaseModel):
    possible_issue: str = Field(min_length=1)
    explanation: str = Field(min_length=1)
    care_suggestions: list[str] = Field(min_length=1)
    expert_advice_needed: bool


# API response schema
class AnalysisResponse(BaseModel):
    id: int
    plant_id: int
    symptoms: str
    ai_response: PlantAIResult | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

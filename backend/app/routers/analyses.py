
import json
import re
from io import BytesIO

from PIL import Image, UnidentifiedImageError
from google.genai import errors
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    Form,
    File,
    UploadFile,
)
from sqlalchemy import select
from sqlalchemy.orm import Session
from pydantic import ValidationError

from app.database import get_db
from app.models.user import User
from app.models.plant import Plant
from app.models.analysis import Analysis
from app.core.dependencies import get_current_user
from app.schemas.analysis import AnalysisResponse, PlantAIResult
from app.services.gemini_service import analyze_plant_with_ai


router = APIRouter(
    prefix="/plants/{plant_id}/analyses",
    tags=["Analyses"]
)


# Check whether the plant belongs to the logged-in user
def require_owned_plant(
    plant_id: int,
    db: Session,
    user: User
):
    plant = db.scalar(
        select(Plant).where(
            Plant.id == plant_id,
            Plant.user_id == user.id
        )
    )

    if plant is None:
        raise HTTPException(
            status_code=404,
            detail="Plant not found"
        )

    return plant


# Validate symptoms before calling Gemini
def validate_symptoms(symptoms: str) -> str:

    cleaned = symptoms.strip()

    normalized = re.sub(
        r"\s+",
        " ",
        cleaned.lower()
    ).strip(" .!?")

    # Reject short descriptions
    if len(cleaned) < 10:
        raise HTTPException(
            status_code=422,
            detail=(
                "Insufficient information. Please describe "
                "your plant symptoms in more detail."
            )
        )

    # Reject common vague descriptions
    vague_inputs = {
        "my plant is sick",
        "plant is sick",
        "my plant has a problem",
        "plant problem",
        "something is wrong with my plant",
        "my plant is not healthy",
        "i don't know",
        "unknown",
        "leaves"
    }

    if normalized in vague_inputs:
        raise HTTPException(
            status_code=422,
            detail=(
                "Insufficient information. Please describe "
                "specific symptoms observed on your plant."
            )
        )

    # Reject repeated characters
    if re.fullmatch(r"(.)\1{9,}", normalized):
        raise HTTPException(
            status_code=422,
            detail=(
                "Invalid symptoms. Please enter "
                "meaningful plant symptoms."
            )
        )

    # Reject obvious alphabet sequences
    alphabet = "abcdefghijklmnopqrstuvwxyz"

    if (
        len(normalized.split()) == 1
        and len(normalized) >= 10
        and normalized.isalpha()
        and (
            alphabet[:10] in normalized
            or alphabet[1:11] in normalized
        )
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "Invalid symptoms. Please enter "
                "meaningful plant symptoms."
            )
        )

    return cleaned


# Convert saved database JSON into a validated object
def parse_ai_result(value: str | None):

    if not value:
        return None

    try:
        parsed = json.loads(value)

        if not isinstance(parsed, dict):
            return None

        validated = PlantAIResult.model_validate(parsed)

        return validated

    except (json.JSONDecodeError, ValidationError, TypeError):
        return None


# Convert database model into API response
def build_analysis_response(analysis: Analysis) -> dict:

    return {
        "id": analysis.id,
        "plant_id": analysis.plant_id,
        "symptoms": analysis.symptoms,
        "ai_response": parse_ai_result(analysis.ai_response),
        "created_at": analysis.created_at
    }


# Create a new AI plant analysis
@router.post(
    "",
    response_model=AnalysisResponse,
    status_code=status.HTTP_201_CREATED
)
async def create_analysis(
    plant_id: int,
    symptoms: str = Form(...),
    image: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    # Step 1: Verify plant ownership
    plant = require_owned_plant(
        plant_id,
        db,
        user
    )

    # Step 2: Validate symptoms
    symptoms = validate_symptoms(symptoms)

    # Step 3: Prepare uploaded image
    image_bytes = None
    image_mime_type = None

    if image is not None:

        allowed_types = {
            "image/jpeg",
            "image/png",
            "image/webp"
        }

        # Validate image content type
        if image.content_type not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail="Only JPG, PNG and WebP images are allowed."
            )

        # Maximum image size: 5 MB
        max_size = 5 * 1024 * 1024

        # Read image as bytes
        try:
            image_bytes = await image.read(max_size + 1)

        except (OSError, ValueError) as e:
            raise HTTPException(
                status_code=400,
                detail="Unable to read the uploaded image."
            ) from e

        finally:
            await image.close()

        # Reject empty image
        if not image_bytes:
            raise HTTPException(
                status_code=400,
                detail="Uploaded image is empty."
            )

        # Reject oversized image
        if len(image_bytes) > max_size:
            raise HTTPException(
                status_code=413,
                detail="Image must be 5 MB or smaller."
            )

        # Validate actual image content
        try:
            with Image.open(BytesIO(image_bytes)) as img:
                actual_format = img.format
                img.verify()

        except (UnidentifiedImageError, OSError, ValueError) as e:
            raise HTTPException(
                status_code=400,
                detail="Invalid or corrupted image file."
            ) from e

        # Match detected image format with MIME type
        format_to_mime = {
            "JPEG": "image/jpeg",
            "PNG": "image/png",
            "WEBP": "image/webp"
        }

        image_mime_type = format_to_mime.get(actual_format)

        if image_mime_type != image.content_type:
            raise HTTPException(
                status_code=400,
                detail="Image content does not match its file type."
            )

    # Step 4: Call Gemini AI with text and optional image
    try:
        ai_result = analyze_plant_with_ai(
            plant_name=plant.plant_name,
            plant_type=plant.plant_type,
            symptoms=symptoms,
            location=plant.location,
            image_bytes=image_bytes,
            image_mime_type=image_mime_type
        )

    # Handle Gemini client errors
    except errors.ClientError as e:

        if e.code == 429:
            raise HTTPException(
                status_code=429,
                detail=(
                    "Gemini AI daily request limit reached. "
                    "Please try again after the quota resets."
                )
            ) from e

        print(
            "GEMINI CLIENT ERROR:",
            repr(e),
            flush=True
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "Gemini AI request failed. "
                "Please try again later."
            )
        ) from e

    # Handle Gemini server errors
    except errors.ServerError as e:

        print(
            "GEMINI SERVER ERROR:",
            repr(e),
            flush=True
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "Gemini AI service is temporarily unavailable. "
                "Please try again later."
            )
        ) from e

    # Handle invalid Gemini responses
    except (ValueError, ValidationError) as e:

        print(
            "GEMINI RESPONSE ERROR:",
            repr(e),
            flush=True
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "AI returned an invalid response. "
                "Please try again later."
            )
        ) from e

    except Exception as e:

        print(
            "GEMINI ERROR:",
            repr(e),
            flush=True
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "AI analysis is temporarily unavailable. "
                "Please try again."
            )
        ) from e

    # Step 5: Handle insufficient information
    
    # Reject invalid or unclear plant images
    if ai_result.get("status") == "invalid_image":
        raise HTTPException(
            status_code=422,
            detail=ai_result.get(
                "reason",
                "Invalid plant image. Please upload a clear image."
            )
        )

    # Reject images that do not match the registered plant
    if ai_result.get("status") == "plant_mismatch":
        raise HTTPException(
            status_code=422,
            detail=ai_result.get(
                "reason",
                "The uploaded image does not match the registered plant."
            )
        )

    if ai_result.get("status") == "insufficient":
        raise HTTPException(
            status_code=422,
            detail=(
                "Insufficient information. Please provide "
                "a clear plant image and meaningful symptoms."
            )
        )

    if ai_result.get("status") != "success":
        raise HTTPException(
            status_code=503,
            detail="AI returned an unexpected response status."
        )

    # Step 6: Validate structured AI result
    try:
        validated_result = PlantAIResult.model_validate({
            "possible_issue": ai_result.get("possible_issue"),
            "explanation": ai_result.get("explanation"),
            "care_suggestions": ai_result.get("care_suggestions"),
            "expert_advice_needed": ai_result.get("expert_advice_needed")
        })

    except ValidationError as e:

        print(
            "AI RESULT VALIDATION ERROR:",
            repr(e),
            flush=True
        )

        raise HTTPException(
            status_code=503,
            detail="AI response validation failed."
        ) from e

    # Step 7: Convert structured result into JSON text
    ai_response_json = json.dumps(
        validated_result.model_dump()
    )

    # Step 8: Save analysis in database
    analysis = Analysis(
        plant_id=plant_id,
        symptoms=symptoms,
        ai_response=ai_response_json
    )

    db.add(analysis)

    try:
        db.commit()
        db.refresh(analysis)

    except Exception:
        db.rollback()
        raise

    # Step 9: Return structured JSON response
    return build_analysis_response(analysis)


# Get all analyses for a plant
@router.get(
    "",
    response_model=list[AnalysisResponse]
)
def list_analyses(
    plant_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    require_owned_plant(
        plant_id,
        db,
        user
    )

    analyses = db.scalars(
        select(Analysis)
        .where(Analysis.plant_id == plant_id)
        .order_by(Analysis.id.desc())
    ).all()

    return [
        build_analysis_response(analysis)
        for analysis in analyses
    ]


# Get a specific analysis
@router.get(
    "/{analysis_id}",
    response_model=AnalysisResponse
)
def get_analysis(
    plant_id: int,
    analysis_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):

    require_owned_plant(
        plant_id,
        db,
        user
    )

    analysis = db.scalar(
        select(Analysis).where(
            Analysis.id == analysis_id,
            Analysis.plant_id == plant_id
        )
    )

    if analysis is None:
        raise HTTPException(
            status_code=404,
            detail="Analysis not found"
        )

    return build_analysis_response(analysis)

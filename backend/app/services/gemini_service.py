
import json
import time

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, Field, ValidationError

from app.core.config import settings
from app.schemas.analysis import PlantAIResult


client = genai.Client(api_key=settings.gemini_api_key)


# -------------------------------------------
# Image verification response structure
# -------------------------------------------

class ImageVerificationResult(BaseModel):
    is_plant_image: bool
    is_clear: bool
    identified_plant: str = Field(min_length=1)
    matches_registered_plant: bool
    confidence: str
    visible_symptoms: list[str]
    reason: str = Field(min_length=1)


# -------------------------------------------
# Shared Gemini request helper
# -------------------------------------------

def generate_json_response(contents: list) -> dict:

    max_attempts = 3

    for attempt in range(max_attempts):
        try:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=contents,
                config={
                    "response_mime_type": "application/json"
                }
            )

            if not response.text:
                raise ValueError(
                    "Gemini returned an empty response"
                )

            result = json.loads(response.text.strip())

            if not isinstance(result, dict):
                raise ValueError(
                    "Gemini response must be a JSON object"
                )

            return result

        except errors.ServerError as e:
            if e.code != 503:
                raise

            if attempt == max_attempts - 1:
                raise

            wait_seconds = 2 ** (attempt + 1)

            print(
                f"Gemini is busy. Retrying in "
                f"{wait_seconds} seconds...",
                flush=True
            )

            time.sleep(wait_seconds)


# -------------------------------------------
# Stage 1: Verify uploaded plant image
# -------------------------------------------

def verify_plant_image(
    plant_name: str,
    plant_type: str,
    image_bytes: bytes,
    image_mime_type: str
) -> dict:

    prompt = f"""
You are an AI plant image verification assistant.

Your job is to validate an uploaded plant photograph
BEFORE a plant health diagnosis is performed.

REGISTERED PLANT:
Name: {plant_name}
Type: {plant_type}

IMPORTANT:
Do not perform disease diagnosis.
Do not provide care recommendations.
Do not assume the image is correct just because
the registered plant name is provided.

Examine the actual image carefully.

CHECK 1: PLANT IMAGE
- Determine whether a real plant or plant part is visible.
- Reject unrelated images such as cars, people,
  buildings, animals, or random objects.
- If no identifiable plant is visible,
  is_plant_image must be false.

CHECK 2: IMAGE QUALITY
- Check whether the plant is sufficiently sharp
  for a useful visual health assessment.
- Reject severely blurred, out-of-focus images.
- Reject images where the plant is too small,
  heavily obscured, or too dark to inspect.
- A blurred background is acceptable if
  the plant itself is clearly visible.
- If the plant cannot be inspected reliably,
  is_clear must be false.

CHECK 3: PLANT IDENTIFICATION
- Identify the plant using visible features.
- Compare the observed plant with the registered
  plant name and plant type.
- Do not automatically trust the registered name.
- If the image clearly shows a different plant,
  matches_registered_plant must be false.
- If the plant identity cannot be determined
  reliably, matches_registered_plant must be false.
- Do not invent a species name.

CHECK 4: VISIBLE SYMPTOMS
- List only symptoms actually visible in the image.
- Examples: brown spots, yellowing, wilting,
  holes, curling, damaged leaf edges.
- If no obvious problem is visible,
  return an empty list.
- Do not invent symptoms.

CONFIDENCE:
Use only "high", "medium", or "low".
Confidence must reflect the reliability
of the visual plant identification.

Return ONLY valid JSON:

{{
    "is_plant_image": true,
    "is_clear": true,
    "identified_plant": "Plant name or Unknown",
    "matches_registered_plant": true,
    "confidence": "high",
    "visible_symptoms": [
        "Visible symptom"
    ],
    "reason": "Brief explanation"
}}

Do not return Markdown.
"""

    image_part = types.Part.from_bytes(
        data=image_bytes,
        mime_type=image_mime_type
    )

    result = generate_json_response([
        prompt,
        image_part
    ])

    validated = ImageVerificationResult.model_validate(result)

    return validated.model_dump()


# -------------------------------------------
# Stage 2: Analyze plant health
# -------------------------------------------

def analyze_plant_with_ai(
    plant_name: str,
    plant_type: str,
    symptoms: str,
    location: str | None = None,
    image_bytes: bytes | None = None,
    image_mime_type: str | None = None
) -> dict:

    # First verify image if one is provided
    verified_image = None

    if image_bytes is not None:

        if not image_mime_type:
            raise ValueError(
                "Image MIME type is required"
            )

        verified_image = verify_plant_image(
            plant_name=plant_name,
            plant_type=plant_type,
            image_bytes=image_bytes,
            image_mime_type=image_mime_type
        )
        
        print(
            "IMAGE VERIFICATION RESULT:",
            json.dumps(verified_image, indent=2),
            flush=True
            )

        if not verified_image["is_plant_image"]:
            return {
                "status": "invalid_image",
                "reason": (
                    "The uploaded image does not show "
                    "an identifiable plant. Please upload "
                    "a clear photograph of your plant."
                )
            }

        if not verified_image["is_clear"]:
            return {
                "status": "invalid_image",
                "reason": (
                    "The uploaded plant image is blurry "
                    "or unclear. Please upload a sharper image."
                )
            }

        if not verified_image["matches_registered_plant"]:
            identified = verified_image["identified_plant"]

            return {
                "status": "plant_mismatch",
                "reason": (
                    f"The uploaded image appears to show "
                    f"'{identified}', but the registered plant "
                    f"is '{plant_name}'. Please upload an "
                    f"image of the correct plant."
                )
            }

        # Conservative handling of uncertain identification
        if verified_image["confidence"] == "low":
            return {
                "status": "invalid_image",
                "reason": (
                    "The plant cannot be identified reliably "
                    "from this image. Please upload a clearer "
                    "photo showing the plant and its leaves."
                )
            }

    prompt = f"""
You are a careful AI plant health assistant.

Analyze the plant using the supplied information.

REGISTERED PLANT:
Name: {plant_name}
Type: {plant_type}
Location: {location or "Not provided"}

USER REPORTED SYMPTOMS:
{symptoms}

IMAGE VERIFICATION:
{json.dumps(verified_image) if verified_image else "No image uploaded"}

IMPORTANT RULES:

- If an image is provided, use the actual image
  together with the reported symptoms.
- Do not rely only on the written symptoms
  when image evidence is available.
- Do not invent symptoms that are not reported
  or visible.
- Distinguish between user-reported symptoms
  and visually observed symptoms.
- A reported symptom may be real even when
  it is not visible in the photograph.
- If symptoms and visible evidence appear
  inconsistent, explain the uncertainty.
- Do not assume every plant is diseased.
- If the plant appears healthy, explain that
  no obvious visible disease is detected.
- Do not claim a definite diagnosis.
- Do not recommend hazardous chemicals.

TEXT-ONLY VALIDATION:
- Reject meaningless or unrelated symptoms.
- Reject vague descriptions without useful details.
- If no image is supplied, meaningful symptoms
  are required.

For insufficient information, return:

{{
    "status": "insufficient",
    "possible_issue": "",
    "explanation": "",
    "care_suggestions": [],
    "expert_advice_needed": false
}}

For a successful analysis, return:

{{
    "status": "success",
    "possible_issue": "Possible plant health issue",
    "explanation": "Explain the likely issue and uncertainty",
    "care_suggestions": [
        "Practical care suggestion 1",
        "Practical care suggestion 2",
        "Practical care suggestion 3"
    ],
    "expert_advice_needed": false
}}

Use simple English.
Return only valid JSON.
"""

    contents = [prompt]

    if image_bytes is not None:
        contents.append(
            types.Part.from_bytes(
                data=image_bytes,
                mime_type=image_mime_type
            )
        )

    result = generate_json_response(contents)

    if result.get("status") == "insufficient":
        return {
            "status": "insufficient"
        }

    if result.get("status") != "success":
        raise ValueError(
            "Invalid AI response status"
        )

    try:
        validated_result = PlantAIResult.model_validate({
            "possible_issue": result.get("possible_issue"),
            "explanation": result.get("explanation"),
            "care_suggestions": result.get("care_suggestions"),
            "expert_advice_needed": result.get("expert_advice_needed")
        })

    except ValidationError as e:
        raise ValueError(
            "Invalid structured AI response"
        ) from e

    return {
        "status": "success",
        **validated_result.model_dump()
    }


from app.services.gemini_service import analyze_plant_with_ai

result = analyze_plant_with_ai(
    plant_name="Tomato",
    plant_type="Vegetable",
    symptoms="Leaves are turning yellow and have brown spots.",
    location="Jaffna"
)

print(result)

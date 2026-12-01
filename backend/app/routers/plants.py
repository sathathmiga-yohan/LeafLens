from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.models.plant import Plant, PlantPhoto
from app.models.analysis import Analysis
from app.core.dependencies import get_current_user
from app.schemas.plant import PlantCreate, PlantUpdate, PlantResponse
from app.services.plant_photo import validated_photo

router = APIRouter(prefix='/plants', tags=['Plants'])

def owned_plant(plant_id: int, db: Session, user: User, *, for_update: bool = False) -> Plant:
    query = select(Plant).where(Plant.id == plant_id, Plant.user_id == user.id)
    plant = db.scalar(query.with_for_update() if for_update else query)
    if plant is None:
        raise HTTPException(status_code=404, detail='Plant not found')
    return plant

@router.post('', response_model=PlantResponse, status_code=status.HTTP_201_CREATED)
def create_plant(data: PlantCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return save_new_plant(data, db, user)


def save_new_plant(data: PlantCreate, db: Session, user: User, photo: bytes | None = None) -> Plant:
    plant = Plant(user_id=user.id, **data.model_dump())
    db.add(plant)
    if photo is not None:
        db.flush()
        db.add(PlantPhoto(plant_id=plant.id, data=photo))
    db.commit()
    db.refresh(plant)
    return plant


def parse_form_data(schema, data: str):
    try:
        return schema.model_validate_json(data)
    except ValidationError as exc:
        raise HTTPException(422, exc.errors(include_context=False, include_input=False)) from exc


@router.post('/with-photo', response_model=PlantResponse, status_code=status.HTTP_201_CREATED)
async def create_plant_with_photo(
    data: str = Form(...), photo: UploadFile = File(...),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    fields = parse_form_data(PlantCreate, data)
    return save_new_plant(fields, db, user, await validated_photo(photo))

@router.get('', response_model=list[PlantResponse])
def list_plants(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(select(Plant).where(Plant.user_id == user.id).order_by(Plant.id.desc())).all()

@router.get('/{plant_id}', response_model=PlantResponse)
def get_plant(plant_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return owned_plant(plant_id, db, user)

@router.patch('/{plant_id}', response_model=PlantResponse)
def update_plant(plant_id: int, data: PlantUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    plant = owned_plant(plant_id, db, user)
    return save_plant_changes(plant, data, db)


def save_plant_changes(plant: Plant, data: PlantUpdate, db: Session) -> Plant:
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(plant, key, value)
    plant.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(plant)
    return plant


@router.get('/{plant_id}/photo')
def get_plant_photo(plant_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    plant = owned_plant(plant_id, db, user)
    photo = db.get(PlantPhoto, plant.id)
    if photo is None:
        raise HTTPException(404, "Plant photo not found.")
    return Response(photo.data, media_type="image/webp", headers={
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    })


@router.patch('/{plant_id}/with-photo', response_model=PlantResponse)
async def update_plant_with_photo(
    plant_id: int, data: str = Form(...), photo: UploadFile | None = File(None),
    remove_photo: bool = Form(False),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    owned_plant(plant_id, db, user)
    if (photo is not None) == remove_photo:
        raise HTTPException(422, "Choose either a replacement photo or photo removal.")
    fields = parse_form_data(PlantUpdate, data)
    image = await validated_photo(photo) if photo is not None else None
    plant = owned_plant(plant_id, db, user, for_update=True)
    stored = db.get(PlantPhoto, plant.id, with_for_update=True)
    if image is not None:
        if stored is None:
            db.add(PlantPhoto(plant_id=plant.id, data=image))
        else:
            stored.data = image
    elif stored is not None:
        db.delete(stored)
    return save_plant_changes(plant, fields, db)

@router.delete('/{plant_id}', status_code=status.HTTP_204_NO_CONTENT)
def delete_plant(plant_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    plant = owned_plant(plant_id, db, user)
    db.delete(plant)
    db.commit()

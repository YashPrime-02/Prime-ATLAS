import json
import re
import secrets
import shutil
from functools import lru_cache
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from app.core.config import get_settings
from app.models.travel import AdminLogin, TravelEntryPayload
from app.repositories.travel_repository import TravelRepository
from app.services.location_service import LocationService
from app.services.map_service import MapService

router = APIRouter()
_sessions: dict[str, datetime] = {}


@lru_cache(maxsize=1)
def repository() -> TravelRepository:
    settings = get_settings()
    return TravelRepository(settings.data_file)


def require_admin(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Admin login required")
    token = authorization.split(" ", 1)[1]
    expires = _sessions.get(token)
    if not expires or expires < datetime.now(timezone.utc):
        _sessions.pop(token, None)
        raise HTTPException(status_code=401, detail="Admin session expired")
    return True


def slugify(value: str) -> str:
    value = value.lower().strip()
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or uuid.uuid4().hex[:8]


@router.get("/health")
def health():
    return {"status": "ok", "service": "travel-atlas-api"}


@router.get("/locations/countries")
async def get_countries():
    return await LocationService().countries()


@router.get("/locations/states")
async def get_states(country: str):
    return await LocationService().states(country)


@router.get("/locations/cities")
async def get_cities(country: str, state: str):
    return await LocationService().cities(country, state)


@router.get("/map/india-states")
async def get_india_map():
    return await MapService().get_india_states()


@router.get("/travel")
def list_travel_entries():
    entries = repository().list_entries()
    return sorted(entries, key=lambda item: item.get("visited_on", ""), reverse=True)


@router.get("/travel/{slug}")
def get_destination(slug: str):
    destination = repository().get_destination(slug)
    if not destination:
        raise HTTPException(status_code=404, detail="Destination not found")
    return destination


@router.post("/admin/login")
def admin_login(payload: AdminLogin):
    settings = get_settings()
    if not (secrets.compare_digest(payload.username, settings.admin_username) and
            secrets.compare_digest(payload.password, settings.admin_password)):
        raise HTTPException(status_code=401, detail="Invalid admin credentials")
    token = secrets.token_urlsafe(36)
    _sessions[token] = datetime.now(timezone.utc) + timedelta(hours=8)
    return {"access_token": token, "token_type": "bearer", "expires_in": 28800}


@router.post("/admin/travel", dependencies=[Depends(require_admin)])
async def create_travel_entry(payload: str = Form(...), images: list[UploadFile] = File(default=[])):
    settings = get_settings()
    try:
        data = TravelEntryPayload.model_validate_json(payload)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Invalid travel entry payload") from exc

    upload_dir = Path(settings.upload_dir).resolve()
    upload_dir.mkdir(parents=True, exist_ok=True)
    photo_items = []
    for image in images:
        suffix = Path(image.filename or "photo.jpg").suffix.lower()
        if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".avif"}:
            continue
        filename = f"{uuid.uuid4().hex}{suffix}"
        destination = upload_dir / filename
        with destination.open("wb") as output:
            shutil.copyfileobj(image.file, output)
        photo_items.append({"url": f"/uploads/{filename}", "filename": image.filename})

    slug = slugify(f"{data.city}-{data.state}")
    entry = {
        "id": uuid.uuid4().hex,
        "slug": slug,
        **data.model_dump(mode="json"),
        "photos": photo_items,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    repository().add_entry(entry)
    return entry

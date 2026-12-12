import json
import re
from urllib.parse import urlparse, parse_qs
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
from app.services.geocoding_service import GeocodingService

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


def google_drive_image_url(value: str) -> str | None:
    """Return a Drive thumbnail URL only for a valid Drive file-sharing URL."""
    try:
        parsed = urlparse(value.strip())
        if parsed.scheme != "https" or parsed.hostname not in {"drive.google.com", "www.drive.google.com"}:
            return None
        match = re.search(r"/file/d/([A-Za-z0-9_-]{10,})", parsed.path)
        file_id = match.group(1) if match else parse_qs(parsed.query).get("id", [""])[0]
        if not re.fullmatch(r"[A-Za-z0-9_-]{10,}", file_id or ""):
            return None
        template = get_settings().google_drive_thumbnail_url_template
        return template.format(file_id=file_id)
    except Exception:
        return None


def slugify(value: str) -> str:
    value = value.lower().strip()
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or uuid.uuid4().hex[:8]


def remove_uploaded_photos(entries: list[dict]) -> None:
    upload_dir = Path(get_settings().upload_dir).resolve()
    files = set()
    for entry in entries:
        for photo in entry.get("photos", []):
            url = photo.get("url") if isinstance(photo, dict) else None
            if not isinstance(url, str):
                continue
            parsed = urlparse(url)
            if parsed.scheme or parsed.netloc or not parsed.path.startswith("/uploads/"):
                continue
            filename = parsed.path.removeprefix("/uploads/")
            if not filename or Path(filename).name != filename:
                raise HTTPException(status_code=500, detail="A stored upload path is invalid; photo cleanup was stopped.")
            path = (upload_dir / filename).resolve()
            if path.parent != upload_dir:
                raise HTTPException(status_code=500, detail="A stored upload path is outside the upload directory.")
            files.add(path)

    for path in files:
        try:
            path.unlink(missing_ok=True)
        except OSError as exc:
            raise HTTPException(
                status_code=500,
                detail="The memory was removed, but a local photo could not be deleted.",
            ) from exc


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


@router.get("/admin/session", dependencies=[Depends(require_admin)])
def validate_admin_session():
    return {"valid": True}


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

    for index, link in enumerate(data.photo_links, start=1):
        preview_url = google_drive_image_url(link)
        if not preview_url:
            raise HTTPException(status_code=422, detail=f"Google Drive image link {index} is invalid. Use a Drive file sharing link, not a folder link.")
        photo_items.append({
            "url": preview_url,
            "source_url": link,
            "source": "google_drive",
            "filename": f"Google Drive image {index}",
        })

    slug = slugify(f"{data.city}-{data.state}-{data.country}")
    coordinates = await GeocodingService().resolve_city(data.country, data.state, data.city)
    entry = {
        "id": uuid.uuid4().hex,
        "slug": slug,
        **data.model_dump(mode="json", exclude={"photo_links"}),
        "latitude": coordinates["latitude"] if coordinates else None,
        "longitude": coordinates["longitude"] if coordinates else None,
        "photos": photo_items,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    repository().add_entry(entry)
    return entry


@router.get("/admin/travel/{slug}/visits", dependencies=[Depends(require_admin)])
def list_admin_destination_visits(slug: str):
    return repository().list_destination_visits(slug)


@router.delete("/admin/travel/{slug}/visits/{entry_id}", status_code=204, dependencies=[Depends(require_admin)])
def delete_travel_visit(slug: str, entry_id: str):
    removed = repository().delete_visit(slug, entry_id)
    if removed is None:
        raise HTTPException(status_code=404, detail="Visit not found")
    remove_uploaded_photos([removed])


@router.delete("/admin/travel/{slug}", status_code=204, dependencies=[Depends(require_admin)])
def delete_travel_destination(slug: str):
    removed = repository().delete_destination(slug)
    if not removed:
        raise HTTPException(status_code=404, detail="Destination not found")
    remove_uploaded_photos(removed)

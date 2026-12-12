import json
import re
from urllib.parse import urlparse, parse_qs
import secrets
from functools import lru_cache
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from pathlib import PurePosixPath
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from app.core.config import get_settings
from app.models.travel import AdminLogin, DriveFilesRequest, TravelEntryPayload
from app.repositories.travel_repository import TravelRepository
from app.services.google_drive_service import (
    GoogleDriveUploadError,
    delete_permission as delete_drive_permission,
    delete_media as delete_drive_media,
    download_media as download_drive_media,
    get_file_metadata as get_drive_file_metadata,
    list_folder_media as list_drive_folder_media,
    make_media_public as make_drive_media_public,
    upload_media as upload_drive_media,
)
from app.services.location_service import LocationService
from app.services.map_service import MapService
from app.services.geocoding_service import GeocodingService
from app.services.media_validation import (
    MAX_MEDIA_SIZE_BYTES,
    MEDIA_TYPES,
    MediaTooLargeError,
    UnsupportedMediaError,
    validate_media_file,
)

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


def google_drive_file_id(value: str) -> str | None:
    try:
        parsed = urlparse(value.strip())
        if parsed.scheme != "https" or parsed.hostname not in {"drive.google.com", "www.drive.google.com"}:
            return None
        match = re.search(r"/file/d/([A-Za-z0-9_-]{10,})", parsed.path)
        file_id = match.group(1) if match else parse_qs(parsed.query).get("id", [""])[0]
        return file_id if re.fullmatch(r"[A-Za-z0-9_-]{10,}", file_id or "") else None
    except ValueError:
        return None


def google_drive_image_url(value: str) -> str | None:
    """Return a Drive thumbnail URL only for a valid Drive file-sharing URL."""
    file_id = google_drive_file_id(value)
    if not file_id:
        return None
    return get_settings().google_drive_thumbnail_url_template.format(file_id=file_id)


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


async def rollback_drive_files(access_token: str, file_ids: list[str]) -> list[str]:
    errors = []
    for file_id in file_ids:
        try:
            await delete_drive_media(access_token, file_id)
        except GoogleDriveUploadError as exc:
            errors.append(str(exc))
    return errors


async def rollback_drive_permissions(access_token: str, permissions: list[tuple[str, str]]) -> list[str]:
    errors = []
    for file_id, permission_id in permissions:
        try:
            await delete_drive_permission(access_token, file_id, permission_id)
        except GoogleDriveUploadError as exc:
            errors.append(str(exc))
    return errors


def drive_file_to_photo(file: dict, folder_id: str) -> dict:
    file_id = file.get("id")
    filename = file.get("name")
    parents = file.get("parents")
    if (
        not isinstance(file_id, str)
        or not re.fullmatch(r"[A-Za-z0-9_-]{10,}", file_id)
        or not isinstance(parents, list)
        or folder_id not in parents
        or file.get("trashed")
        or not isinstance(filename, str)
    ):
        raise HTTPException(status_code=404, detail="Media not found in the configured Drive folder.")

    media_info = MEDIA_TYPES.get(PurePosixPath(filename.replace("\\", "/")).suffix.lower())
    if not media_info or file.get("mimeType") != media_info[0]:
        raise HTTPException(
            status_code=415,
            detail="Unsupported Drive media. Use JPG, PNG, WebP, AVIF, GIF, BMP, MP4, or WebM.",
        )
    try:
        size = int(file.get("size", 0))
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="Google Drive returned an invalid file size.") from exc
    if size < 0:
        raise HTTPException(status_code=422, detail="Google Drive returned an invalid file size.")
    if size > MAX_MEDIA_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="This Drive media file exceeds the 25 MB viewing limit.")

    mime_type, media_type = media_info
    return {
        "id": file_id,
        "name": filename,
        "mime_type": mime_type,
        "media_type": media_type,
        "size": size,
        "modified_time": file.get("modifiedTime"),
        "web_view_link": file.get("webViewLink"),
    }


def drive_file_to_photo_record(file: dict, folder_id: str) -> dict:
    media = drive_file_to_photo(file, folder_id)
    file_id = media["id"]
    is_video = media["media_type"] == "video"
    return {
        "url": (
            f"https://drive.google.com/file/d/{file_id}/preview"
            if is_video
            else get_settings().google_drive_thumbnail_url_template.format(file_id=file_id)
        ),
        "source_url": media["web_view_link"] or f"https://drive.google.com/file/d/{file_id}/view",
        "source": "google_drive",
        "filename": media["name"],
        "media_type": media["media_type"],
        "mime_type": media["mime_type"],
        "drive_file_id": file_id,
    }


async def upload_drive_media_files(
    images: list[UploadFile],
    access_token: str | None,
    settings,
) -> tuple[list[dict], list[str]]:
    if not images:
        return [], []
    if not access_token:
        raise HTTPException(
            status_code=428,
            detail="Connect your Google account before uploading photos or videos.",
        )

    validated_media = []
    for image in images:
        filename = image.filename or "memory-upload"
        content = await image.read(MAX_MEDIA_SIZE_BYTES + 1)
        try:
            mime_type, media_type = validate_media_file(filename, content)
        except MediaTooLargeError as exc:
            raise HTTPException(status_code=413, detail=str(exc)) from exc
        except UnsupportedMediaError as exc:
            raise HTTPException(status_code=415, detail=str(exc)) from exc
        await image.seek(0)
        validated_media.append((image, filename, mime_type, media_type))

    photo_items = []
    uploaded_file_ids = []
    try:
        for upload, filename, mime_type, media_type in validated_media:
            content = await upload.read(MAX_MEDIA_SIZE_BYTES + 1)
            drive_file = await upload_drive_media(
                access_token,
                settings.google_drive_folder_id,
                filename,
                mime_type,
                content,
            )
            file_id = drive_file.get("id")
            if not file_id:
                raise GoogleDriveUploadError("Google Drive did not return the uploaded file ID.")
            uploaded_file_ids.append(file_id)
            await make_drive_media_public(access_token, file_id)
            url = (
                f"https://drive.google.com/file/d/{file_id}/preview"
                if media_type == "video"
                else settings.google_drive_thumbnail_url_template.format(file_id=file_id)
            )
            photo_items.append({
                "url": url,
                "source_url": drive_file.get("webViewLink") or f"https://drive.google.com/file/d/{file_id}/view",
                "source": "google_drive",
                "filename": filename,
                "media_type": media_type,
                "mime_type": mime_type,
                "drive_file_id": file_id,
            })
    except GoogleDriveUploadError as exc:
        rollback_errors = await rollback_drive_files(access_token, uploaded_file_ids)
        detail = str(exc)
        if rollback_errors:
            detail = f"{detail} Some earlier uploads could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=exc.status_code, detail=detail) from exc
    return photo_items, uploaded_file_ids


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
    for photo in destination.get("photos", []):
        if photo.get("source") == "google_drive" and not photo.get("drive_file_id"):
            photo["drive_file_id"] = google_drive_file_id(
                photo.get("source_url") or photo.get("url") or ""
            )
    return destination


@router.get("/admin/travel/{slug}/media/{file_id}", dependencies=[Depends(require_admin)])
async def get_admin_drive_media(
    slug: str,
    file_id: str,
    drive_access_token: str | None = Header(default=None, alias="X-Google-Drive-Access-Token"),
):
    if not re.fullmatch(r"[A-Za-z0-9_-]{10,}", file_id):
        raise HTTPException(status_code=404, detail="Media not found")
    destination = repository().get_destination(slug)
    if not destination:
        raise HTTPException(status_code=404, detail="Destination not found")
    photo_ids = {
        photo.get("drive_file_id")
        or google_drive_file_id(photo.get("source_url") or photo.get("url") or "")
        for photo in destination.get("photos", [])
        if photo.get("source") == "google_drive"
    }
    if file_id not in photo_ids:
        raise HTTPException(status_code=404, detail="Media not found")
    if not drive_access_token:
        raise HTTPException(status_code=428, detail="Connect Google Drive to view this private media.")
    try:
        content, mime_type = await download_drive_media(drive_access_token, file_id)
    except GoogleDriveUploadError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return Response(
        content=content,
        media_type=mime_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/admin/drive/files", dependencies=[Depends(require_admin)])
async def list_admin_drive_files(
    drive_access_token: str | None = Header(default=None, alias="X-Google-Drive-Access-Token"),
):
    if not drive_access_token:
        raise HTTPException(status_code=428, detail="Connect Google Drive to browse its media.")
    settings = get_settings()
    try:
        files = await list_drive_folder_media(drive_access_token, settings.google_drive_folder_id)
    except GoogleDriveUploadError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    media_files = []
    for file in files:
        try:
            media_files.append(drive_file_to_photo(file, settings.google_drive_folder_id))
        except HTTPException as exc:
            if exc.status_code not in {413, 415}:
                raise
    return media_files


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
async def create_travel_entry(
    payload: str = Form(...),
    images: list[UploadFile] = File(default=[]),
    drive_access_token: str | None = Form(default=None),
):
    settings = get_settings()
    try:
        data = TravelEntryPayload.model_validate_json(payload)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Invalid travel entry payload") from exc

    validated_links = []
    for index, link in enumerate(data.photo_links, start=1):
        preview_url = google_drive_image_url(link)
        if not preview_url:
            raise HTTPException(status_code=422, detail=f"Google Drive image link {index} is invalid. Use a Drive file sharing link, not a folder link.")
        validated_links.append((link, preview_url, google_drive_file_id(link), index))

    access_token = (drive_access_token or "").strip()
    photo_items, uploaded_drive_ids = await upload_drive_media_files(images, access_token, settings)
    for link, preview_url, file_id, index in validated_links:
        photo_items.append({
            "url": preview_url,
            "source_url": link,
            "source": "google_drive",
            "filename": f"Google Drive image {index}",
            "media_type": "image",
            "mime_type": "image/*",
            "drive_file_id": file_id,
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
    try:
        repository().add_entry(entry)
    except OSError as exc:
        rollback_errors = await rollback_drive_files(access_token, uploaded_drive_ids)
        detail = "The memory could not be saved to the atlas."
        if rollback_errors:
            detail = f"{detail} Some uploaded files could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=500, detail=detail) from exc
    return entry


@router.post("/admin/travel/{slug}/photos", dependencies=[Depends(require_admin)])
async def add_destination_photos(
    slug: str,
    images: list[UploadFile] = File(default=[]),
    drive_access_token: str | None = Form(default=None),
):
    settings = get_settings()
    if not repository().get_destination(slug):
        raise HTTPException(status_code=404, detail="Destination not found")
    if not images:
        raise HTTPException(status_code=422, detail="Choose at least one photo or video to upload.")

    access_token = (drive_access_token or "").strip()
    photo_items, uploaded_file_ids = await upload_drive_media_files(images, access_token, settings)
    try:
        updated_entry = repository().append_photos_to_destination(slug, photo_items)
    except OSError as exc:
        rollback_errors = await rollback_drive_files(access_token, uploaded_file_ids)
        detail = "The media uploaded, but could not be attached to the city album."
        if rollback_errors:
            detail = f"{detail} Some uploaded files could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=500, detail=detail) from exc
    if updated_entry is None:
        rollback_errors = await rollback_drive_files(access_token, uploaded_file_ids)
        detail = "Destination not found"
        if rollback_errors:
            detail = f"{detail}. Some uploaded files could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=404, detail=detail)
    return repository().get_destination(slug)


@router.post("/admin/travel/{slug}/drive-files", dependencies=[Depends(require_admin)])
async def attach_drive_files_to_destination(
    slug: str,
    payload: DriveFilesRequest,
    drive_access_token: str | None = Header(default=None, alias="X-Google-Drive-Access-Token"),
):
    if not drive_access_token:
        raise HTTPException(status_code=428, detail="Connect Google Drive before attaching media.")
    destination = repository().get_destination(slug)
    if not destination:
        raise HTTPException(status_code=404, detail="Destination not found")

    file_ids = list(dict.fromkeys(payload.file_ids))
    for file_id in file_ids:
        if not re.fullmatch(r"[A-Za-z0-9_-]{10,}", file_id):
            raise HTTPException(status_code=422, detail="A selected Drive file ID is invalid.")

    attached_ids = {
        photo.get("drive_file_id")
        or google_drive_file_id(photo.get("source_url") or photo.get("url") or "")
        for photo in destination.get("photos", [])
        if photo.get("source") == "google_drive"
    }
    new_file_ids = [file_id for file_id in file_ids if file_id not in attached_ids]
    if not new_file_ids:
        return {"destination": destination, "added_count": 0}

    settings = get_settings()
    photo_records = []
    for file_id in new_file_ids:
        try:
            metadata = await get_drive_file_metadata(drive_access_token, file_id)
        except GoogleDriveUploadError as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
        photo_records.append(drive_file_to_photo_record(metadata, settings.google_drive_folder_id))

    public_permissions = []
    try:
        for file_id in new_file_ids:
            permission_id = await make_drive_media_public(drive_access_token, file_id)
            if permission_id:
                public_permissions.append((file_id, permission_id))
    except GoogleDriveUploadError as exc:
        rollback_errors = await rollback_drive_permissions(drive_access_token, public_permissions)
        detail = str(exc)
        if rollback_errors:
            detail = f"{detail} Some Drive sharing changes could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=exc.status_code, detail=detail) from exc

    try:
        updated_entry = repository().append_photos_to_destination(slug, photo_records)
    except OSError as exc:
        rollback_errors = await rollback_drive_permissions(drive_access_token, public_permissions)
        detail = "Drive media was shared, but could not be attached to the city album."
        if rollback_errors:
            detail = f"{detail} Some Drive sharing changes could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=500, detail=detail) from exc
    if updated_entry is None:
        rollback_errors = await rollback_drive_permissions(drive_access_token, public_permissions)
        detail = "Destination not found"
        if rollback_errors:
            detail = f"{detail}. Some Drive sharing changes could not be rolled back: {'; '.join(rollback_errors)}"
        raise HTTPException(status_code=404, detail=detail)
    return {"destination": repository().get_destination(slug), "added_count": len(photo_records)}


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

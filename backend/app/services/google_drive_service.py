from urllib.parse import urlparse

import httpx

from app.services.media_validation import MAX_MEDIA_SIZE_BYTES


class GoogleDriveUploadError(RuntimeError):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


async def upload_media(
    access_token: str,
    folder_id: str,
    filename: str,
    mime_type: str,
    content: bytes,
) -> dict:
    headers = {"Authorization": f"Bearer {access_token}"}
    safe_name = filename.replace("\\", "/").rsplit("/", 1)[-1].replace("\r", "").replace("\n", "")[:200]

    try:
        async with httpx.AsyncClient(timeout=180) as client:
            response = await client.post(
                "https://www.googleapis.com/upload/drive/v3/files",
                params={
                    "uploadType": "resumable",
                    "supportsAllDrives": "true",
                    "fields": "id,name,mimeType,webViewLink",
                },
                headers={
                    **headers,
                    "Content-Type": "application/json",
                    "X-Upload-Content-Type": mime_type,
                    "X-Upload-Content-Length": str(len(content)),
                },
                json={"name": safe_name, "mimeType": mime_type, "parents": [folder_id]},
            )
            _raise_for_drive_error(response)
            upload_url = response.headers.get("Location")
            parsed_upload_url = urlparse(upload_url or "")
            if parsed_upload_url.scheme != "https" or parsed_upload_url.hostname != "www.googleapis.com":
                raise GoogleDriveUploadError("Google Drive did not return a resumable upload URL.")

            try:
                uploaded = await client.put(
                    upload_url,
                    headers={
                        **headers,
                        "Content-Type": mime_type,
                        "Content-Length": str(len(content)),
                    },
                    content=content,
                )
                _raise_for_drive_error(uploaded)
                try:
                    return uploaded.json()
                except ValueError as exc:
                    raise GoogleDriveUploadError("Google Drive returned an invalid upload response.") from exc
            except httpx.RequestError as exc:
                raise GoogleDriveUploadError("The media could not be sent to Google Drive.") from exc
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Could not reach Google Drive to upload the media.") from exc


async def delete_media(access_token: str, file_id: str) -> None:
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.delete(
                f"https://www.googleapis.com/drive/v3/files/{file_id}",
                params={"supportsAllDrives": "true"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
        if response.status_code not in {200, 204, 404}:
            raise GoogleDriveUploadError(
                f"Google Drive could not roll back an uploaded file (HTTP {response.status_code})."
            )
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Google Drive could not roll back an uploaded file.") from exc


async def list_folder_media(access_token: str, folder_id: str) -> list[dict]:
    files = []
    page_token = None
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            for _ in range(10):
                params = {
                    "q": f"'{folder_id}' in parents and trashed = false",
                    "fields": "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,parents,trashed)",
                    "pageSize": 100,
                    "orderBy": "modifiedTime desc",
                    "supportsAllDrives": "true",
                    "includeItemsFromAllDrives": "true",
                }
                if page_token:
                    params["pageToken"] = page_token
                response = await client.get(
                    "https://www.googleapis.com/drive/v3/files",
                    params=params,
                    headers={"Authorization": f"Bearer {access_token}"},
                )
                _raise_for_drive_error(response)
                try:
                    page = response.json()
                except ValueError as exc:
                    raise GoogleDriveUploadError("Google Drive returned an invalid file listing.") from exc
                if not isinstance(page, dict) or not isinstance(page.get("files", []), list):
                    raise GoogleDriveUploadError("Google Drive returned an invalid file listing.")
                files.extend(page.get("files", []))
                page_token = page.get("nextPageToken")
                if not page_token:
                    break
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Could not reach Google Drive to list folder media.") from exc
    return files


async def get_file_metadata(access_token: str, file_id: str) -> dict:
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.get(
                f"https://www.googleapis.com/drive/v3/files/{file_id}",
                params={
                    "fields": "id,name,mimeType,size,modifiedTime,webViewLink,parents,trashed",
                    "supportsAllDrives": "true",
                },
                headers={"Authorization": f"Bearer {access_token}"},
            )
        if response.status_code == 404:
            raise GoogleDriveUploadError("The selected file is not available in Google Drive.", status_code=404)
        _raise_for_drive_error(response)
        try:
            metadata = response.json()
        except ValueError as exc:
            raise GoogleDriveUploadError("Google Drive returned invalid file metadata.") from exc
        if not isinstance(metadata, dict):
            raise GoogleDriveUploadError("Google Drive returned invalid file metadata.")
        return metadata
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Could not reach Google Drive to inspect the file.") from exc


async def make_media_public(access_token: str, file_id: str) -> str | None:
    headers = {"Authorization": f"Bearer {access_token}"}
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            existing = await client.get(
                f"https://www.googleapis.com/drive/v3/files/{file_id}/permissions",
                params={"fields": "permissions(id,type,role)", "supportsAllDrives": "true"},
                headers=headers,
            )
            _raise_for_drive_error(existing)
            try:
                body = existing.json()
            except (AttributeError, ValueError) as exc:
                raise GoogleDriveUploadError("Google Drive returned invalid sharing permissions.") from exc
            permissions = body.get("permissions", []) if isinstance(body, dict) else None
            if not isinstance(permissions, list):
                raise GoogleDriveUploadError("Google Drive returned invalid sharing permissions.")
            if any(
                permission.get("type") == "anyone" and permission.get("role") == "reader"
                for permission in permissions
                if isinstance(permission, dict)
            ):
                return None

            created = await client.post(
                f"https://www.googleapis.com/drive/v3/files/{file_id}/permissions",
                params={"fields": "id", "supportsAllDrives": "true"},
                headers={**headers, "Content-Type": "application/json"},
                json={"type": "anyone", "role": "reader"},
            )
            _raise_for_drive_error(created)
            try:
                permission_id = created.json().get("id")
            except (AttributeError, ValueError) as exc:
                raise GoogleDriveUploadError("Google Drive returned invalid sharing permissions.") from exc
            if not permission_id:
                raise GoogleDriveUploadError("Google Drive did not return the public permission ID.")
            return permission_id
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Could not update the Google Drive file sharing settings.") from exc


async def delete_permission(access_token: str, file_id: str, permission_id: str) -> None:
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.delete(
                f"https://www.googleapis.com/drive/v3/files/{file_id}/permissions/{permission_id}",
                params={"supportsAllDrives": "true"},
                headers={"Authorization": f"Bearer {access_token}"},
            )
        if response.status_code not in {200, 204, 404}:
            raise GoogleDriveUploadError(
                f"Google Drive could not roll back public sharing (HTTP {response.status_code})."
            )
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Google Drive could not roll back public sharing.") from exc


async def download_media(access_token: str, file_id: str) -> tuple[bytes, str]:
    try:
        async with httpx.AsyncClient(timeout=180) as client:
            async with client.stream(
                "GET",
                f"https://www.googleapis.com/drive/v3/files/{file_id}",
                params={"alt": "media", "supportsAllDrives": "true"},
                headers={"Authorization": f"Bearer {access_token}"},
            ) as response:
                if not response.is_success:
                    body = await response.aread()
                    _raise_for_drive_error(
                        httpx.Response(response.status_code, headers=response.headers, content=body)
                    )

                content_length = response.headers.get("Content-Length")
                if content_length:
                    try:
                        declared_size = int(content_length)
                    except ValueError:
                        declared_size = None
                    if declared_size is not None and declared_size > MAX_MEDIA_SIZE_BYTES:
                        raise GoogleDriveUploadError(
                            "This Drive media file exceeds the 25 MB viewing limit.",
                            status_code=413,
                        )

                content = bytearray()
                async for chunk in response.aiter_bytes():
                    content.extend(chunk)
                    if len(content) > MAX_MEDIA_SIZE_BYTES:
                        raise GoogleDriveUploadError(
                            "This Drive media file exceeds the 25 MB viewing limit.",
                            status_code=413,
                        )
                mime_type = response.headers.get("Content-Type", "application/octet-stream").split(";", 1)[0]
                return bytes(content), mime_type
    except httpx.RequestError as exc:
        raise GoogleDriveUploadError("Could not retrieve the media from Google Drive.") from exc


def _raise_for_drive_error(response: httpx.Response) -> None:
    if response.is_success:
        return
    try:
        message = response.json().get("error", {}).get("message")
    except ValueError:
        message = None
    if response.status_code in {401, 403}:
        detail = f": {message}" if isinstance(message, str) and message else ""
        raise GoogleDriveUploadError(
            f"Google Drive authorization failed{detail}. Reconnect your Google account and verify folder access.",
            status_code=403,
        )
    detail = f": {message}" if isinstance(message, str) and message else ""
    raise GoogleDriveUploadError(f"Google Drive rejected the request (HTTP {response.status_code}){detail}")

import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import httpx
from fastapi import FastAPI

from app.api.routes import _sessions, router


class PrivateDriveMediaRouteTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        app = FastAPI()
        app.include_router(router, prefix="/api/v1")
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        )
        self.destination = {
            "photos": [
                {"source": "google_drive", "drive_file_id": "abcdefghij"},
            ],
        }

    async def asyncTearDown(self):
        await self.client.aclose()
        _sessions.pop("test-admin-token", None)

    async def test_private_media_requires_admin_and_drive_authorization(self):
        response = await self.client.get(
            "/api/v1/admin/travel/mumbai/media/abcdefghij",
            headers={"X-Google-Drive-Access-Token": "drive-token"},
        )
        self.assertEqual(response.status_code, 401)

        _sessions["test-admin-token"] = datetime.now(timezone.utc) + timedelta(minutes=5)
        with patch("app.api.routes.repository", return_value=Mock(get_destination=Mock(return_value=self.destination))):
            response = await self.client.get(
                "/api/v1/admin/travel/mumbai/media/abcdefghij",
                headers={"Authorization": "Bearer test-admin-token"},
            )

        self.assertEqual(response.status_code, 428)
        self.assertIn("Connect Google Drive", response.json()["detail"])

    async def test_private_media_only_downloads_file_ids_attached_to_the_city(self):
        _sessions["test-admin-token"] = datetime.now(timezone.utc) + timedelta(minutes=5)
        destination_repository = Mock(get_destination=Mock(return_value=self.destination))
        download = AsyncMock(return_value=(b"private-media", "image/jpeg"))
        headers = {
            "Authorization": "Bearer test-admin-token",
            "X-Google-Drive-Access-Token": "drive-token",
        }

        with (
            patch("app.api.routes.repository", return_value=destination_repository),
            patch("app.api.routes.download_drive_media", download),
        ):
            unrelated = await self.client.get(
                "/api/v1/admin/travel/mumbai/media/zzzzzzzzzz",
                headers=headers,
            )
            private_media = await self.client.get(
                "/api/v1/admin/travel/mumbai/media/abcdefghij",
                headers=headers,
            )

        self.assertEqual(unrelated.status_code, 404)
        download.assert_awaited_once_with("drive-token", "abcdefghij")
        self.assertEqual(private_media.status_code, 200)
        self.assertEqual(private_media.content, b"private-media")
        self.assertEqual(private_media.headers["cache-control"], "private, no-store")
        self.assertEqual(private_media.headers["content-type"], "image/jpeg")

    async def test_drive_file_picker_attaches_public_media_to_city_album(self):
        _sessions["test-admin-token"] = datetime.now(timezone.utc) + timedelta(minutes=5)

        class FakeRepository:
            def __init__(self):
                self.destination = {"photos": []}

            def get_destination(self, _slug):
                return self.destination

            def append_photos_to_destination(self, _slug, photos):
                self.destination["photos"].extend(photos)
                return {"id": "existing-visit"}

        destination_repository = FakeRepository()
        metadata = {
            "id": "abcdefghij",
            "name": "photo.png",
            "mimeType": "image/png",
            "size": "4096",
            "parents": ["configured-folder"],
            "webViewLink": "https://drive.google.com/file/d/abcdefghij/view",
        }
        settings = SimpleNamespace(
            google_drive_folder_id="configured-folder",
            google_drive_thumbnail_url_template="https://drive.google.com/thumbnail?id={file_id}&sz=w1600",
        )
        make_public = AsyncMock(return_value="public-permission")

        with (
            patch("app.api.routes.repository", return_value=destination_repository),
            patch("app.api.routes.get_settings", return_value=settings),
            patch("app.api.routes.get_drive_file_metadata", AsyncMock(return_value=metadata)),
            patch("app.api.routes.make_drive_media_public", make_public),
        ):
            response = await self.client.post(
                "/api/v1/admin/travel/coorg-karnataka-india/drive-files",
                headers={
                    "Authorization": "Bearer test-admin-token",
                    "X-Google-Drive-Access-Token": "drive-token",
                },
                json={"file_ids": ["abcdefghij"]},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["added_count"], 1)
        self.assertEqual(response.json()["destination"]["photos"][0]["drive_file_id"], "abcdefghij")
        make_public.assert_awaited_once_with("drive-token", "abcdefghij")
        self.assertEqual(len(destination_repository.destination["photos"]), 1)


if __name__ == "__main__":
    unittest.main()

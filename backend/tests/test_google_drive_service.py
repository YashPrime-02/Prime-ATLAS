import unittest
from unittest.mock import patch

import httpx

from app.services.google_drive_service import (
    GoogleDriveUploadError,
    _raise_for_drive_error,
    download_media,
    list_folder_media,
    make_media_public,
    upload_media,
)


class MockDriveClient:
    def __init__(self, responses):
        self.responses = iter(responses)
        self.calls = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    async def post(self, url, **kwargs):
        self.calls.append(("POST", url, kwargs))
        return next(self.responses)

    async def put(self, url, **kwargs):
        self.calls.append(("PUT", url, kwargs))
        return next(self.responses)


class GoogleDriveServiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_uses_resumable_upload_and_shared_drive_support(self):
        client = MockDriveClient([
            httpx.Response(200, headers={"Location": "https://www.googleapis.com/upload/session/1"}),
            httpx.Response(200, json={"id": "drive-file-id", "webViewLink": "https://drive.google.com/file/d/drive-file-id/view"}),
        ])

        with patch("app.services.google_drive_service.httpx.AsyncClient", return_value=client):
            result = await upload_media(
                "short-lived-token",
                "folder-id",
                "trip.jpg",
                "image/jpeg",
                b"\xff\xd8\xffphoto",
            )

        self.assertEqual(result["id"], "drive-file-id")
        self.assertEqual([call[0] for call in client.calls], ["POST", "PUT"])
        self.assertEqual(client.calls[0][2]["params"]["uploadType"], "resumable")
        self.assertEqual(client.calls[0][2]["params"]["supportsAllDrives"], "true")
        self.assertEqual(client.calls[0][2]["json"]["parents"], ["folder-id"])
        self.assertEqual(client.calls[1][1], "https://www.googleapis.com/upload/session/1")

    def test_maps_expired_google_authorization_to_forbidden(self):
        response = httpx.Response(
            401,
            json={"error": {"message": "Invalid Credentials"}},
        )

        with self.assertRaises(GoogleDriveUploadError) as raised:
            _raise_for_drive_error(response)

        self.assertEqual(raised.exception.status_code, 403)
        self.assertIn("Reconnect your Google account", str(raised.exception))

    async def test_download_ignores_malformed_content_length_and_streams_safely(self):
        async def handler(_request):
            return httpx.Response(
                200,
                headers={"Content-Length": "not-a-number", "Content-Type": "image/jpeg"},
                content=b"\xff\xd8\xffphoto",
            )

        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        with patch("app.services.google_drive_service.httpx.AsyncClient", return_value=client):
            content, mime_type = await download_media("short-lived-token", "drive-file-id")

        self.assertEqual(content, b"\xff\xd8\xffphoto")
        self.assertEqual(mime_type, "image/jpeg")

    async def test_lists_folder_files_using_the_authorized_drive_token(self):
        requests = []

        async def handler(request):
            requests.append(request)
            return httpx.Response(200, json={"files": [{"id": "abcdefghij", "name": "photo.png"}]})

        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        with patch("app.services.google_drive_service.httpx.AsyncClient", return_value=client):
            files = await list_folder_media("short-lived-token", "folder-id")

        self.assertEqual(files[0]["id"], "abcdefghij")
        self.assertEqual(requests[0].headers["Authorization"], "Bearer short-lived-token")
        self.assertIn("'folder-id' in parents", requests[0].url.params["q"])

    async def test_makes_media_public_only_with_viewer_permission(self):
        requests = []

        async def handler(request):
            requests.append(request)
            if request.method == "GET":
                return httpx.Response(200, json={"permissions": []})
            return httpx.Response(200, json={"id": "anyone-permission"})

        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        with patch("app.services.google_drive_service.httpx.AsyncClient", return_value=client):
            permission_id = await make_media_public("short-lived-token", "abcdefghij")

        self.assertEqual(permission_id, "anyone-permission")
        self.assertEqual(len(requests), 2)
        self.assertEqual(requests[1].read(), b'{"type":"anyone","role":"reader"}')


if __name__ == "__main__":
    unittest.main()

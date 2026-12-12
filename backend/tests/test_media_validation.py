import unittest

from app.services.media_validation import (
    MAX_MEDIA_SIZE_BYTES,
    MediaTooLargeError,
    UnsupportedMediaError,
    validate_media_file,
)


class MediaValidationTests(unittest.TestCase):
    def test_accepts_supported_image_and_video_signatures(self):
        samples = {
            "photo.jpg": b"\xff\xd8\xffdata",
            "photo.png": b"\x89PNG\r\n\x1a\ndata",
            "photo.webp": b"RIFF0000WEBPdata",
            "photo.avif": b"0000ftypavifdata",
            "photo.gif": b"GIF89adata",
            "photo.bmp": b"BMdata",
            "clip.mp4": b"0000ftypisomdata",
            "clip.webm": b"\x1a\x45\xdf\xa3data",
        }

        for filename, content in samples.items():
            with self.subTest(filename=filename):
                mime_type, media_type = validate_media_file(filename, content)
                self.assertEqual(media_type, "video" if filename.endswith((".mp4", ".webm")) else "image")
                self.assertTrue(mime_type.startswith(media_type + "/"))

    def test_rejects_mismatched_or_unsupported_files(self):
        with self.assertRaises(UnsupportedMediaError):
            validate_media_file("photo.jpg", b"not an image")
        with self.assertRaises(UnsupportedMediaError):
            validate_media_file("archive.zip", b"PK\x03\x04data")

    def test_rejects_files_over_the_limit(self):
        with self.assertRaises(MediaTooLargeError):
            validate_media_file("clip.mp4", b"\x00" * (MAX_MEDIA_SIZE_BYTES + 1))


if __name__ == "__main__":
    unittest.main()

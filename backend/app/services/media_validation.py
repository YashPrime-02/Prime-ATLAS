from pathlib import PurePosixPath


MAX_MEDIA_SIZE_BYTES = 25 * 1024 * 1024

MEDIA_TYPES = {
    ".jpg": ("image/jpeg", "image"),
    ".jpeg": ("image/jpeg", "image"),
    ".png": ("image/png", "image"),
    ".webp": ("image/webp", "image"),
    ".avif": ("image/avif", "image"),
    ".gif": ("image/gif", "image"),
    ".bmp": ("image/bmp", "image"),
    ".mp4": ("video/mp4", "video"),
    ".webm": ("video/webm", "video"),
}


class MediaTooLargeError(ValueError):
    pass


class UnsupportedMediaError(ValueError):
    pass


def validate_media_file(filename: str, content: bytes) -> tuple[str, str]:
    if len(content) > MAX_MEDIA_SIZE_BYTES:
        raise MediaTooLargeError("Each image or video must be 25 MB or smaller.")
    if not content:
        raise UnsupportedMediaError("The selected file is empty.")

    extension = PurePosixPath(filename.replace("\\", "/")).suffix.lower()
    media_type = MEDIA_TYPES.get(extension)
    if not media_type or not _matches_signature(extension, content):
        raise UnsupportedMediaError(
            "Unsupported or invalid media file. Use JPG, PNG, WebP, AVIF, GIF, BMP, MP4, or WebM."
        )
    return media_type


def _matches_signature(extension: str, content: bytes) -> bool:
    if extension in {".jpg", ".jpeg"}:
        return content.startswith(b"\xff\xd8\xff")
    if extension == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if extension == ".webp":
        return content.startswith(b"RIFF") and content[8:12] == b"WEBP"
    if extension == ".avif":
        return content[4:8] == b"ftyp" and b"avif" in content[8:32]
    if extension == ".gif":
        return content.startswith((b"GIF87a", b"GIF89a"))
    if extension == ".bmp":
        return content.startswith(b"BM")
    if extension == ".mp4":
        return content[4:8] == b"ftyp"
    if extension == ".webm":
        return content.startswith(b"\x1a\x45\xdf\xa3")
    return False

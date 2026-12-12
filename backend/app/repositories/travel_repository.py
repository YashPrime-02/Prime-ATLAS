import json
import threading
from pathlib import Path
from typing import Any


class TravelRepository:
    """Small JSON-backed repository; replace this class with SQL later if needed."""

    def __init__(self, file_path: str):
        self.path = Path(file_path).resolve()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        if not self.path.exists():
            self.path.write_text("[]", encoding="utf-8")

    def list_entries(self) -> list[dict[str, Any]]:
        with self._lock:
            return json.loads(self.path.read_text(encoding="utf-8"))

    def add_entry(self, entry: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            items = json.loads(self.path.read_text(encoding="utf-8"))
            items.append(entry)
            self.path.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
        return entry

    def get_destination(self, slug: str) -> dict[str, Any] | None:
        entries = [item for item in self.list_entries() if item["slug"] == slug]
        if not entries:
            return None
        entries.sort(key=lambda item: item["visited_on"], reverse=True)
        first = entries[0]
        photos = []
        for entry in entries:
            for photo in entry.get("photos", []):
                photos.append({**photo, "visited_on": entry["visited_on"], "description": entry.get("description", ""),
                               "altitude_m": entry.get("altitude_m"), "transport_modes": entry.get("transport_modes", [])})
        photos.sort(key=lambda photo: photo.get("visited_on", ""), reverse=True)
        return {
            "slug": slug,
            "country": first["country"],
            "state": first["state"],
            "city": first["city"],
            "latitude": first.get("latitude"),
            "longitude": first.get("longitude"),
            "visit_count": len(entries),
            "photo_count": len(photos),
            "photos": photos,
        }

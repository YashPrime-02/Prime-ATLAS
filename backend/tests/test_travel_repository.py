import json
import tempfile
import unittest
from pathlib import Path

from app.repositories.travel_repository import TravelRepository


class TravelRepositoryTests(unittest.TestCase):
    def test_appends_media_to_latest_visit_without_creating_a_visit(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            data_file = Path(temporary_directory) / "travel.json"
            data_file.write_text(json.dumps([
                {
                    "id": "older",
                    "slug": "mumbai-maharashtra-india",
                    "visited_on": "2024-01-01",
                    "country": "India",
                    "state": "Maharashtra",
                    "city": "Mumbai",
                    "photos": [],
                },
                {
                    "id": "newer",
                    "slug": "mumbai-maharashtra-india",
                    "visited_on": "2025-01-01",
                    "country": "India",
                    "state": "Maharashtra",
                    "city": "Mumbai",
                    "photos": [],
                },
            ]), encoding="utf-8")
            repository = TravelRepository(str(data_file))

            appended = repository.append_photos_to_destination(
                "mumbai-maharashtra-india",
                [{"drive_file_id": "drive-file-id", "source": "google_drive"}],
            )
            visits = json.loads(data_file.read_text(encoding="utf-8"))

        self.assertEqual(appended["id"], "newer")
        self.assertEqual(len(visits), 2)
        self.assertEqual(visits[0]["photos"], [])
        self.assertEqual(visits[1]["photos"], [{"drive_file_id": "drive-file-id", "source": "google_drive"}])


if __name__ == "__main__":
    unittest.main()

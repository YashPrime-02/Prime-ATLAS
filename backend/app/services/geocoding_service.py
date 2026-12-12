import time
from typing import Any

import httpx

from app.core.config import get_settings


def _key(value: str) -> str:
    return "".join(character.casefold() for character in value if character.isalnum())


_PLACE_ALIASES = {"coorg": "Madikeri", "kodagu": "Madikeri", "coorgkodagu": "Madikeri"}


class GeocodingService:
    """Resolves a saved city to WGS84 coordinates; lookup failure never blocks saving."""

    _cache: dict[tuple[str, str, str], tuple[float, dict[str, float]]] = {}
    _cache_ttl_seconds = 60 * 60 * 24

    def __init__(self):
        self.settings = get_settings()

    async def resolve_city(self, country: str, state: str, city: str) -> dict[str, float] | None:
        cache_key = (_key(country), _key(state), _key(city))
        cached = self._cache.get(cache_key)
        if cached and time.monotonic() - cached[0] < self._cache_ttl_seconds:
            return dict(cached[1])

        search_city = _PLACE_ALIASES.get(_key(city), city)
        try:
            async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
                response = await client.get(
                    self.settings.geocoding_api_url,
                    params={"name": f"{search_city}, {state}", "count": 10, "language": "en", "format": "json"},
                )
                response.raise_for_status()
                body: Any = response.json()
        except (httpx.HTTPError, ValueError):
            return None

        results = body.get("results") if isinstance(body, dict) else None
        if not isinstance(results, list) or not results:
            return None

        result_items = [item for item in results if isinstance(item, dict)]
        country_matches = [item for item in result_items if _key(str(item.get("country", ""))) == _key(country)]
        exact_matches = [
            item for item in country_matches
            if _key(str(item.get("admin1", ""))) == _key(state)
        ]
        candidates = exact_matches or country_matches
        if not candidates:
            return None

        # Prefer a city/place record with exact normalized name; otherwise use the
        # best-ranked result only when the country and, when available, region match.
        exact_city = [item for item in candidates if _key(str(item.get("name", ""))) == _key(search_city)]
        candidate = (exact_city or candidates)[0]
        try:
            coordinates = {
                "latitude": float(candidate["latitude"]),
                "longitude": float(candidate["longitude"]),
            }
        except (KeyError, TypeError, ValueError):
            return None

        self._cache[cache_key] = (time.monotonic(), coordinates)
        return coordinates

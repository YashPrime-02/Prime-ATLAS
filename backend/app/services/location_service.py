import time
from typing import Any

import httpx
from fastapi import HTTPException

from app.core.config import get_settings
from app.services.map_service import MapService


class LocationService:
    """Normalizes location-provider responses and keeps a short-lived in-process cache."""

    _cache: dict[tuple[str, ...], tuple[float, list[str]]] = {}
    _cache_ttl_seconds = 60 * 60 * 12

    def __init__(self):
        self.settings = get_settings()

    @classmethod
    def _cached(cls, key: tuple[str, ...]) -> list[str] | None:
        item = cls._cache.get(key)
        if not item:
            return None
        created_at, values = item
        if time.monotonic() - created_at > cls._cache_ttl_seconds:
            cls._cache.pop(key, None)
            return None
        return list(values)

    @classmethod
    def _remember(cls, key: tuple[str, ...], values: list[str]) -> list[str]:
        cls._cache[key] = (time.monotonic(), list(values))
        return values

    async def _get(self, path: str = "", params: dict[str, str] | None = None) -> Any:
        # COUNTRIES_API_BASE_URL should end at /api/v0.1/countries.
        url = f"{self.settings.countries_api_base_url.rstrip('/')}/{path.lstrip('/')}"
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
                response = await client.get(url, params=params or {})
                response.raise_for_status()
                body = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="Location provider is temporarily unavailable. Try again in a moment.") from exc

        if isinstance(body, dict) and body.get("error") is True:
            raise HTTPException(status_code=502, detail=body.get("msg") or "Location provider returned an error")
        return body.get("data", []) if isinstance(body, dict) else body

    async def _post(self, path: str, payload: dict[str, str]) -> Any:
        """Fallback for provider resources exposed through POST rather than GET /q."""
        url = f"{self.settings.countries_api_base_url.rstrip('/')}/{path.lstrip('/')}"
        try:
            async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
                response = await client.post(url, json=payload)
                response.raise_for_status()
                body = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="Location provider is temporarily unavailable. Try again in a moment.") from exc

        if isinstance(body, dict) and body.get("error") is True:
            raise HTTPException(status_code=502, detail=body.get("msg") or "Location provider returned an error")
        return body.get("data", []) if isinstance(body, dict) else body

    @staticmethod
    def _names(value: Any, preferred_keys: tuple[str, ...]) -> list[str]:
        if isinstance(value, dict):
            for key in preferred_keys:
                if isinstance(value.get(key), list):
                    value = value[key]
                    break
        if not isinstance(value, list):
            return []

        names: list[str] = []
        seen: set[str] = set()
        for item in value:
            if isinstance(item, str):
                name = item.strip()
            elif isinstance(item, dict):
                name = next((str(item.get(key, "")).strip() for key in preferred_keys + ("name", "country", "state", "city", "label") if item.get(key)), "")
            else:
                name = ""
            folded = name.casefold()
            if name and folded not in seen:
                names.append(name)
                seen.add(folded)
        return sorted(names, key=str.casefold)

    @staticmethod
    def _feature_name(feature: dict[str, Any]) -> str:
        props = feature.get("properties") or {}
        for key in ("shapeName", "ST_NM", "NAME_1", "name", "state"):
            value = props.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
        return ""

    async def countries(self) -> list[str]:
        key = ("countries",)
        cached = self._cached(key)
        if cached is not None:
            return cached
        try:
            data = await self._get()
            names = self._names(data, ("country", "name"))
            if not names:
                raise HTTPException(status_code=502, detail="The location provider returned an empty country list")
            return self._remember(key, names)
        except HTTPException:
            cached = self._cache.get(key)
            if cached:
                return list(cached[1])
            raise

    async def states(self, country: str) -> list[str]:
        key = ("states", country.casefold())
        cached = self._cached(key)
        if cached is not None:
            return cached

        is_india = country.casefold().strip() in {"india", "in", "ind"}

        # India uses the same fetched GeoJSON boundaries as the map. This keeps
        # the dropdown and map in lockstep and prevents a bad provider response
        # from accidentally returning the worldwide country list as regions.
        if is_india:
            try:
                geojson = await MapService().get_india_states()
                names = self._names(
                    [self._feature_name(feature) for feature in geojson.get("features", [])],
                    ("name",),
                )
                if names:
                    return self._remember(key, names)
            except HTTPException:
                pass

        try:
            # The /q route is country-scoped. The unfiltered /states route returns
            # records for every country, which caused the original dropdown defect.
            data = await self._get("states/q", {"country": country})
            names = self._names(data, ("states", "subdivisions", "name"))
            if names:
                return self._remember(key, names)
        except HTTPException:
            pass

        cached = self._cache.get(key)
        if cached:
            return list(cached[1])
        raise HTTPException(status_code=502, detail=f"State or region data is unavailable for {country}")

    async def cities(self, country: str, state: str) -> list[str]:
        key = ("cities", country.casefold(), state.casefold())
        cached = self._cached(key)
        if cached is not None:
            return cached
        try:
            # CountriesNow documents state-scoped city lookup as POST /state/cities.
            data = await self._post("state/cities", {"country": country, "state": state})
            names = self._names(data, ("cities", "name"))
            if not names:
                raise HTTPException(status_code=502, detail=f"No cities were returned for {state}, {country}")
            return self._remember(key, names)
        except HTTPException:
            cached = self._cache.get(key)
            if cached:
                return list(cached[1])
            raise

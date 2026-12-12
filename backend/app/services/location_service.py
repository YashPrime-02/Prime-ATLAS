import httpx
from fastapi import HTTPException
from app.core.config import get_settings


class LocationService:
    def __init__(self):
        self.settings = get_settings()

    async def _get(self, path: str = "", params: dict | None = None):
        url = f"{self.settings.countries_api_base_url.rstrip('/')}/{path.lstrip('/')}"
        try:
            async with httpx.AsyncClient(timeout=18) as client:
                response = await client.get(url, params=params or {})
                response.raise_for_status()
                body = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="Location provider is temporarily unavailable") from exc
        if body.get("error"):
            raise HTTPException(status_code=502, detail=body.get("msg", "Location provider returned an error"))
        return body.get("data", [])

    async def countries(self):
        return await self._get()

    async def states(self, country: str):
        return await self._get("states/", {"country": country})

    async def cities(self, country: str, state: str):
        return await self._get("state/cities/", {"country": country, "state": state})

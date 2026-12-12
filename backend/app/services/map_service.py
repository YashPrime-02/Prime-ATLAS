import json
from pathlib import Path
import httpx
from fastapi import HTTPException
from app.core.config import get_settings


class MapService:
    async def get_india_states(self):
        settings = get_settings()
        cache_path = Path(settings.map_cache_file).resolve()
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        if cache_path.exists():
            try:
                return json.loads(cache_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                cache_path.unlink(missing_ok=True)
        try:
            async with httpx.AsyncClient(timeout=25, follow_redirects=True) as client:
                response = await client.get(settings.india_geojson_url)
                response.raise_for_status()
                geojson = response.json()
            if geojson.get("type") != "FeatureCollection":
                raise ValueError("Map source did not return a GeoJSON FeatureCollection")
            cache_path.write_text(json.dumps(geojson), encoding="utf-8")
            return geojson
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="India map boundary data could not be loaded") from exc

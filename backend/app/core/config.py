from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    countries_api_base_url: str = "https://countriesnow.space/api/v0.1/countries"
    india_geojson_url: str = "https://cdn.jsdelivr.net/gh/udit-001/india-maps-data@2884453/geojson/india.geojson"
    admin_username: str = "atlas-admin"
    admin_password: str = "change-this-password"
    cors_origins: str = "http://localhost:5173"
    data_file: str = "./data/travel.json"
    upload_dir: str = "./uploads"
    map_cache_file: str = "./data/india-states.geojson"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

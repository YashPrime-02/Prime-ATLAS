from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    countries_api_base_url: str
    india_geojson_url: str
    geocoding_api_url: str = "https://geocoding-api.open-meteo.com/v1/search"
    google_drive_thumbnail_url_template: str = "https://drive.google.com/thumbnail?id={file_id}&sz=w1600"
    google_drive_folder_id: str = "1TJR17pzgy_rwSaydj-Jst1TfgGoJrKCi"
    admin_username: str
    admin_password: str
    cors_origins: str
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

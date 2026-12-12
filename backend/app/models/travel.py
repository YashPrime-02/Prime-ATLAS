from datetime import date
from pydantic import BaseModel, Field


class TravelEntry(BaseModel):
    id: str
    slug: str
    country: str
    state: str
    city: str
    visited_on: date
    description: str = ""
    altitude_m: float | None = None
    latitude: float | None = None
    longitude: float | None = None
    transport_modes: list[str] = Field(default_factory=list)
    photos: list[dict] = Field(default_factory=list)


class TravelEntryPayload(BaseModel):
    country: str
    state: str
    city: str
    visited_on: date
    description: str = ""
    altitude_m: float | None = None
    transport_modes: list[str] = Field(default_factory=list)
    photo_links: list[str] = Field(default_factory=list)


class AdminLogin(BaseModel):
    username: str
    password: str


class DriveFilesRequest(BaseModel):
    file_ids: list[str] = Field(min_length=1, max_length=50)

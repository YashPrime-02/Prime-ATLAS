# Elsewhere — Personal Travel Atlas

A React + Tailwind + GSAP frontend backed by a small FastAPI service. It starts without a database: destination metadata is stored in a JSON file and uploaded photos are stored on disk.

## Project structure

```text
travel-atlas-starter/
├── backend/
│   ├── app/
│   │   ├── api/             # HTTP routes
│   │   ├── core/            # Environment-driven configuration
│   │   ├── models/          # Request/data models
│   │   ├── repositories/    # JSON persistence
│   │   └── services/        # Location provider + map boundary proxy
│   ├── data/                # JSON store + cached GeoJSON (created at runtime)
│   └── uploads/             # Uploaded photos (created at runtime)
└── frontend/
    └── src/
        ├── components/      # Header, map, modal, loader
        ├── pages/           # Atlas home + destination gallery
        ├── services/        # Backend API client
        └── styles/          # Tailwind import + custom visual system
```

## Run locally

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Set a private `ADMIN_PASSWORD` in `backend/.env` before using the admin modal. The example value is a placeholder only.

### 2. Frontend

In another terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

## Current implementation

- India map boundary is fetched by FastAPI from `INDIA_GEOJSON_URL` and cached locally on first request.
- Country, state, and city options are loaded from CountriesNow through backend proxy endpoints. No provider URL or API key is placed in browser code.
- Admin credentials are checked by FastAPI. The browser receives a short-lived bearer token only after login.
- Visit records are persisted in `backend/data/travel.json`.
- Uploaded images are stored in `backend/uploads/` and exposed by FastAPI's static file route.
- Each destination page groups visits by city + state and paginates photographs at 12 per page.
- GSAP is used for the landing intro, map zoom transition, and gallery reveals. State shapes and image cards have hover treatments.

## Next build milestones

1. **Geographic consistency:** validate provider state/city names against map GeoJSON names and introduce a canonical location ID mapping; the external city provider is community-curated and should be treated as a convenience source, not a government authority.
2. **True Earth fly-in:** add a Three.js / `three-globe` globe with a geocoding source for city coordinates, then transition from globe to state map to destination gallery.
3. **Production media:** move uploaded photos to object storage and generate thumbnails; the current disk storage is intended for local development or a persistent single server.
4. **Security:** replace in-memory sessions with signed/rotating sessions, add rate limiting and image size/type validation before public deployment.
5. **Optional database:** move the repository implementation to PostgreSQL when you need multi-device editing, backup workflows, search, or concurrent admins. The API/service boundaries can remain stable.

## API contract

- `GET /api/v1/health`
- `GET /api/v1/travel`
- `GET /api/v1/travel/{slug}`
- `GET /api/v1/locations/countries`
- `GET /api/v1/locations/states?country=India`
- `GET /api/v1/locations/cities?country=India&state=Karnataka`
- `GET /api/v1/map/india-states`
- `POST /api/v1/admin/login`
- `POST /api/v1/admin/travel` (multipart form with `payload` JSON and repeated `images` files; bearer token required)

### Data-source notes

The India boundary URL is pinned to a commit of the community-curated `udit-001/india-maps-data` GeoJSON collection. The repo states the map is curated from public sources and is intended for personal use; it is not an official surveying authority. CountriesNow is also community-curated and its own documentation warns that the data is not guaranteed complete or correct. Before publishing the atlas publicly, verify state names/boundaries and country-state-city coverage, and retain the source attribution/usage terms.

Map boundary data is loaded from the community collection maintained at [udit-001/india-maps-data](https://github.com/udit-001/india-maps-data). Keep the attribution visible in a public release and verify its current license/data provenance before redistribution.

# Prime ElseWorlds — Personal Travel Atlas

A cinematic personal travel atlas built with React, Tailwind CSS, GSAP, Three.js and FastAPI. It begins without a relational database: visit metadata is persisted in a JSON file and uploaded photos/videos are stored in Google Drive.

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
│   └── uploads/             # Legacy local photo uploads (created at runtime)
└── frontend/
    └── src/
        ├── components/      # Header, 3D globe, extruded map, modal, loader
        ├── pages/           # Atlas home + destination gallery
        ├── services/        # Backend API client
        └── styles/          # Tailwind import + cinematic UI system
```

## Run locally

Run the backend and frontend in separate terminals and keep both running while using the app.

### 1. Backend

```powershell
# Run from the repository root.
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# Create backend\.env locally and configure the required settings below.
uvicorn app.main:app --reload --port 8000
```

Set private `ADMIN_USERNAME` and `ADMIN_PASSWORD` values in `backend/.env` before using the admin modal. To enable Drive access, enable the Google Drive API, create a Google OAuth web client, and set its client ID as `VITE_GOOGLE_OAUTH_CLIENT_ID` in `frontend/.env.local` (Git-ignored). This browser token flow uses only the client ID; never put the client-secret JSON in frontend code or commit it. Add the local frontend origin (`http://localhost:5173`) and any deployed site origin to the OAuth client's authorized JavaScript origins, and add your account as a test user while the consent screen is in testing. `GOOGLE_DRIVE_FOLDER_ID` defaults to the folder ID provided for this atlas. Uploaded and attached media files are individually set to “Anyone with the link — Viewer” so visitors can view them; the Drive folder itself is not made public. Do not upload sensitive media.

### 2. Frontend

```powershell
cd frontend
npm install
# Create frontend\.env with the VITE_* settings listed below.
npm run dev
```

Open `http://localhost:5173`.

## Current implementation

- Three.js renders an animated 3D globe in the opening scene using NASA Blue Marble imagery; full source credits are available from the footer.
- GSAP + ScrollTrigger animate page sections in 3D as the user scrolls; map-to-city transitions also rotate and zoom the globe to saved coordinates.
- An India-only 3D-styled map uses GeoJSON state boundaries, highlights visited regions in orange, and marks saved cities with blue glowing pins.
- Hovering a state shows cities already recorded in that state. Geocoded destination pins can be clicked directly; clicking a state with several visits opens a city selector.
- Selecting a destination runs a state-map zoom and an animated 3D globe fly-in to the saved coordinates before opening the destination gallery.
- Clicking an unvisited state opens the admin flow with that state preselected.
- Country options are fetched from CountriesNow through FastAPI.
- India state/region options are derived from the same fetched GeoJSON boundaries as the map, so dropdown names always match the plotted regions. Other countries use CountriesNow’s country-scoped `GET /states/q` route; India can use that route as a fallback if GeoJSON is unavailable.
- City options are fetched through CountriesNow’s documented `POST /state/cities` route, with the country and state in the JSON body.
- On save, the backend resolves the city + region to WGS84 coordinates through Open-Meteo Geocoding and stores latitude/longitude. A geocoding outage does not block saving.
- Location responses are normalized, deduplicated and cached in-process for 12 hours. A failed request can use the last successful in-process response.
- Admin credentials are checked by FastAPI. The browser stores the bearer session in `sessionStorage` for the current tab, validates it when restored, and expires it after eight hours.
- The shared header provides admin sign-in, the current user, sign-out, and a welcome notification. The `admin` username displays as Yash Mishra.
- Admin form supports drag-and-drop and file-picker uploads for JPG/JPEG, PNG, WebP, AVIF, GIF, BMP, MP4, and WebM files (up to 25 MB each), plus multiple individual Google Drive image links (one per line).
- New images and videos upload directly to the configured Google Drive folder using your Google account after you connect it in the upload dialog. City pages provide admin-only actions to upload from a device or choose existing files from Drive and attach them to the album without creating another visit.
- Upload and attachment actions require an admin session and Google Drive authorization. Each media file attached this way is shared as “Anyone with the link — Viewer” so all site visitors can see it. Drive links in the new-memory form must already be publicly viewable. Drive links are accepted only from `drive.google.com` file URLs; folder links are not supported as individual photo links.
- Visit records are persisted in `backend/data/travel.json`; new media is stored in Google Drive. Previously uploaded local media remains in `backend/uploads/`.
- Destination pages group visits by city + state + country and paginate photographs at 12 per page.
- Destination heroes automatically rotate through Wikimedia Commons photos of curated famous landmarks when available. Artist, license, and source are shown for each image; the album continues to show uploaded/linked memory photos.
- The footer's **Sources & copyrights** page lists the external imagery, data, and service providers used by the atlas.
- Admins can delete an individual visit or a whole destination. Deletion removes local uploaded files and atlas photo references; Google Drive originals are not deleted.

## Environment configuration

Configure these backend settings in `backend/.env`:

- `COUNTRIES_API_BASE_URL`
- `INDIA_GEOJSON_URL`
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD`
- `CORS_ORIGINS`
- `GOOGLE_DRIVE_FOLDER_ID` (defaults to the folder ID provided for this atlas)

`GEOCODING_API_URL` defaults to `https://geocoding-api.open-meteo.com/v1/search`. `GOOGLE_DRIVE_THUMBNAIL_URL_TEMPLATE` defaults to `https://drive.google.com/thumbnail?id={file_id}&sz=w1600`.

The frontend needs `VITE_API_BASE_URL` and `VITE_ASSET_BASE_URL`, `VITE_GOOGLE_OAUTH_CLIENT_ID` for direct Drive uploads, and `VITE_GOOGLE_DRIVE_THUMBNAIL_URL_TEMPLATE` for Drive link previews.

## API contract

- `GET /api/v1/health`
- `GET /api/v1/travel`
- `GET /api/v1/travel/{slug}`
- `GET /api/v1/locations/countries`
- `GET /api/v1/locations/states?country=India`
- `GET /api/v1/locations/cities?country=India&state=Karnataka`
- `GET /api/v1/map/india-states`
- `POST /api/v1/admin/login`
- `GET /api/v1/admin/session` (bearer token required)
- `POST /api/v1/admin/travel` (multipart form with `payload` JSON, repeated `images` files, and `drive_access_token` when uploading media; bearer token required)
- `GET /api/v1/admin/travel/{slug}/visits` (bearer token required)
- `DELETE /api/v1/admin/travel/{slug}/visits/{entry_id}` (bearer token required)
- `DELETE /api/v1/admin/travel/{slug}` (bearer token required)

## Notes and limitations

- CountriesNow is community-maintained and its location data should be treated as a convenience dataset, not as an official government gazetteer. The adapter uses the India map GeoJSON as its canonical state list, country-filtered `GET /states/q` for other countries (and an India fallback), and documented `POST /state/cities` for city lookup rather than the unfiltered/incorrect routes used by the initial starter.
- India state options fall back to the same fetched GeoJSON file as the visual map. Review boundary provenance and licensing before a public/commercial launch.
- City coordinates come from Open-Meteo Geocoding, based on GeoNames data. Add appropriate source attribution before a public launch.
- If a geocoding result cannot be resolved, the memory still saves and the transition falls back to the India view.
- Google Drive OAuth uses the `drive` scope and a short-lived access token held in browser memory only. A publicly deployed OAuth app may need Google verification for this restricted scope. Uploads are limited to 25 MB per file; supported types are JPG/JPEG, PNG, WebP, AVIF, GIF, BMP, MP4, and WebM.
- JSON persistence is intended for a single-server personal project. Use a persistent database if/when the atlas needs multi-device administration or production scale.
- Before exposing the app publicly, add rate limiting, stronger session management, image-size/content validation, HTTPS and secure backups.

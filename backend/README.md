# Travel Atlas API

## Run locally

```powershell
# Run these commands from the backend directory.
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Keep this terminal running. Start the frontend in a separate terminal; the browser needs the backend at `http://localhost:8000`.

Create a local `.env` file with your private admin credentials and the required settings listed in the root README. The geocoding and Google Drive thumbnail URL settings have built-in defaults.

The first map request downloads the India state GeoJSON from `INDIA_GEOJSON_URL` and caches it at `MAP_CACHE_FILE`. Location dropdown requests are proxied through FastAPI; the React application does not call the external provider directly.

Travel metadata is stored in `data/travel.json`. Uploaded images are stored in `uploads/`. This is suitable for a personal, single-instance project; use object storage and a database if you later need multiple writers, backups, or deployment across ephemeral instances.

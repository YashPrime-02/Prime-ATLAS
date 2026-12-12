# Travel Atlas API

## Run locally

```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

The first map request downloads the India state GeoJSON from `INDIA_GEOJSON_URL` and caches it at `MAP_CACHE_FILE`. Location dropdown requests are proxied through FastAPI; the React application does not call the external provider directly.

Travel metadata is stored in `data/travel.json`. Uploaded images are stored in `uploads/`. This is suitable for a personal, single-instance project; use object storage and a database if you later need multiple writers, backups, or deployment across ephemeral instances.

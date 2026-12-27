# Prime ElseWorlds — Personal Travel Atlas

Prime ElseWorlds is a cinematic, responsive travel atlas built with React and Vite. It presents personal journeys across India through an interactive globe, an India map with state and city markers, paginated destination journals, destination galleries, image previews, and animated travel storytelling.

The project is fully frontend-based: travel records, map boundaries, and media are bundled with the app. It does not require a backend, database, admin panel, upload service, or external content-management system.

## Highlights

- Interactive 3D globe and India travel map
- Leaflet map with visited-state, city-marker, coverage, and zoom controls
- Paginated journal/destination list
- Destination pages with city landmark galleries
- Full-screen image previews
- Responsive layouts for desktop, tablet, mobile, and iPhone safe areas
- GSAP-powered transitions and scroll animation
- Rotating travel quotes and RGB closing-section effects
- About/footer attribution for Yash Mishra
- Static, reproducible content managed in source

## Technology

- React 18
- Vite
- React Router
- Three.js
- Leaflet
- GSAP / ScrollTrigger
- Lucide React
- CSS

## Repository Structure

```text
Prime-ATLAS/
├── frontend/
│   ├── public/
│   │   ├── data/
│   │   │   └── blue-marble.jpg
│   │   ├── images/
│   │   │   └── destinations/
│   │   │       └── <destination-slug>/
│   │   └── prime-elseworlds-mark.svg
│   ├── src/
│   │   ├── components/
│   │   ├── data/
│   │   │   ├── travel.json
│   │   │   └── india-states.json
│   │   ├── pages/
│   │   ├── services/
│   │   └── styles/
│   ├── vercel.json
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Run Locally

### Requirements

- Node.js 18 or newer
- npm

### Install and start

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Production build

```powershell
cd frontend
npm run build
```

The optimized static output is written to `frontend/dist/`.

```powershell
npm run preview
```

Use the preview command to inspect the production build locally.

## Managing Atlas Content

### Destinations

Edit `frontend/src/data/travel.json` to update destination metadata and gallery image references.

Each destination is identified by a URL-safe `slug`, for example:

```text
lucknow-uttar-pradesh-india
```

Photos are stored by destination slug:

```text
frontend/public/images/destinations/lucknow-uttar-pradesh-india/
```

Reference those files from travel data using a public-root path:

```json
{
  "url": "/images/destinations/lucknow-uttar-pradesh-india/example.jpg",
  "filename": "example.jpg",
  "media_type": "image"
}
```

Use distinct, relevant images for each destination. Preserve original personal photos and avoid duplicating the same image across places unless intentional.

### India map

The bundled map boundary data is located at:

```text
frontend/src/data/india-states.json
```

Destination state/city display metadata comes from `travel.json`; update both only when changing region names or destination names.

## Vercel Deployment

Deploy with `frontend` as the Vercel Project Root Directory.

The included `frontend/vercel.json` configures:

- `npm run build` as the build command
- `dist` as the output directory
- Vite framework detection
- SPA rewrites to `index.html` for React Router routes

Recommended Vercel settings:

1. Import the repository.
2. Set **Root Directory** to `frontend`.
3. Keep framework preset as **Vite**.
4. Use `npm run build` for the build command.
5. Use `dist` for the output directory.

Do not also add a repository-root `vercel.json` unless the Vercel project root is changed to the repository root.

## Credits and Attribution

The app includes source/copyright information in the in-app **Sources & copyrights** page. Review image licenses and attribution requirements before publishing externally sourced photographs.

Prime ElseWorlds is designed, developed, and maintained by Yash Mishra.

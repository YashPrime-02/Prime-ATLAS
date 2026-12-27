# Prime ElseWorlds — Interactive Personal Travel Atlas

Prime ElseWorlds is an interactive travel atlas for exploring personal journeys across India. Built with React and Vite, it combines an immersive 3D globe, animated destination maps, and cinematic destination galleries to turn travel stories, places, and memories into a visually engaging digital experience.

## Key Features

- Interactive 3D globe with animated exploration
- India travel map built from bundled GeoJSON boundaries
- Cinematic destination pages and travel galleries
- GSAP-powered transitions and scroll animations
- Fully bundled travel content, imagery, and map data
- Responsive React interface for desktop and mobile
- No backend service or external content-management system required

## Technology Stack

- React
- Vite
- Three.js
- Leaflet
- GSAP
- JavaScript
- CSS

## Project Structure

```text
frontend/
├── public/
│   ├── images/
│   │   └── destinations/
│   │       └── <destination-slug>/  # Images grouped by destination
│   └── data/          # Shared imagery and other public data
└── src/
    ├── components/    # Interactive atlas and layout components
    ├── data/          # Travel records and India GeoJSON
    ├── pages/         # Atlas, destination, and credits pages
    ├── services/      # Client-side data access
    └── styles/        # Responsive visual and animation styles
```

## Run Locally

### Prerequisites

- Node.js
- npm

### Start the development server

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in a browser.

## Content Management

Travel destinations and visits are included directly in the frontend, making the atlas simple to host and easy to maintain.

- Edit `frontend/src/data/travel.json` to update destinations, visits, descriptions, or media references.
- Add replacement or additional images to `frontend/public/images/destinations/<destination-slug>/`.
- Reference bundled destination images from travel data using `/images/destinations/<destination-slug>/<filename>`.
- Update `frontend/src/data/india-states.json` to change the bundled India map boundaries.

The atlas does not require an admin panel, account system, upload service, or database. Its published content is managed in source and deployed as part of the frontend.

## Production Build

Create an optimized production build from the frontend directory:

```powershell
cd frontend
npm run build
```

The build output will be available in `frontend/dist/` and can be hosted with any static web hosting provider.

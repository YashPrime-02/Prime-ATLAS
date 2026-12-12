import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'

const sources = [
  {
    number: '01',
    title: 'NASA Blue Marble imagery',
    description: 'Earth texture credit: R. Stöckli / NASA GSFC. NASA and the original image contributors retain their respective rights and attribution.',
    links: [
      ['Wikimedia Commons file', 'https://commons.wikimedia.org/wiki/File:Land_shallow_topo_2048.jpg'],
    ],
  },
  {
    number: '02',
    title: 'Wikimedia Commons city photographs',
    description: 'The city hero slideshow uses community-contributed photographs of curated landmarks. The photographer, license, and source page are shown for each active photo.',
    links: [
      ['Wikimedia Commons', 'https://commons.wikimedia.org/'],
    ],
  },
  {
    number: '03',
    title: 'India state boundaries',
    description: 'Boundary data is fetched from the GeoJSON endpoint configured by the site operator as INDIA_GEOJSON_URL. Dataset attribution and licensing follow that provider.',
    links: [],
  },
  {
    number: '04',
    title: 'Location suggestions',
    description: 'Country, state, and city suggestions are provided by CountriesNow.',
    links: [
      ['CountriesNow', 'https://countriesnow.space/'],
    ],
  },
  {
    number: '05',
    title: 'City coordinates',
    description: 'Saved destination coordinates are resolved with the Open-Meteo Geocoding API.',
    links: [
      ['Open-Meteo Geocoding API', 'https://open-meteo.com/en/docs/geocoding-api'],
    ],
  },
]

export default function CreditsPage() {
  return (
    <main className="credits-page">
      <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to the atlas</Link>
      <header className="credits-heading">
        <div className="section-eyebrow">ACKNOWLEDGEMENTS & RIGHTS</div>
        <h1>Made possible<br /><em>by many.</em></h1>
        <p>Thank you to the people and projects whose imagery and open data help tell these stories.</p>
      </header>
      <ol className="credits-list">
        {sources.map((source) => (
          <li className="credits-item" key={source.number}>
            <span className="credits-number">{source.number}</span>
            <div>
              <h2>{source.title}</h2>
              <p>{source.description}</p>
              {source.links.map(([label, url]) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  {label} <ExternalLink size={13} />
                </a>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <p className="credits-rights-note">Copyright and licenses remain with each creator and data provider. Personal travel photographs belong to their respective owners. Uploaded or attached media is stored in the configured Drive folder and shared as “Anyone with the link — Viewer” so visitors can view it; the folder itself stays private.</p>
    </main>
  )
}

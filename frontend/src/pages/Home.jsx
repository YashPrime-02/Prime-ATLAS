import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUpRight, Camera, MapPin, MoveUpRight } from 'lucide-react'
import { gsap } from 'gsap'
import IndiaMap from '../components/IndiaMap'
import AtlasLoader from '../components/AtlasLoader'
import { api } from '../services/api'

export default function Home({ refreshKey, onAddMemory }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const loadEntries = () => {
    setLoading(true)
    api.getTravel().then((data) => { setEntries(data); setError('') }).catch((err) => setError(err.message)).finally(() => setLoading(false))
  }
  useEffect(loadEntries, [refreshKey])
  useEffect(() => {
    const intro = gsap.timeline({ defaults: { ease: 'power3.out' } })
    intro.fromTo('.hero-kicker, .hero-title, .hero-copy, .hero-actions', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .12, delay: .15 })
    return () => intro.kill()
  }, [])

  const destinations = useMemo(() => {
    const unique = new Map()
    entries.forEach((entry) => { if (!unique.has(entry.slug)) unique.set(entry.slug, entry) })
    return [...unique.values()]
  }, [entries])
  const visitedStates = useMemo(() => new Set(entries.map((entry) => entry.state)).size, [entries])
  const totalPhotos = useMemo(() => entries.reduce((sum, entry) => sum + (entry.photos?.length || 0), 0), [entries])

  const openDestination = (entry) => navigate(`/place/${entry.slug}`)

  return (
    <main id="top">
      <section className="hero-section">
        <div className="hero-content">
          <div className="hero-kicker"><span className="kicker-line" /> A PERSONAL TRAVEL ATLAS <span className="kicker-year">EST. 2026</span></div>
          <h1 className="hero-title">The world is wide.<br /><em>My map is</em> <span>personal.</span></h1>
          <p className="hero-copy">A living collection of places I've wandered, roads I've taken, and moments I want to keep close.</p>
          <div className="hero-actions">
            <a href="#atlas" className="primary-button">Explore the atlas <ArrowDown size={16} /></a>
            <button className="text-button" onClick={onAddMemory}>Add to the journey <MoveUpRight size={15} /></button>
          </div>
        </div>
        <div className="hero-side-note"><span>LATITUDE  /  LONGITUDE</span><strong>Somewhere between<br />here and there.</strong><div className="side-note-rule" /></div>
        <div className="hero-decoration" aria-hidden="true"><div className="deco-circle deco-circle-a" /><div className="deco-circle deco-circle-b" /><span>IN</span></div>
        <div className="hero-bottomline"><span>01 — THE ATLAS</span><span>SCROLL TO DISCOVER <ArrowDown size={13} /></span></div>
      </section>

      <section className="atlas-section" id="atlas">
        <div className="section-heading">
          <div><div className="section-eyebrow">THE FOOTPRINT</div><h2>India, <em>in chapters.</em></h2></div>
          <p>Every coloured region holds a story.<br />Start anywhere; the map remembers.</p>
        </div>
        <div className="atlas-layout">
          <div className="map-column">
            {loading ? <div className="map-loading"><AtlasLoader label="Gathering your journeys" /></div> : <IndiaMap entries={entries} onOpenDestination={openDestination} onEmptyState={() => onAddMemory()} />}
          </div>
          <aside className="atlas-aside">
            <div className="aside-index">A / 001</div>
            <div className="aside-copy">“Not all those who wander are lost.”</div>
            <div className="aside-rule" />
            <div className="stat-list">
              <div className="stat-item"><span>PLACES PINNED</span><strong>{destinations.length.toString().padStart(2, '0')}</strong></div>
              <div className="stat-item"><span>STATES EXPLORED</span><strong>{visitedStates.toString().padStart(2, '0')}</strong></div>
              <div className="stat-item"><span>PHOTOGRAPHS KEPT</span><strong>{totalPhotos.toString().padStart(2, '0')}</strong></div>
            </div>
            {error && <div className="inline-error">Can't reach the API: {error}</div>}
            <button className="aside-add" onClick={onAddMemory}><span>+</span> Pin a new memory <ArrowUpRight size={14} /></button>
            <div className="map-legend"><span className="legend-swatch visited" /> Places visited <span className="legend-swatch empty" /> Yet to be explored</div>
          </aside>
        </div>
      </section>

      <section className="destinations-section" id="journey-notes">
        <div className="section-heading destinations-heading">
          <div><div className="section-eyebrow">THE JOURNAL</div><h2>Little places, <em>long stories.</em></h2></div>
          <span className="destination-count">{destinations.length.toString().padStart(2, '0')} DESTINATIONS</span>
        </div>
        {destinations.length ? (
          <div className="destination-strip">
            {destinations.slice(0, 4).map((destination, index) => (
              <button className="destination-row" key={destination.slug} onClick={() => openDestination(destination)}>
                <span className="destination-number">0{index + 1}</span>
                <span className="destination-name">{destination.city}</span>
                <span className="destination-region">{destination.state}, {destination.country}</span>
                <span className="destination-date">{new Date(destination.visited_on).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-journal"><Camera size={22} /><div><strong>Your first chapter is waiting.</strong><p>Add a place you've visited and it'll appear here.</p></div><button onClick={onAddMemory}>Add first memory <ArrowUpRight size={14} /></button></div>
        )}
      </section>

      <section className="closing-note">
        <span>KEEP GOING</span><h2>Somewhere new is<br /><em>always around the bend.</em></h2><button onClick={onAddMemory}>Add your next stop <MapPin size={15} /></button>
      </section>
    </main>
  )
}

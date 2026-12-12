import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUpRight, Camera, MapPin, MoveUpRight, Trash2 } from 'lucide-react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import IndiaMap from '../components/IndiaMap'
import AtlasLoader from '../components/AtlasLoader'
import GlobeStage from '../components/GlobeStage'
import { api } from '../services/api'

export default function Home({ refreshKey, onAddMemory, adminSession, onSessionExpired }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingSlug, setDeletingSlug] = useState('')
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
  const visitedStates = useMemo(() => new Set(entries.filter((entry) => entry.country?.toLowerCase() === 'india').map((entry) => entry.state)).size, [entries])
  const totalPhotos = useMemo(() => entries.reduce((sum, entry) => sum + (entry.photos?.length || 0), 0), [entries])

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const context = gsap.context(() => {
      gsap.fromTo('.atlas-section .section-heading',
        { y: 48, opacity: 0, rotateX: 5 },
        { y: 0, opacity: 1, rotateX: 0, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.atlas-section', start: 'top 78%', once: true } },
      )
      gsap.fromTo('.map-column',
        { y: 70, opacity: 0, rotateX: 7, transformPerspective: 1000 },
        { y: 0, opacity: 1, rotateX: 0, duration: 1.05, ease: 'power3.out', scrollTrigger: { trigger: '.atlas-layout', start: 'top 82%', once: true } },
      )
      gsap.fromTo('.atlas-aside',
        { x: 34, opacity: 0, rotateY: -5 },
        { x: 0, opacity: 1, rotateY: 0, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.atlas-layout', start: 'top 78%', once: true } },
      )
      gsap.fromTo('.destinations-section .section-heading, .destination-row, .empty-journal',
        { y: 34, opacity: 0, rotateX: 3 },
        { y: 0, opacity: 1, rotateX: 0, duration: .75, stagger: .09, ease: 'power3.out', scrollTrigger: { trigger: '.destinations-section', start: 'top 80%', once: true } },
      )
      gsap.fromTo('.closing-note > *',
        { y: 30, opacity: 0, rotateX: 4 },
        { y: 0, opacity: 1, rotateX: 0, duration: .8, stagger: .1, ease: 'power3.out', scrollTrigger: { trigger: '.closing-note', start: 'top 84%', once: true } },
      )
    })
    return () => context.revert()
  }, [loading, destinations.length])

  const openDestination = (entry) => navigate(`/place/${entry.slug}`)
  const deleteDestination = async (destination) => {
    const confirmed = window.confirm(
      `Delete ${destination.city} and all its memories? This permanently removes local uploads and removes all photo references from the atlas. Google Drive originals will remain in Drive.`,
    )
    if (!confirmed) return

    setDeletingSlug(destination.slug)
    setDeleteError('')
    try {
      await api.deleteTravelDestination(adminSession.token, destination.slug)
      loadEntries()
    } catch (deleteFailure) {
      if (deleteFailure.status === 401) onSessionExpired?.()
      setDeleteError(deleteFailure.message)
    } finally {
      setDeletingSlug('')
    }
  }

  return (
    <main id="top">
      <section className="hero-section">
        <div className="hero-content">
          <div className="hero-kicker"><span className="kicker-line" /> A PERSONAL ATLAS OF INDIA <span className="kicker-year">EST. 2026</span></div>
          <h1 className="hero-title">The world is wide.<br /><em>My map is</em> <span>personal.</span></h1>
          <p className="hero-copy">A living collection of places I've wandered, roads I've taken, and moments I want to keep close.</p>
          <div className="hero-actions">
            <a href="#atlas" className="primary-button">Explore the atlas <ArrowDown size={16} /></a>
            <button className="text-button" onClick={onAddMemory}>Add to the journey <MoveUpRight size={15} /></button>
          </div>
        </div>
        <div className="hero-globe-wrap">
          <GlobeStage interactive scrollRotate />
          <div className="globe-caption"><span>01</span><strong>PLANET EARTH</strong><small>INDIA IN FOCUS</small></div>
          <div className="globe-hud"><span>EARTH IMAGERY</span><strong>78.9° E</strong><small>INDIAN SUBCONTINENT</small></div>
          <div className="globe-interaction-hint">DRAG TO ROTATE <i /> SCROLL TO EXPLORE</div>
        </div>
        <div className="hero-side-note"><span>LATITUDE  /  LONGITUDE</span><strong>Somewhere between<br />here and there.</strong><div className="side-note-rule" /></div>
        <div className="hero-decoration" aria-hidden="true"><div className="deco-circle deco-circle-a" /><div className="deco-circle deco-circle-b" /><span>IN</span></div>
        <div className="hero-bottomline"><span>01 — THE ATLAS</span><span>SCROLL TO DISCOVER <ArrowDown size={13} /></span></div>
      </section>

      <section className="atlas-section" id="atlas">
        <div className="section-heading">
          <div><div className="section-eyebrow">THE JOURNEY SO FAR</div><h2>India, <em>in chapters.</em></h2></div>
          <p>Every highlighted region holds a memory.<br />Choose a place to explore its story.</p>
        </div>
        <div className="atlas-layout">
          <div className="map-column">
            {loading ? <div className="map-loading"><AtlasLoader label="Gathering your journeys" /></div> : <IndiaMap entries={entries} onOpenDestination={openDestination} onEmptyState={(stateName) => onAddMemory({ country: 'India', state: stateName })} />}
          </div>
          <aside className="atlas-aside">
            <div className="aside-index">A / 001</div>
            <div className="aside-copy">Every journey leaves a mark.</div>
            <div className="aside-rule" />
            <div className="stat-list">
              <div className="stat-item"><span>DESTINATIONS VISITED</span><strong>{destinations.length.toString().padStart(2, '0')}</strong></div>
              <div className="stat-item"><span>STATES VISITED</span><strong>{visitedStates.toString().padStart(2, '0')}</strong></div>
              <div className="stat-item"><span>MEMORIES SAVED</span><strong>{totalPhotos.toString().padStart(2, '0')}</strong></div>
            </div>
            {error && <div className="inline-error">The atlas couldn't load: {error}</div>}
            <button className="aside-add" onClick={onAddMemory}><span>+</span> Add a travel memory <ArrowUpRight size={14} /></button>
            <div className="map-legend"><span className="legend-swatch visited" /> Visited <span className="legend-swatch empty" /> Not visited yet</div>
          </aside>
        </div>
      </section>

      <section className="destinations-section" id="journey-notes">
        <div className="section-heading destinations-heading">
          <div><div className="section-eyebrow">THE JOURNAL</div><h2>Little places, <em>long stories.</em></h2></div>
          <span className="destination-count">{destinations.length.toString().padStart(2, '0')} PLACES VISITED</span>
        </div>
        {destinations.length ? (
          <div className="destination-strip">
            {destinations.slice(0, 4).map((destination, index) => (
              <div className="destination-item" key={destination.slug}>
                <button className="destination-row" onClick={() => openDestination(destination)}>
                  <span className="destination-number">0{index + 1}</span>
                  <span className="destination-name">{destination.city}</span>
                  <span className="destination-region">{destination.state}, {destination.country}</span>
                  <span className="destination-date">{new Date(destination.visited_on).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
                  <ArrowUpRight size={17} />
                </button>
                {adminSession?.token && (
                  <button
                    type="button"
                    className="destination-delete-button"
                    onClick={() => deleteDestination(destination)}
                    disabled={deletingSlug === destination.slug}
                    aria-label={`Delete all ${destination.city} memories`}
                  >
                    <Trash2 size={14} /> <span>{deletingSlug === destination.slug ? 'Deleting…' : 'Delete'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-journal"><Camera size={22} /><div><strong>Your map is ready to begin.</strong><p>Save a place you’ve visited and its story will appear here.</p></div><button onClick={onAddMemory}>Add your first memory <ArrowUpRight size={14} /></button></div>
        )}
        {deleteError && <p className="destination-delete-error" role="alert">{deleteError}</p>}
      </section>

      <section className="closing-note">
        <span>KEEP GOING</span><h2>Somewhere new is<br /><em>always around the bend.</em></h2><button onClick={onAddMemory}>Add your next stop <MapPin size={15} /></button>
      </section>
    </main>
  )
}

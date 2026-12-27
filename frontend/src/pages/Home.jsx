import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUpRight, Camera } from 'lucide-react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import IndiaMap from '../components/IndiaMap'
import AtlasLoader from '../components/AtlasLoader'
import GlobeStage from '../components/GlobeStage'
import RoadJourneySection from '../components/RoadJourneySection'
import { api } from '../services/api'

export default function Home() {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [journalPage, setJournalPage] = useState(1)
  const [roadEditionOpen, setRoadEditionOpen] = useState(false)
  const navigate = useNavigate()
  const JOURNAL_PAGE_SIZE = 4
  const CLOSING_QUOTES = [
    'Collect moments, not miles.',
    'Go where you feel most alive.',
    'Every road has a story worth bringing home.',
    'Let curiosity be your compass.',
    'The journey continues beyond the map.',
  ]
  const [closingQuoteIndex, setClosingQuoteIndex] = useState(() => Math.floor(Math.random() * CLOSING_QUOTES.length))

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClosingQuoteIndex((current) => (current + 1) % CLOSING_QUOTES.length)
    }, 5200)
    return () => window.clearInterval(timer)
  }, [])

  const loadEntries = () => {
    setLoading(true)
    api.getTravel().then((data) => { setEntries(data); setError('') }).catch((err) => setError(err.message)).finally(() => setLoading(false))
  }
  useEffect(loadEntries, [])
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
  return (
    <main id="top">
      <section className="hero-section">
        <div className="hero-content">
          <div className="hero-kicker"><span className="kicker-line" /> A PERSONAL ATLAS OF INDIA <span className="kicker-year">EST. 2026</span></div>
          <h1 className="hero-title">The world is wide.<br /><em>My map is</em> <span>personal.</span></h1>
          <p className="hero-copy">A living collection of places I've wandered, roads I've taken, and moments I want to keep close.</p>
          <div className="hero-actions">
            <a href="#atlas" className="primary-button">Explore the atlas <ArrowDown size={16} /></a>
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
            {loading ? <div className="map-loading"><AtlasLoader label="Gathering your journeys" /></div> : <IndiaMap entries={entries} onOpenDestination={openDestination} />}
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
            <div className="map-legend"><span className="legend-swatch visited" /> Visited <span className="legend-swatch empty" /> Not visited yet</div>
            <button
              type="button"
              className="road-edition-button"
              onClick={() => {
                setRoadEditionOpen(true)
                window.setTimeout(() => document.getElementById('road-journey')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
              }}
            >
              Proceed to Road Journey Edition <ArrowUpRight size={14} />
            </button>
          </aside>
        </div>
      </section>

      {roadEditionOpen && (
        <RoadJourneySection
          entries={entries}
          onClose={() => setRoadEditionOpen(false)}
        />
      )}

      <section className="destinations-section" id="journey-notes">
        <div className="section-heading destinations-heading">
          <div><div className="section-eyebrow">THE JOURNAL</div><h2>Little places, <em>long stories.</em></h2></div>
          <span className="destination-count">{destinations.length.toString().padStart(2, '0')} PLACES VISITED</span>
        </div>
        {destinations.length ? (
          <>
            <div className="destination-strip">
              {destinations
                .slice((journalPage - 1) * JOURNAL_PAGE_SIZE, journalPage * JOURNAL_PAGE_SIZE)
                .map((destination, index) => (
                  <div className="destination-item" key={destination.slug}>
                    <button className="destination-row" onClick={() => openDestination(destination)}>
                      <span className="destination-number">{String((journalPage - 1) * JOURNAL_PAGE_SIZE + index + 1).padStart(2, '0')}</span>
                      <span className="destination-name">{destination.city}</span>
                      <span className="destination-region">{destination.state}, {destination.country}</span>
                      <span className="destination-date">{new Date(destination.visited_on).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
                      <ArrowUpRight size={17} />
                    </button>
                  </div>
                ))}
            </div>
            {destinations.length > JOURNAL_PAGE_SIZE && (
              <div className="journal-pagination" aria-label="Journal pages">
                <button
                  type="button"
                  disabled={journalPage === 1}
                  onClick={() => setJournalPage((page) => Math.max(1, page - 1))}
                >
                  Previous
                </button>
                <div>
                  {Array.from({ length: Math.ceil(destinations.length / JOURNAL_PAGE_SIZE) }, (_, index) => index + 1).map((page) => (
                    <button
                      type="button"
                      key={page}
                      className={page === journalPage ? 'active' : ''}
                      aria-current={page === journalPage ? 'page' : undefined}
                      onClick={() => setJournalPage(page)}
                    >
                      {String(page).padStart(2, '0')}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={journalPage === Math.ceil(destinations.length / JOURNAL_PAGE_SIZE)}
                  onClick={() => setJournalPage((page) => Math.min(Math.ceil(destinations.length / JOURNAL_PAGE_SIZE), page + 1))}
                >
                  Next
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="empty-journal"><Camera size={22} /><div><strong>Your map is ready to begin.</strong><p>Places you’ve visited will appear here.</p></div></div>
        )}
      </section>

      <section className="closing-note">
        <span>KEEP GOING</span>
        <h2 className="closing-rgb-quote" key={closingQuoteIndex} aria-live="polite">
          {CLOSING_QUOTES[closingQuoteIndex].split('').map((character, index) => (
            <span
              key={`${closingQuoteIndex}-${index}`}
              style={{ '--rgb-delay': `${(index % 22) * 55}ms` }}
            >
              {character === ' ' ? '\u00a0' : character}
            </span>
          ))}
        </h2>
      </section>
    </main>
  )
}

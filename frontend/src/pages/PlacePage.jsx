import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, CalendarDays, Camera, CarFront, Compass, Mountain, TrainFront } from 'lucide-react'
import { gsap } from 'gsap'
import { api, assetUrl } from '../services/api'
import AtlasLoader from '../components/AtlasLoader'
import DestinationAdminControls from '../components/DestinationAdminControls'
import RelatedCitySlideshow from '../components/RelatedCitySlideshow'

const PAGE_SIZE = 12

function PhotoCard({ photo, index }) {
  const [failed, setFailed] = useState(false)
  const transport = photo.transport_modes?.join(' · ') || 'Unlogged route'
  return (
    <article className="photo-card" style={{ '--card-index': index }}>
      <div className="photo-card-image">
        {!failed && photo.url ? <img src={assetUrl(photo.url)} alt={`${photo.description || 'Travel memory'} from ${photo.visited_on || 'this visit'}`} loading="lazy" onError={() => setFailed(true)} /> : <div className="photo-placeholder"><Mountain size={28} /><span>PHOTO PREVIEW</span></div>}
        <div className="photo-overlay">
          <div className="overlay-meta"><span>{photo.visited_on ? new Date(photo.visited_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'A JOURNEY'}</span><ArrowUpRight size={17} /></div>
          <p>{photo.description || 'A moment worth keeping.'}</p>
          <div className="overlay-details">
            {photo.altitude_m != null && <span><Mountain size={12} /> {photo.altitude_m.toLocaleString()} m</span>}
            <span><CarFront size={12} /> {transport}</span>
          </div>
        </div>
      </div>
      <div className="photo-card-caption"><span>FRAME {String(index + 1).padStart(2, '0')}</span><span>{photo.filename || 'FIELD NOTES'}</span></div>
    </article>
  )
}

export default function PlacePage({ adminSession, onSessionExpired }) {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [destination, setDestination] = useState(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setDestination(null); setError(''); setPage(1)
    api.getDestination(slug).then(setDestination).catch((err) => setError(err.message))
  }, [slug])

  useEffect(() => {
    if (!destination) return
    const ctx = gsap.context(() => {
      gsap.fromTo('.place-heading > *', { y: 24, opacity: 0 }, { y: 0, opacity: 1, stagger: .1, duration: .7, ease: 'power3.out' })
      gsap.fromTo('.photo-card', { y: 32, opacity: 0, rotateX: 4 }, { y: 0, opacity: 1, rotateX: 0, stagger: .055, duration: .75, ease: 'power3.out' })
    })
    return () => ctx.revert()
  }, [destination, page])

  const photos = destination?.photos || []
  const pageCount = Math.max(1, Math.ceil(photos.length / PAGE_SIZE))
  const visiblePhotos = useMemo(() => photos.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [photos, page])
  const pagination = Array.from({ length: pageCount }, (_, index) => index + 1)

  if (!destination && !error) return <div className="place-loading"><AtlasLoader label="Finding this place" /></div>
  if (error) return <main className="place-error"><h1>We couldn't find this chapter.</h1><p>{error}</p><Link to="/" className="text-button"><ArrowLeft size={15} /> Back to the atlas</Link></main>

  return (
    <main className="place-page" id="top">
      <section className="place-hero">
        <RelatedCitySlideshow destination={destination} />
        <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to the atlas</Link>
        <div className="place-heading">
          <div className="section-eyebrow">A CHAPTER FROM YOUR JOURNEY</div>
          <h1>{destination.city}<span>.</span></h1>
          <p className="place-subtitle">{destination.state}, {destination.country}</p>
          <div className="place-metadata">
            <span><Camera size={14} /> {destination.photo_count} frames</span>
            <span><CalendarDays size={14} /> {destination.visit_count} {destination.visit_count === 1 ? 'visit' : 'visits'}</span>
            <span><MapPinIcon /> {destination.country.toUpperCase()}</span>
            {destination.latitude != null && destination.longitude != null && <span><Compass size={13} /> {Math.abs(destination.latitude).toFixed(2)}° {destination.latitude >= 0 ? 'N' : 'S'} · {Math.abs(destination.longitude).toFixed(2)}° {destination.longitude >= 0 ? 'E' : 'W'}</span>}
          </div>
        </div>
        <div className="place-hero-stamp"><span>TRAVEL<br />NOTES</span><strong>{destination.country.slice(0, 2).toUpperCase()}</strong><small>{destination.country.toUpperCase()} · 2026</small></div>
      </section>

      <DestinationAdminControls
        destination={destination}
        adminSession={adminSession}
        onSessionExpired={onSessionExpired}
        onDeleted={() => navigate('/')}
        onDestinationUpdated={(updatedDestination) => { setDestination(updatedDestination); setPage(1) }}
      />

      <section className="gallery-section">
        <div className="gallery-heading"><div><div className="section-eyebrow">THE PHOTO ALBUM</div><h2>Collected <em>moments.</em></h2></div><span>SHOWING {visiblePhotos.length} OF {photos.length}</span></div>
        {photos.length ? (
          <>
            <div className="photo-grid">{visiblePhotos.map((photo, index) => <PhotoCard key={`${photo.url}-${(page - 1) * PAGE_SIZE + index}`} photo={photo} index={(page - 1) * PAGE_SIZE + index} />)}</div>
            {pageCount > 1 && <div className="pagination"><span>PAGE {String(page).padStart(2, '0')} / {String(pageCount).padStart(2, '0')}</span><div>{pagination.map((number) => <button key={number} className={page === number ? 'active' : ''} onClick={() => { setPage(number); window.scrollTo({ top: 500, behavior: 'smooth' }) }}>{String(number).padStart(2, '0')}</button>)}</div><button className="next-page" disabled={page === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>NEXT <ArrowUpRight size={14} /></button></div>}
          </>
        ) : (
          <div className="gallery-empty"><Camera size={25} /><strong>No photographs have been added yet.</strong><p>Add another memory and upload its photographs from the atlas header.</p></div>
        )}
      </section>
    </main>
  )
}

function MapPinIcon() { return <span className="pin-dot" /> }

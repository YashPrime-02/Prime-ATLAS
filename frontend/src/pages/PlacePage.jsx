import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, CalendarDays, Camera, CarFront, Compass, LockKeyhole, Mountain, Upload, Video } from 'lucide-react'
import { gsap } from 'gsap'
import { api, assetUrl } from '../services/api'
import { googleDriveAuthorizationError, googleDriveSetupHint } from '../services/googleDriveAuth'
import AtlasLoader from '../components/AtlasLoader'
import RelatedCitySlideshow from '../components/RelatedCitySlideshow'
import UploadMemoryMediaModal from '../components/UploadMemoryMediaModal'

const PAGE_SIZE = 12

function PhotoCard({
  photo,
  index,
  slug,
  adminSession,
  driveAccessToken,
  driveTokenExpiresAt,
  onSessionExpired,
  onDriveTokenExpired,
}) {
  const [failed, setFailed] = useState(false)
  const [driveUrl, setDriveUrl] = useState('')
  const [driveLoading, setDriveLoading] = useState(false)
  const [driveError, setDriveError] = useState('')
  const isDriveMedia = photo.source === 'google_drive'
  const transport = photo.transport_modes?.join(' · ') || 'Unlogged route'

  useEffect(() => {
    let active = true
    let objectUrl = ''
    setDriveUrl('')
    setDriveError('')
    setDriveLoading(false)

    if (!isDriveMedia || photo.url || !photo.drive_file_id || !adminSession?.token || !driveAccessToken || driveTokenExpiresAt <= Date.now()) {
      return () => {}
    }

    setDriveLoading(true)
    api.getDriveMedia(adminSession.token, driveAccessToken, slug, photo.drive_file_id)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setDriveUrl(objectUrl)
      })
      .catch((error) => {
        if (!active) return
        if (error.status === 401) onSessionExpired?.()
        if (error.status === 403 || error.status === 428) onDriveTokenExpired?.()
        setDriveError(error.message)
      })
      .finally(() => {
        if (active) setDriveLoading(false)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [
    adminSession?.token,
    driveAccessToken,
    driveTokenExpiresAt,
    isDriveMedia,
    onDriveTokenExpired,
    onSessionExpired,
    photo.drive_file_id,
    slug,
  ])

  const mediaUrl = isDriveMedia ? (photo.url ? assetUrl(photo.url) : driveUrl) : assetUrl(photo.url)
  const mediaUnavailable = isDriveMedia && !mediaUrl

  return (
    <article className="photo-card" style={{ '--card-index': index }}>
      <div className="photo-card-image">
        {!failed && mediaUrl ? (
          photo.media_type === 'video'
            ? isDriveMedia
              ? <iframe src={mediaUrl} title={photo.filename || 'Travel memory video'} loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen onError={() => setFailed(true)} />
              : <video src={mediaUrl} title={photo.filename || 'Travel memory video'} controls playsInline preload="metadata" onError={() => setFailed(true)} />
            : <img src={mediaUrl} alt={`${photo.description || 'Travel memory'} from ${photo.visited_on || 'this visit'}`} loading="lazy" onError={() => setFailed(true)} />
        ) : mediaUnavailable ? (
          <div className="photo-placeholder private-media-placeholder">
            {driveLoading ? <span className="media-loading-spinner" /> : photo.media_type === 'video' ? <Video size={28} /> : <LockKeyhole size={24} />}
            <span>{driveLoading
              ? 'LOADING PRIVATE MEDIA'
              : !adminSession?.token
                ? 'ADMIN SIGN-IN REQUIRED'
                : !driveAccessToken || driveTokenExpiresAt <= Date.now()
                  ? 'CONNECT GOOGLE DRIVE'
                  : driveError || (photo.drive_file_id ? 'MEDIA PREVIEW UNAVAILABLE' : 'DRIVE FILE ID UNAVAILABLE')}</span>
          </div>
        ) : <div className="photo-placeholder"><Mountain size={28} /><span>MEDIA PREVIEW</span></div>}
        {photo.media_type !== 'video' && (
          <div className="photo-overlay">
            <div className="overlay-meta"><span>{photo.visited_on ? new Date(photo.visited_on).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'A JOURNEY'}</span><ArrowUpRight size={17} /></div>
            <p>{photo.description || 'A moment worth keeping.'}</p>
            <div className="overlay-details">
              {photo.altitude_m != null && <span><Mountain size={12} /> {photo.altitude_m.toLocaleString()} m</span>}
              <span><CarFront size={12} /> {transport}</span>
            </div>
          </div>
        )}
      </div>
      <div className="photo-card-caption"><span>FRAME {String(index + 1).padStart(2, '0')}</span><span>{photo.filename || (photo.media_type === 'video' ? 'VIDEO MEMORY' : 'FIELD NOTES')}</span></div>
    </article>
  )
}

export default function PlacePage({
  adminSession,
  onAdminLogin,
  onSessionExpired,
  driveAccessToken,
  driveTokenExpiresAt,
  googleOAuthReady,
  googleOAuthConfigured,
  googleOAuthError,
  onConnectGoogleDrive,
  onDriveTokenExpired,
  onUploadComplete,
}) {
  const { slug } = useParams()
  const [destination, setDestination] = useState(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [driveConnectError, setDriveConnectError] = useState('')

  useEffect(() => {
    setDestination(null); setError(''); setPage(1)
    api.getDestination(slug).then(setDestination).catch((err) => setError(err.message))
  }, [slug])

  const connectDrive = async () => {
    setDriveConnectError('')
    try {
      await onConnectGoogleDrive?.()
    } catch (err) {
      setDriveConnectError(googleDriveAuthorizationError(err))
    }
  }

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
  const driveConnected = Boolean(driveAccessToken) && driveTokenExpiresAt > Date.now()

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

      <section className="gallery-section">
        <div className="gallery-heading">
          <div><div className="section-eyebrow">THE PHOTO ALBUM</div><h2>Collected <em>moments.</em></h2></div>
          <div className="gallery-actions">
            <span>SHOWING {visiblePhotos.length} OF {photos.length}</span>
            {adminSession?.token ? (
              <>
                <button className="gallery-action-button" type="button" onClick={connectDrive} disabled={!googleOAuthConfigured || !googleOAuthReady}>
                  {driveConnected ? 'DRIVE CONNECTED' : 'CONNECT DRIVE'}
                </button>
                <button className="gallery-action-button gallery-upload-button" type="button" onClick={() => setUploadOpen(true)}>
                  <Upload size={13} /> UPLOAD MEDIA
                </button>
              </>
            ) : photos.some((photo) => photo.source === 'google_drive') ? (
              <button className="gallery-action-button" type="button" onClick={onAdminLogin}>ADMIN SIGN-IN TO VIEW PRIVATE MEDIA</button>
            ) : null}
          </div>
        </div>
        {(driveConnectError || (adminSession?.token && (!googleOAuthConfigured || googleOAuthError))) && (
          <p className="gallery-notice" role="status">
            {driveConnectError || (googleOAuthError
              ? `${googleOAuthError} ${googleDriveSetupHint()}`
              : 'Google Drive sign-in is not configured. Set VITE_GOOGLE_OAUTH_CLIENT_ID in frontend/.env.local.')}
          </p>
        )}
        {photos.length ? (
          <>
            <div className="photo-grid">{visiblePhotos.map((photo, index) => (
              <PhotoCard
                key={`${photo.drive_file_id || photo.url}-${(page - 1) * PAGE_SIZE + index}`}
                photo={photo}
                index={(page - 1) * PAGE_SIZE + index}
                slug={slug}
                adminSession={adminSession}
                driveAccessToken={driveAccessToken}
                driveTokenExpiresAt={driveTokenExpiresAt}
                onSessionExpired={onSessionExpired}
                onDriveTokenExpired={onDriveTokenExpired}
              />
            ))}</div>
            {pageCount > 1 && <div className="pagination"><span>PAGE {String(page).padStart(2, '0')} / {String(pageCount).padStart(2, '0')}</span><div>{pagination.map((number) => <button key={number} className={page === number ? 'active' : ''} onClick={() => { setPage(number); window.scrollTo({ top: 500, behavior: 'smooth' }) }}>{String(number).padStart(2, '0')}</button>)}</div><button className="next-page" disabled={page === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>NEXT <ArrowUpRight size={14} /></button></div>}
          </>
        ) : (
          <div className="gallery-empty"><Camera size={25} /><strong>No photographs have been added yet.</strong><p>{adminSession?.token ? 'Use Upload media to add photos or videos to this city album.' : 'Photos and videos will appear here when added to this city album.'}</p></div>
        )}
      </section>
      <UploadMemoryMediaModal
        open={uploadOpen}
        destination={destination}
        adminSession={adminSession}
        driveAccessToken={driveAccessToken}
        driveTokenExpiresAt={driveTokenExpiresAt}
        googleOAuthReady={googleOAuthReady}
        googleOAuthConfigured={googleOAuthConfigured}
        googleOAuthError={googleOAuthError}
        onConnectGoogleDrive={onConnectGoogleDrive}
        onSessionExpired={onSessionExpired}
        onClose={() => setUploadOpen(false)}
        onUploaded={(updatedDestination) => {
          setDestination(updatedDestination)
          setPage(Math.max(1, Math.ceil(updatedDestination.photos.length / PAGE_SIZE)))
          onUploadComplete?.()
        }}
      />
    </main>
  )
}

function MapPinIcon() { return <span className="pin-dot" /> }

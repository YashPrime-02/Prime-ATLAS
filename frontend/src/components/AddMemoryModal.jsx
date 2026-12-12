import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight, CarFront, Check, CloudUpload, Compass, Link2,
  MapPin, Mountain, TrainFront, X,
} from 'lucide-react'
import { api } from '../services/api'
import { isVideoFile, MAX_MEDIA_SIZE_BYTES, SUPPORTED_MEDIA_FILE } from '../services/media'
import { googleDriveAuthorizationError, googleDriveSetupHint } from '../services/googleDriveAuth'

const localDate = () => {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

const clean = (value = '') => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const DRIVE_THUMBNAIL_TEMPLATE = import.meta.env.VITE_GOOGLE_DRIVE_THUMBNAIL_URL_TEMPLATE || ''

const drivePreview = (value) => {
  try {
    const url = new URL(value.trim())
    if (!['drive.google.com', 'www.drive.google.com'].includes(url.hostname)) return ''
    const match = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/)
    const id = match?.[1] || url.searchParams.get('id') || ''
    return /^[A-Za-z0-9_-]{10,}$/.test(id) && DRIVE_THUMBNAIL_TEMPLATE ? DRIVE_THUMBNAIL_TEMPLATE.replace('{file_id}', encodeURIComponent(id)) : ''
  } catch {
    return ''
  }
}

const emptyForm = () => ({
  country: '', state: '', city: '', visited_on: localDate(), description: '',
  altitude_m: '', transport_modes: [],
})

export default function AddMemoryModal({
  open,
  onClose,
  onCreated,
  initialLocation = null,
  adminSession,
  onRequestAdminLogin,
  onSessionExpired,
  googleOAuthReady,
  googleOAuthConfigured,
  driveAccessToken,
  driveTokenExpiresAt,
  onConnectGoogleDrive,
}) {
  const [token, setToken] = useState(adminSession?.token || '')
  const [form, setForm] = useState(emptyForm)
  const [countries, setCountries] = useState([])
  const [states, setStates] = useState([])
  const [cities, setCities] = useState([])
  const [locationState, setLocationState] = useState({ countries: 'idle', states: 'idle', cities: 'idle' })
  const [locationError, setLocationError] = useState({ countries: '', states: '', cities: '' })
  const [mediaFiles, setMediaFiles] = useState([])
  const [mediaPreviews, setMediaPreviews] = useState([])
  const [isDragging, setIsDragging] = useState(false)
  const [driveLinks, setDriveLinks] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const driveLinkList = useMemo(() => driveLinks.split(/\r?\n/).map((line) => line.trim()).filter(Boolean), [driveLinks])
  const drivePreviews = useMemo(() => driveLinkList.map((url) => ({ url, preview: drivePreview(url) })), [driveLinkList])
  const suggestedCities = useMemo(() => {
    const names = clean(form.country) === 'india' && clean(form.state) === 'karnataka'
      ? [...cities, 'Coorg']
      : cities
    return [...new Map(names.map((name) => [clean(name), name])).values()].sort((a, b) => a.localeCompare(b))
  }, [cities, form.country, form.state])

  useEffect(() => {
    if (!open) return undefined
    setToken(adminSession?.token || '')
    setError('')
    setMediaFiles([])
    setDriveLinks('')
    setStates([])
    setCities([])
    setLocationError({ countries: '', states: '', cities: '' })
    setLocationState({ countries: 'loading', states: 'idle', cities: 'idle' })
    setForm(emptyForm())

    let active = true
    api.getCountries()
      .then((data) => {
        if (!active) return
        const names = Array.isArray(data) ? data.filter((name) => typeof name === 'string') : []
        setCountries(names)
        const preferred = names.find((name) => clean(name) === 'india') || names[0] || ''
        setForm((current) => ({ ...current, country: preferred }))
        setLocationState((current) => ({ ...current, countries: 'ready' }))
      })
      .catch((err) => {
        if (!active) return
        setLocationError((current) => ({ ...current, countries: err.message }))
        setLocationState((current) => ({ ...current, countries: 'error' }))
      })
    return () => { active = false }
  }, [open, adminSession?.token])

  useEffect(() => {
    if (!open || !form.country) return undefined
    let active = true
    setStates([])
    setCities([])
    setForm((current) => ({ ...current, state: '', city: '' }))
    setLocationError((current) => ({ ...current, states: '', cities: '' }))
    setLocationState((current) => ({ ...current, states: 'loading', cities: 'idle' }))

    api.getStates(form.country)
      .then((data) => {
        if (!active) return
        const names = Array.isArray(data) ? data.filter((name) => typeof name === 'string') : []
        setStates(names)
        const preferred = initialLocation?.state
          ? names.find((name) => clean(name) === clean(initialLocation.state)) || ''
          : ''
        setForm((current) => ({ ...current, state: preferred }))
        setLocationState((current) => ({ ...current, states: 'ready' }))
        if (!names.length) setLocationError((current) => ({ ...current, states: `No regions were returned for ${form.country}.` }))
      })
      .catch((err) => {
        if (!active) return
        setLocationError((current) => ({ ...current, states: err.message }))
        setLocationState((current) => ({ ...current, states: 'error' }))
      })
    return () => { active = false }
  }, [open, form.country, initialLocation?.state])

  useEffect(() => {
    if (!open || !form.country || !form.state) return undefined
    let active = true
    setCities([])
    setForm((current) => ({ ...current, city: '' }))
    setLocationError((current) => ({ ...current, cities: '' }))
    setLocationState((current) => ({ ...current, cities: 'loading' }))

    api.getCities(form.country, form.state)
      .then((data) => {
        if (!active) return
        const names = Array.isArray(data) ? data.filter((name) => typeof name === 'string') : []
        setCities(names)
        setLocationState((current) => ({ ...current, cities: 'ready' }))
        if (!names.length) setLocationError((current) => ({ ...current, cities: `No cities were returned for ${form.state}.` }))
      })
      .catch((err) => {
        if (!active) return
        setLocationError((current) => ({ ...current, cities: err.message }))
        setLocationState((current) => ({ ...current, cities: 'error' }))
      })
    return () => { active = false }
  }, [open, form.country, form.state])

  useEffect(() => {
    if (!open) return undefined
    const previews = mediaFiles.map((file) => ({ file, url: URL.createObjectURL(file) }))
    setMediaPreviews(previews)
    return () => previews.forEach(({ url }) => URL.revokeObjectURL(url))
  }, [mediaFiles, open])

  if (!open) return null

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const handleSave = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const invalidLink = drivePreviews.find((item) => !item.preview)
      if (invalidLink) throw new Error('One of the Drive links is not a valid image file link. Paste individual Google Drive file links, one per line.')
      const payload = {
        country: form.country,
        state: form.state,
        city: form.city,
        visited_on: form.visited_on,
        description: form.description,
        altitude_m: form.altitude_m ? Number(form.altitude_m) : null,
        transport_modes: form.transport_modes,
        photo_links: driveLinkList,
      }
      const needsDriveToken = mediaFiles.length > 0
      if (needsDriveToken && (!driveAccessToken || driveTokenExpiresAt <= Date.now() + 10000)) {
        throw new Error(`Connect Google Drive before uploading. ${googleDriveSetupHint()}`)
      }
      await api.createTravel(token, payload, mediaFiles, needsDriveToken ? driveAccessToken : '')
      onCreated?.()
      closeModal()
    } catch (err) {
      if (err.status === 401) {
        setToken('')
        onSessionExpired?.()
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleTransport = (mode) => update(
    'transport_modes',
    form.transport_modes.includes(mode)
      ? form.transport_modes.filter((item) => item !== mode)
      : [...form.transport_modes, mode],
  )
  const addMediaFiles = (files) => {
    const selected = Array.from(files || [])
    const tooLarge = selected.find((file) => file.size > MAX_MEDIA_SIZE_BYTES)
    const unsupported = selected.find((file) => !SUPPORTED_MEDIA_FILE.test(file.name))
    const accepted = selected.filter((file) => file.size <= MAX_MEDIA_SIZE_BYTES && SUPPORTED_MEDIA_FILE.test(file.name))
    if (tooLarge) setError(`${tooLarge.name} is larger than the 25 MB per-file limit.`)
    else if (unsupported) setError(`${unsupported.name} is not a supported image or video format.`)
    else if (accepted.length) setError('')
    setMediaFiles((current) => {
      const existing = new Set(current.map((file) => `${file.name}:${file.size}:${file.lastModified}`))
      const additions = accepted.filter((file) => {
        const key = `${file.name}:${file.size}:${file.lastModified}`
        if (existing.has(key)) return false
        existing.add(key)
        return true
      })
      return [...current, ...additions]
    })
  }

  const connectGoogleDrive = async () => {
    setError('')
    try {
      await onConnectGoogleDrive?.()
    } catch (err) {
      setError(googleDriveAuthorizationError(err))
    }
  }

  const retryCountries = async () => {
    setLocationState((current) => ({ ...current, countries: 'loading' }))
    setLocationError((current) => ({ ...current, countries: '' }))
    try {
      const data = await api.getCountries()
      const names = Array.isArray(data) ? data.filter((name) => typeof name === 'string') : []
      setCountries(names)
      const preferred = names.find((name) => clean(name) === 'india') || names[0] || ''
      setForm((current) => ({ ...current, country: preferred }))
      setLocationState((current) => ({ ...current, countries: 'ready' }))
    } catch (err) {
      setLocationError((current) => ({ ...current, countries: err.message }))
      setLocationState((current) => ({ ...current, countries: 'error' }))
    }
  }

  const retryStates = async () => {
    if (!form.country) return
    setLocationState((current) => ({ ...current, states: 'loading' }))
    setLocationError((current) => ({ ...current, states: '' }))
    try {
      const data = await api.getStates(form.country)
      const names = Array.isArray(data) ? data.filter((name) => typeof name === 'string') : []
      setStates(names)
      setLocationState((current) => ({ ...current, states: 'ready' }))
    } catch (err) {
      setLocationError((current) => ({ ...current, states: err.message }))
      setLocationState((current) => ({ ...current, states: 'error' }))
    }
  }

  const retryCities = async () => {
    if (!form.country || !form.state) return
    setLocationState((current) => ({ ...current, cities: 'loading' }))
    setLocationError((current) => ({ ...current, cities: '' }))
    try {
      const data = await api.getCities(form.country, form.state)
      const names = Array.isArray(data) ? data.filter((name) => typeof name === 'string') : []
      setCities(names)
      setLocationState((current) => ({ ...current, cities: 'ready' }))
    } catch (err) {
      setLocationError((current) => ({ ...current, cities: err.message }))
      setLocationState((current) => ({ ...current, cities: 'error' }))
    }
  }

  const statusText = (status, singular) => status === 'loading' ? `Loading ${singular}…` : `Choose ${singular}`
  const closeModal = () => {
    setMediaFiles([])
    setMediaPreviews([])
    setIsDragging(false)
    setDriveLinks('')
    onClose()
  }
  const hasAdminAccess = Boolean(token)

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && closeModal()}>
      <section className="memory-modal" role="dialog" aria-modal="true" aria-labelledby="memory-title">
        <button className="modal-close" onClick={closeModal} aria-label="Close"><X size={18} /></button>
        <div className="modal-shell-heading">
          <div className="modal-eyebrow"><span /> ADMIN ACCESS</div>
          <h2 id="memory-title">{hasAdminAccess ? 'Add a new memory.' : 'Sign in to add a memory.'}</h2>
          <p className="modal-intro">{hasAdminAccess ? 'Add a place, date, and details you want to remember.' : 'Sign in to add a destination to Prime ElseWorlds.'}</p>
        </div>

        {!hasAdminAccess ? (
          <div className="memory-login-required">
            <p>Sign in as an admin to add or edit travel memories.</p>
            <button type="button" className="primary-button full-width" onClick={onRequestAdminLogin}>Sign in from the header <ArrowRight size={15} /></button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="modal-form memory-form">
            <div className="form-section-title"><span>01</span><strong>WHERE & WHEN</strong><i /></div>
            <div className="form-grid">
              <label>Country
                <select value={form.country} onChange={(e) => update('country', e.target.value)} required>
                  <option value="">{locationState.countries === 'loading' ? 'Loading countries…' : 'Choose country'}</option>
                  {countries.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                {locationError.countries && <small className="field-error">{locationError.countries} <button type="button" onClick={retryCountries}>Retry</button></small>}
              </label>
              <label>State / region
                <select value={form.state} onChange={(e) => update('state', e.target.value)} required disabled={!form.country || locationState.states === 'loading' || !states.length}>
                  <option value="">{statusText(locationState.states, 'state')}</option>
                  {states.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                {locationState.states === 'loading' && <small className="field-hint">Fetching regions for {form.country}…</small>}
                {locationError.states && <small className="field-error">{locationError.states} <button type="button" onClick={retryStates}>Retry</button></small>}
              </label>
              <label>City / destination
                <input
                  list="atlas-city-suggestions"
                  value={form.city}
                  onChange={(e) => update('city', e.target.value)}
                  required
                  disabled={!form.state || locationState.cities === 'loading'}
                  placeholder={locationState.cities === 'loading' ? `Finding destinations in ${form.state}…` : 'Enter a city or destination'}
                  autoComplete="off"
                />
                <datalist id="atlas-city-suggestions">
                  {suggestedCities.map((item) => <option key={item} value={item} />)}
                </datalist>
                {locationState.cities === 'loading' && <small className="field-hint">Finding destinations in {form.state}…</small>}
                {locationError.cities && <small className="field-error">{locationError.cities} <button type="button" onClick={retryCities}>Retry</button></small>}
                {form.state && locationState.cities !== 'loading' && <small className="field-hint">Suggestions are optional. You can enter any destination, including Coorg.</small>}
              </label>
              <label>Date visited<input type="date" value={form.visited_on} onChange={(e) => update('visited_on', e.target.value)} required /></label>
              <label><span className="label-with-icon"><Mountain size={12} /> Altitude (metres)</span><input type="number" min="-500" max="9000" value={form.altitude_m} onChange={(e) => update('altitude_m', e.target.value)} placeholder="e.g. 1525" /></label>
              <label>Field note<input value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Coffee, clouds & winding roads…" /></label>
            </div>

            <div className="form-section-title"><span>02</span><strong>THE WAY THERE</strong><i /></div>
            <div className="transport-options">{[
              ['Car', CarFront], ['Bike', Compass], ['Train', TrainFront], ['Flight', MapPin], ['Bus', CarFront], ['Walk', Mountain],
            ].map(([mode, Icon]) => <button type="button" key={mode} className={form.transport_modes.includes(mode) ? 'transport-chip selected' : 'transport-chip'} onClick={() => toggleTransport(mode)}><Icon size={13} />{mode}{form.transport_modes.includes(mode) && <Check size={12} />}</button>)}</div>

            <div className="form-section-title"><span>03</span><strong>PHOTOS & VIDEOS</strong><i /></div>
            <div className="drive-connect-row">
              <span>{!googleOAuthConfigured
                ? 'Google sign-in needs VITE_GOOGLE_OAUTH_CLIENT_ID in frontend/.env.local.'
                : driveAccessToken && driveTokenExpiresAt > Date.now()
                  ? 'Google Drive connected for this upload session.'
                  : googleOAuthReady ? 'Connect your Google account to save media to Drive.' : 'Loading Google sign-in…'}</span>
              <button type="button" className="drive-connect-button" onClick={connectGoogleDrive} disabled={!googleOAuthReady || !googleOAuthConfigured}>
                {driveAccessToken && driveTokenExpiresAt > Date.now() ? 'Reconnect Drive' : 'Connect Google Drive'}
              </button>
            </div>
            <label
              className={`upload-drop${isDragging ? ' is-dragging' : ''}`}
              onDragEnter={(event) => { event.preventDefault(); setIsDragging(true) }}
              onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }}
              onDragLeave={(event) => { if (event.currentTarget === event.target) setIsDragging(false) }}
              onDrop={(event) => {
                event.preventDefault()
                setIsDragging(false)
                addMediaFiles(event.dataTransfer.files)
              }}
            >
              <input type="file" accept=".jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.mp4,.webm,image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,video/mp4,video/webm" multiple onChange={(event) => { addMediaFiles(event.target.files); event.target.value = '' }} />
              <CloudUpload size={24} />
              <strong>{mediaFiles.length ? `${mediaFiles.length} media file${mediaFiles.length > 1 ? 's' : ''} selected` : 'Drop photos or videos here'}</strong>
              <span>Browse device · JPG, PNG, WebP, AVIF, GIF, BMP, MP4 or WebM · 25 MB max each</span>
            </label>
            {mediaPreviews.length > 0 && (
              <div className="memory-photo-previews" aria-label="Selected photos and videos">
                {mediaPreviews.map(({ file, url }, index) => (
                  <figure className="memory-photo-preview" key={`${file.name}-${file.lastModified}-${index}`}>
                    {isVideoFile(file)
                      ? <video src={url} controls muted playsInline preload="metadata" aria-label={file.name} />
                      : <img src={url} alt={file.name} />}
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => setMediaFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                    >
                      <X size={14} />
                    </button>
                    <figcaption title={file.name}>{file.name}</figcaption>
                  </figure>
                ))}
              </div>
            )}

            <label className="drive-links-field"><span><Link2 size={13} /> GOOGLE DRIVE IMAGE LINKS</span><textarea rows={3} value={driveLinks} onChange={(e) => setDriveLinks(e.target.value)} placeholder={'Paste individual Google Drive image links, one per line'} /></label>
            {drivePreviews.length > 0 && <div className="drive-preview-grid">{drivePreviews.map((item, index) => <div className="drive-preview" key={`${item.url}-${index}`}>{item.preview ? <img src={item.preview} alt={`Drive image ${index + 1}`} /> : <div className="drive-preview-invalid"><Link2 size={16} /></div>}<span>{item.preview ? `DRIVE IMAGE ${String(index + 1).padStart(2, '0')}` : 'INVALID LINK'}</span></div>)}</div>}
            <p className="drive-note">Uploads go to the configured Drive folder and are set to “Anyone with the link — Viewer” so visitors can see them. Google access is requested only when you connect; the short-lived token stays in memory and is not saved. Pasted Drive links must already be publicly viewable.</p>
            <p className="drive-setup-hint">{googleDriveSetupHint()}</p>

            <button className="primary-button full-width save-memory-button" disabled={busy || !form.country || !form.state || !form.city}>{busy ? 'Saving your memory…' : <><MapPin size={16} /> Save this memory <ArrowRight size={15} /></>}</button>
          </form>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-footnote">{hasAdminAccess ? 'Photos and videos upload to the configured Google Drive folder.' : 'Sign in with the admin control in the header to continue.'}</div>
      </section>
    </div>
  )
}

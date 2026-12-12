import { useEffect, useState } from 'react'
import { CloudUpload, FileImage, Film, FolderOpen, Link2, RefreshCw, X } from 'lucide-react'
import { api } from '../services/api'
import { isVideoFile, MAX_MEDIA_SIZE_BYTES, SUPPORTED_MEDIA_FILE } from '../services/media'
import { googleDriveAuthorizationError, googleDriveSetupHint } from '../services/googleDriveAuth'

export default function UploadMemoryMediaModal({
  open,
  destination,
  adminSession,
  driveAccessToken,
  driveTokenExpiresAt,
  googleOAuthReady,
  googleOAuthConfigured,
  googleOAuthError,
  onConnectGoogleDrive,
  onSessionExpired,
  onDriveTokenExpired,
  onClose,
  onUploaded,
}) {
  const [mediaFiles, setMediaFiles] = useState([])
  const [mediaPreviews, setMediaPreviews] = useState([])
  const [isDragging, setIsDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('upload')
  const [driveFiles, setDriveFiles] = useState([])
  const [selectedDriveFileIds, setSelectedDriveFileIds] = useState([])
  const [driveFilesLoading, setDriveFilesLoading] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    setMediaFiles([])
    setMode('upload')
    setDriveFiles([])
    setSelectedDriveFileIds([])
    setError('')
    setIsDragging(false)
    return undefined
  }, [open, destination?.slug])

  useEffect(() => {
    if (!open) return undefined
    const previews = mediaFiles.map((file) => ({ file, url: URL.createObjectURL(file) }))
    setMediaPreviews(previews)
    return () => previews.forEach(({ url }) => URL.revokeObjectURL(url))
  }, [mediaFiles, open])

  if (!open) return null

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

  const closeModal = () => {
    setMediaFiles([])
    setMediaPreviews([])
    setDriveFiles([])
    setSelectedDriveFileIds([])
    setError('')
    onClose()
  }

  const refreshDriveFiles = async (accessToken = driveAccessToken) => {
    if (!adminSession?.token) {
      setError('Admin login is required to browse Drive media.')
      return
    }
    if (!accessToken) {
      setError('Connect Google Drive to browse its media.')
      return
    }
    setDriveFilesLoading(true)
    setError('')
    try {
      const files = await api.listDriveFiles(adminSession.token, accessToken)
      setDriveFiles(files)
      setSelectedDriveFileIds([])
    } catch (err) {
      if (err.status === 401) onSessionExpired?.()
      if (err.status === 403 || err.status === 428) onDriveTokenExpired?.()
      setError(err.message)
    } finally {
      setDriveFilesLoading(false)
    }
  }

  const browseDrive = async () => {
    setMode('drive')
    setError('')
    let accessToken = driveAccessToken
    if (!accessToken || driveTokenExpiresAt <= Date.now() + 10000) {
      try {
        accessToken = await onConnectGoogleDrive?.()
      } catch (err) {
        setError(googleDriveAuthorizationError(err))
        return
      }
    }
    await refreshDriveFiles(accessToken)
  }

  const connectDrive = async () => {
    setError('')
    try {
      await onConnectGoogleDrive?.()
    } catch (err) {
      setError(googleDriveAuthorizationError(err))
    }
  }

  const handleUpload = async (event) => {
    event.preventDefault()
    if (!adminSession?.token) {
      setError('Admin login is required to add media to this city.')
      return
    }
    if (!mediaFiles.length) {
      setError('Choose at least one photo or video.')
      return
    }
    if (!driveAccessToken || driveTokenExpiresAt <= Date.now() + 10000) {
      setError(`Connect Google Drive before uploading. ${googleDriveSetupHint()}`)
      return
    }

    setBusy(true)
    setError('')
    try {
      const updatedDestination = await api.addDestinationMedia(adminSession.token, driveAccessToken, destination.slug, mediaFiles)
      onUploaded?.(updatedDestination)
      closeModal()
    } catch (err) {
      if (err.status === 401) onSessionExpired?.()
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleAttachDriveFiles = async () => {
    if (!selectedDriveFileIds.length) {
      setError('Select at least one file from Drive.')
      return
    }
    if (!driveAccessToken || driveTokenExpiresAt <= Date.now() + 10000) {
      setError(`Reconnect Google Drive before attaching files. ${googleDriveSetupHint()}`)
      return
    }

    setBusy(true)
    setError('')
    try {
      const result = await api.attachDriveFiles(
        adminSession.token,
        driveAccessToken,
        destination.slug,
        selectedDriveFileIds,
      )
      onUploaded?.(result.destination)
      if (result.added_count === 0) {
        setSelectedDriveFileIds([])
        setError('Those files are already attached to this city album.')
      } else {
        closeModal()
      }
    } catch (err) {
      if (err.status === 401) onSessionExpired?.()
      if (err.status === 403 || err.status === 428) onDriveTokenExpired?.()
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const attachedFileIds = new Set(
    (destination?.photos || [])
      .filter((photo) => photo.source === 'google_drive')
      .map((photo) => photo.drive_file_id)
      .filter(Boolean),
  )
  const driveConnected = Boolean(driveAccessToken) && driveTokenExpiresAt > Date.now()

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && closeModal()}>
      <section className="memory-modal media-upload-modal" role="dialog" aria-modal="true" aria-labelledby="media-upload-title">
        <button type="button" className="modal-close" onClick={closeModal} aria-label="Close upload dialog"><X size={18} /></button>
        <div className="modal-shell-heading">
          <div className="modal-eyebrow"><span /> ADMIN MEDIA UPLOAD</div>
          <h2 id="media-upload-title">Add to {destination.city}.</h2>
          <p className="modal-intro">These files will be attached to the existing city album, without adding a visit.</p>
        </div>
        <div className="media-modal-tabs" role="tablist" aria-label="Choose media source">
          <button type="button" className={mode === 'upload' ? 'active' : ''} onClick={() => { setMode('upload'); setError('') }}>
            <CloudUpload size={14} /> Upload from device
          </button>
          <button type="button" className={mode === 'drive' ? 'active' : ''} onClick={browseDrive} disabled={!googleOAuthConfigured || !googleOAuthReady}>
            <FolderOpen size={14} /> Choose from Drive
          </button>
        </div>
        <form className="modal-form" onSubmit={handleUpload}>
          {mode === 'upload' ? (
            <>
              <div className="drive-connect-row">
                <span>{!googleOAuthConfigured
                  ? 'Google sign-in needs VITE_GOOGLE_OAUTH_CLIENT_ID in frontend/.env.local.'
                  : driveConnected
                    ? 'Google Drive connected for this upload session.'
                    : googleOAuthError || 'Connect Google Drive to save media to Drive.'}</span>
                <button
                  type="button"
                  className="drive-connect-button"
                  onClick={connectDrive}
                  disabled={!googleOAuthConfigured || !googleOAuthReady}
                >
                  {driveConnected ? 'Reconnect Drive' : 'Connect Google Drive'}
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
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.mp4,.webm,image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,video/mp4,video/webm"
                  multiple
                  onChange={(event) => { addMediaFiles(event.target.files); event.target.value = '' }}
                />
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
              <p className="drive-note"><Link2 size={12} /> Uploaded files will be shared as “Anyone with the link — Viewer” so site visitors can see them.</p>
              <p className="drive-setup-hint">{googleDriveSetupHint()}</p>
              <button className="primary-button full-width save-memory-button" disabled={busy || !mediaFiles.length}>
                {busy ? 'Uploading to Google Drive…' : <><CloudUpload size={16} /> Upload to city album</>}
              </button>
            </>
          ) : (
            <>
              <div className="drive-browser-toolbar">
                <span>{driveFiles.length} supported file{driveFiles.length === 1 ? '' : 's'} in the configured Drive folder</span>
                <button type="button" className="drive-connect-button" onClick={() => refreshDriveFiles()} disabled={driveFilesLoading || !driveConnected}>
                  <RefreshCw size={12} /> Refresh
                </button>
              </div>
              {driveFilesLoading ? (
                <div className="drive-browser-empty"><span className="media-loading-spinner" /> Loading Drive files…</div>
              ) : driveFiles.length ? (
                <div className="drive-file-list" role="group" aria-label="Files in Google Drive folder">
                  {driveFiles.map((file) => {
                    const alreadyAttached = attachedFileIds.has(file.id)
                    const selected = selectedDriveFileIds.includes(file.id)
                    return (
                      <label className={`drive-file-option${alreadyAttached ? ' is-attached' : ''}`} key={file.id}>
                        <input
                          type="checkbox"
                          checked={alreadyAttached || selected}
                          disabled={alreadyAttached || busy}
                          onChange={(event) => setSelectedDriveFileIds((current) => event.target.checked
                            ? [...current, file.id]
                            : current.filter((id) => id !== file.id))}
                        />
                        {file.media_type === 'video' ? <Film size={19} /> : <FileImage size={19} />}
                        <span className="drive-file-detail">
                          <strong title={file.name}>{file.name}</strong>
                          <small>{file.media_type.toUpperCase()} · {(file.size / (1024 * 1024)).toFixed(1)} MB</small>
                        </span>
                        {alreadyAttached && <small className="drive-file-attached-label">IN ALBUM</small>}
                      </label>
                    )
                  })}
                </div>
              ) : (
                <div className="drive-browser-empty">
                  <FolderOpen size={22} />
                  <span>No supported media found in the Drive folder. Files must be under 25 MB.</span>
                </div>
              )}
              <p className="drive-note"><Link2 size={12} /> Selected files will be shared as “Anyone with the link — Viewer” so site visitors can see them.</p>
              <button
                type="button"
                className="primary-button full-width save-memory-button"
                disabled={busy || !selectedDriveFileIds.length}
                onClick={handleAttachDriveFiles}
              >
                {busy ? 'Attaching selected files…' : <><Link2 size={15} /> Attach {selectedDriveFileIds.length || ''} to {destination.city}</>}
              </button>
            </>
          )}
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </div>
  )
}

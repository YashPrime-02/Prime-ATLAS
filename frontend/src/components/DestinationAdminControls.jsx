import { useEffect, useState } from 'react'
import { ShieldCheck, Trash2 } from 'lucide-react'
import { api } from '../services/api'

export default function DestinationAdminControls({ destination, adminSession, onDeleted, onDestinationUpdated, onSessionExpired }) {
  const [visits, setVisits] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!adminSession?.token) {
      setVisits([])
      setError('')
      return undefined
    }
    let active = true
    setError('')
    api.getAdminVisits(adminSession.token, destination.slug)
      .then((adminVisits) => { if (active) setVisits(adminVisits) })
      .catch((loadError) => {
        if (!active) return
        if (loadError.status === 401) onSessionExpired?.()
        else setError(loadError.message)
      })
    return () => { active = false }
  }, [adminSession?.token, destination.slug, onSessionExpired])

  const handleDeleteVisit = async (visit) => {
    const photoCount = visit.photo_count || 0
    const confirmed = window.confirm(
      `Delete the ${visit.visited_on} memory from ${destination.city}? This removes ${photoCount} photo reference${photoCount === 1 ? '' : 's'} from the atlas and permanently deletes local uploads. Google Drive originals will remain in Drive.`,
    )
    if (!confirmed) return

    setBusy(true)
    setError('')
    try {
      await api.deleteTravelVisit(adminSession.token, destination.slug, visit.id)
      const remainingVisits = await api.getAdminVisits(adminSession.token, destination.slug)
      if (!remainingVisits.length) {
        onDeleted()
        return
      }
      setVisits(remainingVisits)
      onDestinationUpdated(await api.getDestination(destination.slug))
    } catch (deleteError) {
      if (deleteError.status === 401) onSessionExpired?.()
      setError(deleteError.message)
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteCity = async () => {
    const confirmed = window.confirm(
      `Delete ${destination.city} and all ${destination.visit_count} visits? This permanently removes local uploads and removes all photo references from the atlas. Google Drive originals will remain in Drive.`,
    )
    if (!confirmed) return

    setBusy(true)
    setError('')
    try {
      await api.deleteTravelDestination(adminSession.token, destination.slug)
      onDeleted()
    } catch (deleteError) {
      if (deleteError.status === 401) onSessionExpired?.()
      setError(deleteError.message)
    } finally {
      setBusy(false)
    }
  }

  if (!adminSession?.token) return null

  return (
    <section className="destination-admin-tools" aria-label="Destination admin controls">
      <div className="destination-admin-panel">
        <div className="destination-admin-heading">
          <span><ShieldCheck size={14} /> ADMIN CONTROLS</span>
        </div>
        <p>Delete individual visits or remove this city and its memories.</p>
        <div className="admin-visit-list">
          {visits.map((visit) => (
            <div className="admin-visit-row" key={visit.id}>
              <span><strong>{visit.visited_on}</strong><small>{visit.photo_count} photo references</small></span>
              <button type="button" onClick={() => handleDeleteVisit(visit)} disabled={busy} aria-label={`Delete memory from ${visit.visited_on}`}>
                <Trash2 size={14} /><span>Delete visit</span>
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="admin-delete-city" onClick={handleDeleteCity} disabled={busy}>
          <Trash2 size={14} /> Delete {destination.city} and all visits
        </button>
      </div>
      {error && <p className="destination-admin-error" role="alert">{error}</p>}
    </section>
  )
}

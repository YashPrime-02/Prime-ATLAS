import { useEffect, useState } from 'react'
import { ImagePlus, LockKeyhole, MapPin, X } from 'lucide-react'
import { api } from '../services/api'

const localDate = () => {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

const unwrapNames = (data) => {
  if (!Array.isArray(data)) return []
  return data.map((item) => typeof item === 'string' ? item : item?.name || item?.state || item?.city || item?.country).filter(Boolean)
}

export default function AddMemoryModal({ open, onClose, onCreated }) {
  const [step, setStep] = useState('login')
  const [token, setToken] = useState('')
  const [credentials, setCredentials] = useState({ username: '', password: '' })
  const [form, setForm] = useState({ country: '', state: '', city: '', visited_on: localDate(), description: '', altitude_m: '', transport_modes: [] })
  const [countries, setCountries] = useState([])
  const [states, setStates] = useState([])
  const [cities, setCities] = useState([])
  const [images, setImages] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setStep('login'); setToken(''); setError('')
    setCredentials({ username: '', password: '' })
    setImages([])
    setForm({ country: '', state: '', city: '', visited_on: localDate(), description: '', altitude_m: '', transport_modes: [] })
    api.getCountries().then((data) => {
      const names = unwrapNames(data)
      setCountries(names)
      const defaultCountry = names.find((name) => name.toLowerCase() === 'india') || names[0] || ''
      setForm((current) => ({ ...current, country: defaultCountry }))
    }).catch((err) => setError(err.message))
  }, [open])

  useEffect(() => {
    if (!open || !form.country) return
    setStates([]); setCities([]); setForm((current) => ({ ...current, state: '', city: '' }))
    api.getStates(form.country).then((data) => setStates(unwrapNames(data))).catch((err) => setError(err.message))
  }, [open, form.country])

  useEffect(() => {
    if (!open || !form.country || !form.state) return
    setCities([]); setForm((current) => ({ ...current, city: '' }))
    api.getCities(form.country, form.state).then((data) => setCities(unwrapNames(data))).catch((err) => setError(err.message))
  }, [open, form.country, form.state])

  if (!open) return null

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const handleLogin = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const result = await api.login(credentials)
      setToken(result.access_token); setStep('form')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const handleSave = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const payload = {
        country: form.country, state: form.state, city: form.city, visited_on: form.visited_on,
        description: form.description, altitude_m: form.altitude_m ? Number(form.altitude_m) : null,
        transport_modes: form.transport_modes,
      }
      await api.createTravel(token, payload, images)
      onCreated?.(); onClose()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  const toggleTransport = (mode) => update('transport_modes', form.transport_modes.includes(mode) ? form.transport_modes.filter((item) => item !== mode) : [...form.transport_modes, mode])

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="memory-modal" role="dialog" aria-modal="true" aria-labelledby="memory-title">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        <div className="modal-eyebrow"><span /> PRIVATE ATLAS ACCESS</div>
        <h2 id="memory-title">{step === 'login' ? 'One step behind the scenes.' : 'Add a new memory.'}</h2>
        <p className="modal-intro">{step === 'login' ? 'Sign in to pin another place to your map.' : 'Give this place its coordinates in your story.'}</p>
        {step === 'login' ? (
          <form onSubmit={handleLogin} className="modal-form">
            <label>Admin username<input autoComplete="username" value={credentials.username} onChange={(e) => setCredentials({ ...credentials, username: e.target.value })} required placeholder="Your admin username" /></label>
            <label>Password<input type="password" autoComplete="current-password" value={credentials.password} onChange={(e) => setCredentials({ ...credentials, password: e.target.value })} required placeholder="••••••••••" /></label>
            <button className="primary-button full-width" disabled={busy}>{busy ? 'Checking access…' : <><LockKeyhole size={16} /> Unlock the atlas</>}</button>
          </form>
        ) : (
          <form onSubmit={handleSave} className="modal-form memory-form">
            <div className="form-grid">
              <label>Country<select value={form.country} onChange={(e) => update('country', e.target.value)} required><option value="">Choose country</option>{countries.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>State / region<select value={form.state} onChange={(e) => update('state', e.target.value)} required disabled={!states.length}><option value="">Choose state</option>{states.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>City<select value={form.city} onChange={(e) => update('city', e.target.value)} required disabled={!cities.length}><option value="">Choose city</option>{cities.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>Date visited<input type="date" value={form.visited_on} onChange={(e) => update('visited_on', e.target.value)} required /></label>
              <label>Altitude (metres)<input type="number" min="-500" max="9000" value={form.altitude_m} onChange={(e) => update('altitude_m', e.target.value)} placeholder="e.g. 1525" /></label>
              <label>Short note<input value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Coffee, clouds & winding roads…" /></label>
            </div>
            <div className="transport-field">
              <span className="field-label">How did you get there?</span>
              <div className="transport-options">{['Car', 'Bike', 'Train', 'Flight', 'Bus', 'Walk', 'Boat'].map((mode) => <button type="button" key={mode} className={form.transport_modes.includes(mode) ? 'transport-chip selected' : 'transport-chip'} onClick={() => toggleTransport(mode)}>{mode}</button>)}</div>
            </div>
            <label className="upload-drop">
              <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(e) => setImages(Array.from(e.target.files || []))} />
              <ImagePlus size={21} /><strong>{images.length ? `${images.length} image${images.length > 1 ? 's' : ''} selected` : 'Drop the memories here'}</strong>
              <span>Choose multiple photos · JPG, PNG or WEBP</span>
            </label>
            <button className="primary-button full-width" disabled={busy || !form.country || !form.state || !form.city}>{busy ? 'Saving memory…' : <><MapPin size={16} /> Pin this place</>}</button>
          </form>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footnote">{step === 'login' ? 'Admin credentials are validated by the backend.' : 'Photos and details are saved to your private atlas.'}</div>
      </section>
    </div>
  )
}

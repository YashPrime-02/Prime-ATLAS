import { useState } from 'react'
import { LockKeyhole, X } from 'lucide-react'
import { api } from '../services/api'

export default function AdminLoginModal({ open, onClose, onAuthenticated }) {
  const [credentials, setCredentials] = useState({ username: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const handleSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const session = await api.login(credentials)
      onAuthenticated(session, credentials.username)
      setCredentials({ username: '', password: '' })
      onClose()
    } catch (loginError) {
      setError(loginError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="admin-login-modal" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close admin login"><X size={18} /></button>
        <div className="modal-eyebrow"><span /> PRIVATE ATLAS ACCESS</div>
        <h2 id="admin-login-title">Welcome back.</h2>
        <p>Sign in once to manage memories across your atlas.</p>
        <form onSubmit={handleSubmit}>
          <label>Admin username
            <input
              autoComplete="username"
              value={credentials.username}
              onChange={(event) => setCredentials((current) => ({ ...current, username: event.target.value }))}
              required
            />
          </label>
          <label>Password
            <input
              type="password"
              autoComplete="current-password"
              value={credentials.password}
              onChange={(event) => setCredentials((current) => ({ ...current, password: event.target.value }))}
              required
            />
          </label>
          {error && <p className="admin-login-modal-error" role="alert">{error}</p>}
          <button type="submit" className="primary-button full-width" disabled={busy}>
            <LockKeyhole size={15} /> {busy ? 'Checking access…' : 'Unlock the atlas'}
          </button>
        </form>
      </section>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Header, Footer } from './components/SiteLayout'
import AddMemoryModal from './components/AddMemoryModal'
import AdminLoginModal from './components/AdminLoginModal'
import Home from './pages/Home'
import PlacePage from './pages/PlacePage'
import CreditsPage from './pages/CreditsPage'
import { api } from './services/api'

const ADMIN_SESSION_KEY = 'elsewhere-admin-session'

function readAdminSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null')
    return saved?.token && saved.expiresAt > Date.now() ? saved : null
  } catch {
    return null
  }
}

export default function App() {
  const [modalOpen, setModalOpen] = useState(false)
  const [adminLoginOpen, setAdminLoginOpen] = useState(false)
  const [adminSession, setAdminSession] = useState(readAdminSession)
  const [pendingMemory, setPendingMemory] = useState(false)
  const [welcomeMessage, setWelcomeMessage] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [initialLocation, setInitialLocation] = useState(null)
  const location = useLocation()
  const openModal = (initial = null) => {
    setInitialLocation(initial)
    if (adminSession?.token) {
      setModalOpen(true)
      return
    }
    setPendingMemory(true)
    setAdminLoginOpen(true)
  }

  const signOut = useCallback((message = '') => {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY)
    } catch {
      message = message || 'Signed out for this page, but the saved browser session could not be cleared.'
    }
    setAdminSession(null)
    setWelcomeMessage(message)
  }, [])
  const onSessionExpired = useCallback(
    () => signOut('Your admin session expired. Please sign in again.'),
    [signOut],
  )

  const handleAuthenticated = (result, username) => {
    const session = {
      token: result.access_token,
      username,
      expiresAt: Date.now() + (result.expires_in || 28800) * 1000,
    }
    let message = username.toLowerCase() === 'admin' ? 'Welcome, Yash Mishra' : `Welcome, ${username}`
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session))
    } catch {
      message += ' — this browser could not remember your session after closing the tab.'
    }
    setAdminSession(session)
    setAdminLoginOpen(false)
    setWelcomeMessage(message)
    if (pendingMemory) {
      setPendingMemory(false)
      setModalOpen(true)
    }
  }

  useEffect(() => {
    if (!adminSession?.token) return undefined
    let active = true
    api.validateAdminSession(adminSession.token).catch((error) => {
      if (!active) return
      if (error.status === 401) signOut('Your admin session expired. Please sign in again.')
      else setWelcomeMessage(`Could not verify the saved admin session: ${error.message}`)
    })
    return () => { active = false }
  }, [adminSession?.token])

  useEffect(() => {
    if (!welcomeMessage) return undefined
    const timeout = window.setTimeout(() => setWelcomeMessage(''), 4500)
    return () => window.clearTimeout(timeout)
  }, [welcomeMessage])

  return (
    <div className="app-shell" key={location.pathname}>
      <Header
        onAddMemory={openModal}
        onAdminLogin={() => setAdminLoginOpen(true)}
        onAdminLogout={() => signOut()}
        adminUser={adminSession?.username?.toLowerCase() === 'admin' ? 'Yash Mishra' : adminSession?.username}
      />
      <Routes>
        <Route path="/" element={<Home refreshKey={refreshKey} onAddMemory={openModal} adminSession={adminSession} onSessionExpired={onSessionExpired} />} />
        <Route path="/place/:slug" element={<PlacePage adminSession={adminSession} onSessionExpired={onSessionExpired} />} />
        <Route path="/credits" element={<CreditsPage />} />
        <Route path="*" element={<Home refreshKey={refreshKey} onAddMemory={openModal} adminSession={adminSession} onSessionExpired={onSessionExpired} />} />
      </Routes>
      <Footer />
      <AddMemoryModal
        open={modalOpen}
        initialLocation={initialLocation}
        adminSession={adminSession}
        onRequestAdminLogin={() => { setModalOpen(false); setAdminLoginOpen(true) }}
        onSessionExpired={onSessionExpired}
        onClose={() => setModalOpen(false)}
        onCreated={() => setRefreshKey((value) => value + 1)}
      />
      <AdminLoginModal open={adminLoginOpen} onClose={() => { setAdminLoginOpen(false); setPendingMemory(false) }} onAuthenticated={handleAuthenticated} />
      {welcomeMessage && <div className="admin-welcome-toast" role="status">{welcomeMessage}</div>}
    </div>
  )
}

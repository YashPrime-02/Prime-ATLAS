
import { useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { Header, Footer } from './components/SiteLayout'
import Home from './pages/Home'
import PlacePage from './pages/PlacePage'
import CreditsPage from './pages/CreditsPage'

export default function App() {
  const location = useLocation()
  const [introOpen, setIntroOpen] = useState(location.pathname === '/')
  const [introCountdown, setIntroCountdown] = useState(7)

  useEffect(() => {
    if (!introOpen) return undefined

    setIntroCountdown(7)

    const countdownTimer = window.setInterval(() => {
      setIntroCountdown((current) => {
        if (current <= 3) {
          window.clearInterval(countdownTimer)
          setIntroOpen(false)
          return 3
        }
        return current - 1
      })
    }, 1000)

    return () => window.clearInterval(countdownTimer)
  }, [introOpen])

  useEffect(() => {
    setIntroOpen(location.pathname === '/')
    setIntroCountdown(7)
  }, [location.pathname])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="app-shell" key={location.pathname}>
      <Header />

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/place/:slug" element={<PlacePage />} />
        <Route path="/credits" element={<CreditsPage />} />
        <Route path="*" element={<Home />} />
      </Routes>

      <Footer />

      {introOpen && (
        <div
          className="site-intro-popup"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to Prime ElseWorlds"
        >
          <div className="site-intro-popup-card">
            <button
              type="button"
              className="site-intro-close"
              onClick={() => setIntroOpen(false)}
              aria-label="Close introduction"
            >
              ×
            </button>

            <span>PRIME ELSE WORLDS</span>
            <h2>This is Yash Mishra’s journey across India.</h2>
            <p>
              A personal atlas of places visited, roads travelled,
              and moments worth keeping.
            </p>
            <small>
              Intro closes automatically in{' '}
              <strong className="intro-countdown">
                {introCountdown}
              </strong>
            </small>
          </div>
        </div>
      )}

      <SpeedInsights />
    </div>
  )
}

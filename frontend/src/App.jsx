import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Header, Footer } from './components/SiteLayout'
import Home from './pages/Home'
import PlacePage from './pages/PlacePage'
import CreditsPage from './pages/CreditsPage'

export default function App() {
  const location = useLocation()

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
    </div>
  )
}

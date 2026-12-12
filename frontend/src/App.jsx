import { useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Header, Footer } from './components/SiteLayout'
import AddMemoryModal from './components/AddMemoryModal'
import Home from './pages/Home'
import PlacePage from './pages/PlacePage'

export default function App() {
  const [modalOpen, setModalOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [initialLocation, setInitialLocation] = useState(null)
  const location = useLocation()
  const openModal = (location = null) => { setInitialLocation(location); setModalOpen(true) }

  return (
    <div className="app-shell" key={location.pathname}>
      <Header onAddMemory={openModal} />
      <Routes>
        <Route path="/" element={<Home refreshKey={refreshKey} onAddMemory={openModal} />} />
        <Route path="/place/:slug" element={<PlacePage />} />
        <Route path="*" element={<Home refreshKey={refreshKey} onAddMemory={openModal} />} />
      </Routes>
      <Footer />
      <AddMemoryModal open={modalOpen} initialLocation={initialLocation} onClose={() => setModalOpen(false)} onCreated={() => setRefreshKey((value) => value + 1)} />
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { gsap } from 'gsap'
import { api } from '../services/api'
import AtlasLoader from './AtlasLoader'
import GlobeStage from './GlobeStage'

const clean = (value = '') => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')

function getStateName(feature) {
  const props = feature?.properties || {}
  return props.shapeName || props.ST_NM || props.NAME_1 || props.name || props.state || 'Unknown region'
}

export default function IndiaMap({ entries, onOpenDestination, onEmptyState }) {
  const [geojson, setGeojson] = useState(null)
  const [error, setError] = useState('')
  const [hovered, setHovered] = useState(null)
  const [selectedRegion, setSelectedRegion] = useState(null)
  const [transitionDestination, setTransitionDestination] = useState(null)
  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const initialBoundsSetRef = useRef(false)
  const transitionRef = useRef(null)
  const transitionTimerRef = useRef(null)

  useEffect(() => {
    let active = true
    api.getIndiaMap().then((data) => active && setGeojson(data)).catch((err) => active && setError(err.message))
    return () => { active = false }
  }, [])

  const stateEntries = useMemo(() => {
    const lookup = new Map()
    entries.filter((entry) => clean(entry.country) === 'india').forEach((entry) => {
      const key = clean(entry.state)
      if (!lookup.has(key)) lookup.set(key, [])
      lookup.get(key).push(entry)
    })
    return lookup
  }, [entries])

  const cityPins = useMemo(() => {
    const unique = new Map()
    entries.filter((entry) => clean(entry.country) === 'india').forEach((entry) => {
      const latitude = Number(entry.latitude)
      const longitude = Number(entry.longitude)
      if (Number.isFinite(latitude) && Number.isFinite(longitude) && !unique.has(entry.slug)) {
        unique.set(entry.slug, { destination: entry, latitude, longitude })
      }
    })
    return [...unique.values()]
  }, [entries])

  const startDestinationTransition = (destination) => {
    setSelectedRegion(null)
    if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current)
    const map = mapInstanceRef.current
    const revealDestination = () => setTransitionDestination(destination)
    if (map && Number.isFinite(Number(destination.latitude)) && Number.isFinite(Number(destination.longitude))) {
      map.once('moveend', revealDestination)
      map.flyTo([Number(destination.latitude), Number(destination.longitude)], Math.max(map.getZoom(), 7), { duration: 1.05 })
      transitionTimerRef.current = window.setTimeout(() => {
        map.off('moveend', revealDestination)
        revealDestination()
      }, 1600)
      return
    }
    revealDestination()
  }

  const onStateClick = (stateName) => {
    const matches = stateEntries.get(clean(stateName)) || []
    const destinations = [...new Map(matches.map((entry) => [entry.slug, entry])).values()]
    if (!destinations.length) {
      onEmptyState?.(stateName)
      return
    }
    if (destinations.length === 1) {
      startDestinationTransition(destinations[0])
      return
    }
    setSelectedRegion({ name: stateName, destinations })
  }

  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return undefined

    const map = L.map(container, {
      center: [22.8, 79],
      zoom: 4,
      minZoom: 3,
      maxZoom: 12,
      zoomControl: false,
      scrollWheelZoom: false,
    })
    mapInstanceRef.current = map
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      crossOrigin: true,
    }).addTo(map)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    map.attributionControl.setPrefix(false)

    const resizeObserver = new ResizeObserver(() => map.invalidateSize())
    resizeObserver.observe(container)
    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapInstanceRef.current = null
      initialBoundsSetRef.current = false
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current)
    }
  }, [geojson])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || !geojson) return undefined

    const stateLayer = L.geoJSON(geojson, {
      style: (feature) => {
        const stateName = getStateName(feature)
        const visited = (stateEntries.get(clean(stateName)) || []).length > 0
        return {
          color: visited ? '#9ce7ff' : '#f4f8ff',
          weight: visited ? 2 : 1.2,
          opacity: 0.88,
          fillColor: visited ? '#48c8ff' : '#94bedc',
          fillOpacity: visited ? 0.3 : 0.035,
          lineJoin: 'round',
        }
      },
      onEachFeature: (feature, layer) => {
        const stateName = getStateName(feature)
        const visits = stateEntries.get(clean(stateName)) || []
        layer.bindTooltip(stateName, { sticky: true, className: 'india-map-tooltip' })
        layer.on('mouseover', (event) => {
          layer.setStyle({ color: '#b8f1ff', weight: 2.8, fillOpacity: visits.length ? 0.42 : 0.1 })
          setHovered({
            name: stateName,
            visits,
            x: event.originalEvent.clientX,
            y: event.originalEvent.clientY,
          })
        })
        layer.on('mouseout', () => {
          stateLayer.resetStyle(layer)
          setHovered(null)
        })
        layer.on('click', () => onStateClick(stateName))
      },
    }).addTo(map)

    if (!initialBoundsSetRef.current) {
      const bounds = stateLayer.getBounds()
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 5 })
        initialBoundsSetRef.current = true
      }
    }
    return () => stateLayer.remove()
  }, [geojson, stateEntries])

  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return undefined
    const markerLayer = L.layerGroup().addTo(map)
    cityPins.forEach(({ destination, latitude, longitude }) => {
      const marker = L.circleMarker([latitude, longitude], {
        radius: 6,
        color: '#071a2c',
        weight: 2,
        fillColor: '#72dcff',
        fillOpacity: 1,
      }).bindTooltip(destination.city, { direction: 'top', className: 'india-map-city-tooltip' })
      marker.on('mouseover', (event) => {
        setHovered({
          name: destination.state,
          city: destination.city,
          visits: [destination],
          x: event.originalEvent.clientX,
          y: event.originalEvent.clientY,
        })
      })
      marker.on('mouseout', () => setHovered(null))
      marker.on('click', () => startDestinationTransition(destination))
      marker.addTo(markerLayer)
    })
    return () => markerLayer.remove()
  }, [cityPins])

  useEffect(() => {
    if (!transitionDestination || !transitionRef.current) return undefined
    const overlay = transitionRef.current
    const globe = overlay.querySelector('.globe-stage')
    const label = overlay.querySelector('.earth-zoom-label')
    const timeline = gsap.timeline({
      onComplete: () => onOpenDestination(transitionDestination),
    })
    timeline
      .fromTo(overlay, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.28, ease: 'power2.out' })
      .fromTo(globe, { scale: 0.78 }, { scale: 3.15, duration: 1.4, ease: 'power4.in' })
      .to(label, { opacity: 0, y: -14, duration: 0.25 }, '-=0.45')
    return () => timeline.kill()
  }, [transitionDestination, onOpenDestination])

  if (!geojson && !error) return <div className="map-loading"><AtlasLoader label="Drawing the atlas" /></div>
  if (error) return <div className="map-error"><strong>The map could not load.</strong><span>{error}</span><small>Check the backend and INDIA_GEOJSON_URL setting.</small></div>

  return (
    <>
    <div className="map-stage">
      <div className="map-ambient map-ambient-one" />
      <div className="map-ambient map-ambient-two" />
      <div className="india-leaflet" ref={mapContainerRef} role="application" aria-label="Interactive OpenStreetMap of India with state boundaries" />
      <div className="map-caption map-caption-top"><span className="caption-dot" /> YOUR INDIA, IN RELIEF</div>
      <div className="map-caption map-caption-bottom">SELECT A STATE OR CITY PIN TO EXPLORE</div>
      {hovered && (
        <div className="map-tooltip" style={{ left: Math.min(window.innerWidth - 270, Math.max(16, hovered.x + 18)), top: Math.max(16, hovered.y - 18) }}>
          <span className="tooltip-kicker">{hovered.city ? 'DESTINATION PINNED' : hovered.visits.length ? 'YOUR FOOTPRINT' : 'NOT EXPLORED YET'}</span>
          <strong>{hovered.city || hovered.name}</strong>
          {hovered.city ? <p>{hovered.name} · {hovered.visits[0].photos?.length || 0} photographs</p> : hovered.visits.length ? <p>{[...new Set(hovered.visits.map((item) => item.city))].join(' · ')}</p> : <p>No memories pinned here yet.</p>}
        </div>
      )}
      {selectedRegion && (
        <div className="map-city-picker" role="dialog" aria-label={`Choose a destination in ${selectedRegion.name}`}>
          <button type="button" className="city-picker-close" onClick={() => setSelectedRegion(null)} aria-label="Close city list">×</button>
          <span className="city-picker-kicker">YOUR STOPS IN</span>
          <strong className="city-picker-state">{selectedRegion.name}</strong>
          <div className="city-picker-list">
            {selectedRegion.destinations.map((destination) => (
              <button type="button" key={destination.slug} onClick={() => startDestinationTransition(destination)}>
                <span><b>{destination.city}</b><small>{destination.photos?.length || 0} photographs</small></span>
                <span className="city-picker-arrow">↗</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
    {transitionDestination && (
      <div className="earth-zoom-overlay" ref={transitionRef} aria-live="polite">
        <GlobeStage
          focusLocation={transitionDestination.latitude != null && transitionDestination.longitude != null ? {
            latitude: transitionDestination.latitude,
            longitude: transitionDestination.longitude,
            name: transitionDestination.city,
          } : null}
          animateFocus={transitionDestination.latitude != null && transitionDestination.longitude != null}
        />
        <div className="earth-zoom-label"><span>DESTINATION LOCKED</span><strong>{transitionDestination.city}</strong><small>{transitionDestination.state} · INDIA</small></div>
      </div>
    )}
    </>
  )
}

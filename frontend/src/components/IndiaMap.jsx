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
  return props.ST_NM || props.st_nm || props.NAME_1 || props.state || props.shapeName || props.name || 'Unknown region'
}

const VISITED_STATE_COLOR = '#f28c45'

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

  const stateCoverage = useMemo(() => {
    const stateNames = new Set(
      (geojson?.features || [])
        .map(getStateName)
        .filter((name) => name !== 'Unknown region')
        .map(clean),
    )
    const covered = [...stateEntries.keys()].filter((name) => stateNames.has(name)).length
    return {
      total: stateNames.size,
      covered,
      percent: stateNames.size ? Math.round((covered / stateNames.size) * 100) : 0,
    }
  }, [geojson, stateEntries])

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
      zoomSnap: 0.25,
      maxZoom: 12,
      zoomControl: false,
      scrollWheelZoom: false,
      dragging: false,
      touchZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      attributionControl: false,
    })
    mapInstanceRef.current = map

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
        const visited = stateEntries.has(clean(stateName))
        return {
          color: visited ? '#ffc28e' : '#46647c',
          weight: visited ? 0.8 : 0.55,
          opacity: visited ? 0.92 : 0.7,
          fillColor: visited ? VISITED_STATE_COLOR : '#19364c',
          fillOpacity: visited ? 0.96 : 0.9,
          lineJoin: 'round',
        }
      },
      onEachFeature: (feature, layer) => {
        const stateName = getStateName(feature)
        const visits = stateEntries.get(clean(stateName)) || []
        const visited = visits.length > 0
        layer.bindTooltip(stateName, { sticky: true, className: 'india-map-tooltip' })
        layer.on('mouseover', (event) => {
          layer.setStyle({
            color: '#f4fbff',
            weight: 1.35,
            fillColor: visited ? '#ffa75f' : '#39708f',
            fillOpacity: 1,
          })
          setHovered({
            name: stateName,
            visits,
            cities: [...new Map(visits.map((entry) => [clean(entry.city), entry.city])).values()],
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
        map.fitBounds(bounds, { padding: [16, 16], maxZoom: 6.25 })
        map.setZoom(Math.min(map.getZoom() + 0.25, 6.25), { animate: false })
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
      const marker = L.marker([latitude, longitude], {
        icon: L.divIcon({
          className: 'city-pin-icon',
          html: '<span class="city-pin-pulse"></span><span class="city-pin-core"></span>',
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        }),
        riseOnHover: true,
      }).bindTooltip(destination.city, { direction: 'top', className: 'india-map-city-tooltip' })
      marker.on('mouseover', (event) => {
        setHovered({
          name: destination.state,
          city: destination.city,
          visits: [destination],
          cities: [destination.city],
          x: event.originalEvent.clientX,
          y: event.originalEvent.clientY,
        })
      })
      marker.on('mouseout', () => setHovered(null))
      marker.on('click', () => startDestinationTransition(destination))
      marker.addTo(markerLayer)
    })
    return () => markerLayer.remove()
  }, [cityPins, geojson])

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
  if (error) return <div className="map-error"><strong>We couldn’t load the map.</strong><span>{error}</span><small>Check your connection and refresh the page.</small></div>

  return (
    <>
    <div className="map-stage">
      <div className="map-ambient map-ambient-one" />
      <div className="map-ambient map-ambient-two" />
      <div className="india-leaflet" ref={mapContainerRef} role="application" aria-label="Interactive 3D map of India with visited states highlighted" />
      <div className="map-zoom-controls" aria-label="Map zoom controls">
        <button type="button" onClick={() => mapInstanceRef.current?.zoomIn()} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => mapInstanceRef.current?.zoomOut()} aria-label="Zoom out">−</button>
      </div>
      <div className="map-caption map-caption-top"><span className="caption-dot" /> YOUR JOURNEY THROUGH INDIA</div>
      <div className="map-coverage-card" aria-label={`${stateCoverage.percent}% of Indian states and union territories visited`}>
        <span>INDIA VISITED</span>
        <strong>{stateCoverage.percent}%</strong>
        <small>{stateCoverage.covered} / {stateCoverage.total} STATES &amp; UTs</small>
        <div className="map-coverage-track"><i style={{ width: `${stateCoverage.percent}%` }} /></div>
      </div>
      <div className="map-caption map-caption-bottom">
        <span className="map-key-item"><i className="map-key-visited" /> VISITED</span>
        <span className="map-key-item"><i className="map-key-unvisited" /> NOT VISITED</span>
        <span className="map-key-item"><i className="map-key-city" /> CITY MARKER</span>
        <span>{stateCoverage.covered} STATES &amp; UTs VISITED</span>
      </div>
      {hovered && (
        <div className="map-tooltip" style={{ left: Math.min(window.innerWidth - 270, Math.max(16, hovered.x + 18)), top: Math.max(16, hovered.y - 18) }}>
          <span className="tooltip-kicker">{hovered.city ? 'CITY MEMORY' : hovered.visits.length ? 'STATE VISITED' : 'NOT VISITED YET'}</span>
          <strong>{hovered.city || hovered.name}</strong>
          {hovered.city
            ? <p>{hovered.name} · {hovered.visits[0].photos?.length || 0} {hovered.visits[0].photos?.length === 1 ? 'memory' : 'memories'} saved</p>
            : <p>{hovered.cities.length} {hovered.cities.length === 1 ? 'destination' : 'destinations'} visited{hovered.cities.length ? ` · ${hovered.cities.join(' · ')}` : ''}</p>}
        </div>
      )}
      {selectedRegion && (
        <div className="map-city-picker" role="dialog" aria-label={`Choose a destination in ${selectedRegion.name}`}>
          <button type="button" className="city-picker-close" onClick={() => setSelectedRegion(null)} aria-label="Close city list">×</button>
          <span className="city-picker-kicker">{selectedRegion.destinations.length} {selectedRegion.destinations.length === 1 ? 'DESTINATION' : 'DESTINATIONS'} IN</span>
          <strong className="city-picker-state">{selectedRegion.name}</strong>
          <div className="city-picker-list">
            {selectedRegion.destinations.map((destination) => (
              <button type="button" key={destination.slug} onClick={() => startDestinationTransition(destination)}>
                <span><b>{destination.city}</b><small>{destination.photos?.length || 0} {(destination.photos?.length || 0) === 1 ? 'memory' : 'memories'}</small></span>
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
        <div className="earth-zoom-label"><span>NEXT STOP</span><strong>{transitionDestination.city}</strong><small>{transitionDestination.state} · INDIA</small></div>
      </div>
    )}
    </>
  )
}

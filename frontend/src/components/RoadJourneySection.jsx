import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../services/api'
import AtlasLoader from './AtlasLoader'

const EARTH_RADIUS_KM = 6371

const haversineDistance = (a, b) => {
  const toRadians = (degrees) => degrees * Math.PI / 180
  const latitudeDelta = toRadians(b.latitude - a.latitude)
  const longitudeDelta = toRadians(b.longitude - a.longitude)
  const latitudeA = toRadians(a.latitude)
  const latitudeB = toRadians(b.latitude)
  const hav = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(longitudeDelta / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav))
}

export default function RoadJourneySection({ entries, onClose }) {
  const mapContainerRef = useRef(null)
  const mapRef = useRef(null)
  const routeRef = useRef(null)
  const progressRef = useRef(null)
  const carRef = useRef(null)
  const animationRef = useRef(null)
  const stateLayerRef = useRef(null)
  const stateStyleRef = useRef(null)
  const orbRefsRef = useRef([])
  const [geojson, setGeojson] = useState(null)
  const [status, setStatus] = useState('ready')
  const [distance, setDistance] = useState(0)
  const [currentStop, setCurrentStop] = useState(null)

  const destinations = useMemo(() => {
    const unique = new Map()
    entries.forEach((entry) => {
      if (entry.latitude != null && entry.longitude != null && !unique.has(entry.slug)) {
        unique.set(entry.slug, entry)
      }
    })
    return [...unique.values()].sort((a, b) => b.latitude - a.latitude)
  }, [entries])

  const estimatedDistance = useMemo(() => {
    let directDistance = 0
    for (let index = 1; index < destinations.length; index += 1) {
      directDistance += haversineDistance(destinations[index - 1], destinations[index])
    }
    return Math.round(directDistance * 1.18)
  }, [destinations])

  const distanceComparison = useMemo(() => {
    if (!estimatedDistance) return 'An open-road route across India.'
    const delhiMumbai = 1400
    const indiaNorthSouth = 3200
    if (estimatedDistance >= indiaNorthSouth) {
      return `About ${(estimatedDistance / indiaNorthSouth).toFixed(1)}× India’s north–south road span`
    }
    if (estimatedDistance >= delhiMumbai) {
      return `About ${(estimatedDistance / delhiMumbai).toFixed(1)}× the Delhi–Mumbai road distance`
    }
    return `Nearly ${(estimatedDistance / 800).toFixed(1)}× the Mumbai–Pune road distance`
  }, [estimatedDistance])

  useEffect(() => {
    let active = true
    api.getIndiaMap().then((data) => { if (active) setGeojson(data) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const container = mapContainerRef.current
    if (!container || !geojson) return undefined

    const map = L.map(container, {
      center: [22.8, 79],
      zoom: 4.25,
      zoomSnap: 0.25,
      minZoom: 3.5,
      maxZoom: 8,
      zoomControl: true,
      scrollWheelZoom: false,
      dragging: true,
      touchZoom: true,
      doubleClickZoom: true,
      attributionControl: false,
    })
    mapRef.current = map

    const clean = (value = '') => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')
    const getStateName = (feature) => {
      const props = feature?.properties || {}
      return props.ST_NM || props.st_nm || props.NAME_1 || props.state || props.shapeName || props.name || 'Unknown region'
    }
    const routeStates = new Set(destinations.map((destination) => clean(destination.state)))
    const stateLayer = L.geoJSON(geojson, {
      style: (feature) => {
        const stateName = getStateName(feature)
        return {
          color: '#46647c',
          weight: 0.55,
          opacity: 0.66,
          fillColor: '#17304a',
          fillOpacity: 0.62,
        }
      },
    }).addTo(map)
    const routeStateLayers = new Map()
    stateLayer.eachLayer((layer) => {
      const stateName = getStateName(layer.feature)
      if (!routeStates.has(clean(stateName)) || !layer.getBounds?.().isValid()) return
      const bounds = layer.getBounds()
      const area = Math.abs(bounds.getEast() - bounds.getWest()) * Math.abs(bounds.getNorth() - bounds.getSouth())
      const existing = routeStateLayers.get(clean(stateName))
      if (!existing || area > existing.area) {
        routeStateLayers.set(clean(stateName), { layer, stateName, area })
      }
    })
    routeStateLayers.forEach(({ layer, stateName }) => {
      layer.bindTooltip(stateName, {
        permanent: true,
        direction: 'center',
        className: 'road-state-label',
        opacity: 1,
      })
    })
    stateLayerRef.current = stateLayer
    stateStyleRef.current = { stateLayer, getStateName, clean }

    const points = destinations.map((destination) => [destination.latitude, destination.longitude])
    if (points.length > 1) {
      orbRefsRef.current = []
      destinations.forEach((destination, index) => {
        const orb = L.marker([destination.latitude, destination.longitude], {
          icon: L.divIcon({
            className: `road-destination-orb${index === 0 ? ' is-active' : ''}`,
            html: '<span class="road-destination-orb-core"></span>',
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          }),
          interactive: false,
        }).addTo(map)
        orbRefsRef.current.push(orb)
      })
      routeRef.current = L.polyline(points, {
        color: '#79dfff',
        weight: 3,
        opacity: 0.32,
        dashArray: '3 9',
      })
      progressRef.current = L.polyline([], {
        color: '#8fe1ff',
        weight: 5,
        opacity: 1,
        lineCap: 'round',
      }).addTo(map)

      const carIcon = L.divIcon({
        className: 'road-journey-car',
        html: '<div class="road-car-visual"><span class="road-car-glow"></span><span class="road-car-body" aria-hidden="true">🚙</span></div>',
        iconSize: [54, 54],
        iconAnchor: [27, 27],
      })
      carRef.current = L.marker(points[0], { icon: carIcon, interactive: false }).addTo(map)
      carRef.current.bindTooltip('', {
        permanent: true,
        direction: 'top',
        offset: [0, -24],
        className: 'road-city-tooltip',
        opacity: 1,
      })
      carRef.current.openTooltip()

      const bounds = L.latLngBounds(points)
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 5.5 })
    }

    const resizeObserver = new ResizeObserver(() => map.invalidateSize())
    resizeObserver.observe(container)
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current)
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
    }
  }, [geojson, destinations])

  const startJourney = () => {
    if (!destinations.length || !progressRef.current || !carRef.current) return
    if (animationRef.current) cancelAnimationFrame(animationRef.current)

    const points = destinations.map((destination) => [destination.latitude, destination.longitude])
    progressRef.current.setLatLngs([])
    routeRef.current?.remove()
    routeRef.current = L.polyline(points, {
      color: '#79dfff',
      weight: 3,
      opacity: 0.32,
      dashArray: '3 9',
    }).addTo(mapRef.current)
    routeRef.current.setStyle({ opacity: 0 })
    window.setTimeout(() => routeRef.current?.setStyle({ opacity: 0.32 }), 120)
    carRef.current.setLatLng(points[0])
    carRef.current.bindTooltip('', {
      permanent: true,
      direction: 'top',
      offset: [0, -24],
      className: 'road-city-tooltip',
      opacity: 1,
    })
    carRef.current.openTooltip()
    setStatus('running')
    setDistance(0)
    setCurrentStop(destinations[0])
    orbRefsRef.current.forEach((orb, index) => {
      orb.setIcon(L.divIcon({
        className: `road-destination-orb${index === 0 ? ' is-active' : ''}`,
        html: '<span class="road-destination-orb-core"></span>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }))
    })
    stateStyleRef.current?.stateLayer.eachLayer((layer) => {
      stateStyleRef.current.stateLayer.resetStyle(layer)
    })

    const timeline = []
    timeline.push({ type: 'pause', duration: 700, stopIndex: 0 })
    for (let leg = 0; leg < points.length - 1; leg += 1) {
      timeline.push({ type: 'leg', duration: 1550, leg })
      timeline.push({ type: 'pause', duration: 720, stopIndex: leg + 1 })
    }
    const totalDuration = timeline.reduce((sum, item) => sum + item.duration, 0)
    const startedAt = performance.now()

    const tooltipMarkup = (destination) => `
      <div class="road-tooltip-content">
        <span>ROAD POSITION</span>
        <strong>${destination.city}</strong>
        <small>${destination.state || ''}</small>
        <em>${Number(destination.latitude).toFixed(3)}°N · ${Number(destination.longitude).toFixed(3)}°E</em>
      </div>
    `
    carRef.current.setTooltipContent(tooltipMarkup(destinations[0]))

    let lastStopIndex = -1
    const animate = (now) => {
      const elapsed = Math.min(totalDuration, now - startedAt)
      let cursor = 0
      let legProgress = 0
      let activeLeg = null
      let activeStopIndex = null

      for (const item of timeline) {
        if (elapsed >= cursor && elapsed < cursor + item.duration) {
          const local = (elapsed - cursor) / item.duration
          if (item.type === 'leg') {
            activeLeg = item.leg
            legProgress = local
          } else {
            activeStopIndex = item.stopIndex
          }
          break
        }
        cursor += item.duration
      }

      if (activeStopIndex != null) {
        const stop = destinations[activeStopIndex]
        carRef.current.setLatLng([stop.latitude, stop.longitude])
        if (activeStopIndex !== lastStopIndex) {
          lastStopIndex = activeStopIndex
          setCurrentStop(stop)
          carRef.current.setTooltipContent(tooltipMarkup(stop))
          orbRefsRef.current.forEach((orb, index) => {
            orb.setIcon(L.divIcon({
              className: `road-destination-orb${index <= activeStopIndex ? ' is-active' : ''}`,
              html: '<span class="road-destination-orb-core"></span>',
              iconSize: [28, 28],
              iconAnchor: [14, 14],
            }))
          })
          stateStyleRef.current?.stateLayer.eachLayer((layer) => {
            const stateName = stateStyleRef.current.getStateName(layer.feature)
            const normalizeState = (value) => stateStyleRef.current.clean(value)
              .replace(/^jammuandkashmir$/, 'jammukashmir')
              .replace(/^jammuandkashmirut$/, 'jammukashmir')
            if (normalizeState(stateName) === normalizeState(stop.state)) {
              layer.setStyle({
                color: '#ffc18a',
                weight: 1.15,
                opacity: 1,
                fillColor: '#f28c45',
                fillOpacity: 0.82,
              })
            }
          })
        }
        progressRef.current.setLatLngs(points.slice(0, activeStopIndex + 1))
      }

      if (activeLeg != null) {
        const eased = legProgress < 0.5
          ? 4 * legProgress ** 3
          : 1 - ((-2 * legProgress + 2) ** 3) / 2
        const start = points[activeLeg]
        const end = points[activeLeg + 1]
        const curve = Math.sin(eased * Math.PI) * 0.45
        const position = [
          start[0] + (end[0] - start[0]) * eased + curve * (activeLeg % 2 ? -0.18 : 0.18),
          start[1] + (end[1] - start[1]) * eased + curve * (activeLeg % 2 ? 0.18 : -0.18),
        ]
        carRef.current.setLatLng(position)
        setCurrentStop(destinations[activeLeg + (eased > 0.82 ? 1 : 0)])
        progressRef.current.setLatLngs([
          ...points.slice(0, activeLeg),
          position,
        ])
      }

      const overallProgress = Math.min(1, elapsed / totalDuration)
      setDistance(Math.round(estimatedDistance * overallProgress))

      if (elapsed < totalDuration) {
        animationRef.current = requestAnimationFrame(animate)
      } else {
        carRef.current.setLatLng(points[points.length - 1])
        progressRef.current.setLatLngs(points)
        setCurrentStop(destinations[destinations.length - 1])
        carRef.current.setTooltipContent(tooltipMarkup(destinations[destinations.length - 1]))
        carRef.current.closeTooltip()
        setStatus('complete')
        setDistance(estimatedDistance)
      }
    }
    animationRef.current = requestAnimationFrame(animate)
  }

  if (!geojson) {
    return (
      <section className="road-journey-section">
        <div className="road-journey-loading"><AtlasLoader label="Preparing the road edition" /></div>
      </section>
    )
  }

  return (
    <section className="road-journey-section" id="road-journey">
      <div className="road-journey-heading">
        <div>
          <div className="section-eyebrow">ROAD JOURNEY EDITION</div>
          <h2>Across <em>India.</em></h2>
        </div>
        <button type="button" className="road-journey-close" onClick={onClose}>Close edition</button>
      </div>

      <div className="road-journey-map-wrap">
        <div ref={mapContainerRef} className="road-journey-map" aria-label="Animated road journey across India" />
        {status === 'ready' && (
          <div className="road-play-prompt" role="note">
            <span className="road-play-prompt-pulse" aria-hidden="true">▶</span>
            <div>
              <strong>Start the journey</strong>
              <small>Click the Play Journey button</small>
            </div>
          </div>
        )}
        <div className="road-journey-route-card">
          <span>{status === 'complete' ? 'ROAD JOURNEY COMPLETE' : status === 'running' ? 'JOURNEY IN PROGRESS' : 'ESTIMATED ROAD DISTANCE'}</span>
          <strong>{distance.toLocaleString('en-IN')} km</strong>
          <small>{destinations.length} destinations · road estimate</small>
        </div>
        {status === 'complete' && (
          <div className="road-journey-summary">
            <span>YOU TRAVELED</span>
            <strong>{estimatedDistance.toLocaleString('en-IN')} km</strong>
            <small>{destinations[0]?.city} to {destinations[destinations.length - 1]?.city}</small>
            <b>{distanceComparison}</b>
          </div>
        )}
      </div>

      <div className="road-journey-actions">
        <button type="button" onClick={startJourney} disabled={status === 'running'}>
          {status === 'complete' ? 'Replay journey' : status === 'running' ? 'Journey in progress' : 'Start road journey'}
        </button>
        <p>Distance is an estimate based on direct route distance adjusted for road travel, not live navigation.</p>
      </div>
    </section>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { geoCentroid, geoMercator, geoPath } from 'd3-geo'
import { gsap } from 'gsap'
import { api } from '../services/api'
import AtlasLoader from './AtlasLoader'

const clean = (value = '') => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')

const CULTURAL_PALETTE = {
  rajasthan: '#c98b58', gujarat: '#d1a34f', maharashtra: '#b87952', goa: '#6d9d91',
  karnataka: '#6d9b98', kerala: '#859a72', 'tamil nadu': '#bd725b', telangana: '#b98755',
  'andhra pradesh': '#c28f5d', 'uttar pradesh': '#bd8b63', 'madhya pradesh': '#a98563',
  'west bengal': '#b96f69', assam: '#7e9c78', 'himachal pradesh': '#7d91aa',
  uttarakhand: '#70968b', punjab: '#c5a15c', 'jammu and kashmir': '#8296ae', ladakh: '#b5a176',
}

function getStateName(feature) {
  const props = feature?.properties || {}
  return props.shapeName || props.ST_NM || props.NAME_1 || props.name || props.state || 'Unknown region'
}

export default function IndiaMap({ entries, onOpenDestination, onEmptyState }) {
  const [geojson, setGeojson] = useState(null)
  const [error, setError] = useState('')
  const [hovered, setHovered] = useState(null)
  const svgRef = useRef(null)
  const stageRef = useRef(null)

  useEffect(() => {
    let active = true
    api.getIndiaMap().then((data) => active && setGeojson(data)).catch((err) => active && setError(err.message))
    return () => { active = false }
  }, [])

  const stateEntries = useMemo(() => {
    const lookup = new Map()
    entries.forEach((entry) => {
      const key = clean(entry.state)
      if (!lookup.has(key)) lookup.set(key, [])
      lookup.get(key).push(entry)
    })
    return lookup
  }, [entries])

  const projectionData = useMemo(() => {
    if (!geojson?.features?.length) return null
    const projection = geoMercator().fitExtent([[28, 24], [872, 816]], geojson)
    return { projection, path: geoPath(projection) }
  }, [geojson])

  const onStateClick = (feature, stateName) => {
    const matches = stateEntries.get(clean(stateName)) || []
    if (!matches.length) {
      onEmptyState?.(stateName)
      return
    }
    const destination = matches[0]
    const [cx, cy] = projectionData.projection(geoCentroid(feature))
    gsap.killTweensOf(svgRef.current)
    gsap.to(svgRef.current, {
      scale: 2.35,
      transformOrigin: `${cx}px ${cy}px`,
      filter: 'blur(1.5px) brightness(1.12)',
      duration: 1.05,
      ease: 'power3.inOut',
      onComplete: () => onOpenDestination(destination),
    })
  }

  if (!geojson && !error) return <div className="map-loading"><AtlasLoader label="Drawing the atlas" /></div>
  if (error) return <div className="map-error"><strong>The map could not load.</strong><span>{error}</span><small>Check the backend and INDIA_GEOJSON_URL setting.</small></div>

  return (
    <div className="map-stage" ref={stageRef}>
      <div className="map-ambient map-ambient-one" />
      <div className="map-ambient map-ambient-two" />
      <svg ref={svgRef} className="india-map-svg" viewBox="0 0 900 840" role="img" aria-label="Interactive map of Indian states">
        <defs>
          <filter id="map-shadow" x="-30%" y="-30%" width="170%" height="170%">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#67513a" floodOpacity=".18" />
          </filter>
          <linearGradient id="map-unvisited" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#e7e1d4" /><stop offset="1" stopColor="#d7d0c1" />
          </linearGradient>
        </defs>
        <g className="map-shapes" filter="url(#map-shadow)">
          {geojson.features.map((feature, index) => {
            const stateName = getStateName(feature)
            const visits = stateEntries.get(clean(stateName)) || []
            const fill = visits.length ? (CULTURAL_PALETTE[stateName.toLowerCase()] || '#b9825d') : 'url(#map-unvisited)'
            return (
              <path
                key={`${clean(stateName)}-${index}`}
                d={projectionData.path(feature) || ''}
                fill={fill}
                className={`state-shape ${visits.length ? 'is-visited' : ''} ${hovered?.name === stateName ? 'is-hovered' : ''}`}
                onMouseEnter={(event) => setHovered({ name: stateName, visits, x: event.clientX, y: event.clientY })}
                onMouseMove={(event) => setHovered((current) => current ? { ...current, x: event.clientX, y: event.clientY } : current)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onStateClick(feature, stateName)}
                tabIndex={0}
                role="button"
                aria-label={`${stateName}, ${visits.length} travel entries`}
                onKeyDown={(event) => event.key === 'Enter' && onStateClick(feature, stateName)}
              />
            )
          })}
        </g>
      </svg>
      <div className="map-caption map-caption-top"><span className="caption-dot" /> YOUR INDIA, IN COLOUR</div>
      <div className="map-caption map-caption-bottom">CLICK A COLOURED STATE TO EXPLORE</div>
      {hovered && (
        <div className="map-tooltip" style={{ left: Math.min(window.innerWidth - 270, Math.max(16, hovered.x + 18)), top: Math.max(16, hovered.y - 18) }}>
          <span className="tooltip-kicker">{hovered.visits.length ? 'YOUR FOOTPRINT' : 'NOT EXPLORED YET'}</span>
          <strong>{hovered.name}</strong>
          {hovered.visits.length ? <p>{[...new Set(hovered.visits.map((item) => item.city))].join(' · ')}</p> : <p>No memories pinned here yet.</p>}
        </div>
      )}
    </div>
  )
}

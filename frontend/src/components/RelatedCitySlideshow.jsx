import { useEffect, useMemo, useState } from 'react'
import { ExternalLink } from 'lucide-react'

const FAMOUS_SPOTS = {
  mumbai: ['Gateway of India', 'Taj Mahal Palace', 'Chhatrapati Shivaji Terminus', 'Haji Ali Dargah', 'Marine Drive', 'Bandra Worli Sea Link', 'Elephanta Caves'],
  delhi: ['India Gate', 'Red Fort', 'Qutub Minar', 'Humayun Tomb', 'Lotus Temple', 'Jama Masjid'],
  newdelhi: ['India Gate', 'Red Fort', 'Qutub Minar', 'Humayun Tomb', 'Lotus Temple', 'Jama Masjid'],
  bengaluru: ['Vidhana Soudha', 'Bangalore Palace', 'Lalbagh Botanical Garden', 'Tipu Sultan Summer Palace', 'Cubbon Park'],
  bangalore: ['Vidhana Soudha', 'Bangalore Palace', 'Lalbagh Botanical Garden', 'Tipu Sultan Summer Palace', 'Cubbon Park'],
  jaipur: ['Hawa Mahal', 'Amer Fort', 'Jaipur City Palace', 'Jantar Mantar Jaipur', 'Jal Mahal'],
  agra: ['Taj Mahal', 'Agra Fort', 'Fatehpur Sikri'],
  varanasi: ['Dashashwamedh Ghat', 'Kashi Vishwanath Temple', 'Assi Ghat', 'Sarnath'],
  kolkata: ['Victoria Memorial', 'Howrah Bridge', 'Dakshineswar Temple', 'Indian Museum Kolkata'],
  chennai: ['Marina Beach Chennai', 'Kapaleeshwarar Temple', 'Fort St George Chennai'],
  hyderabad: ['Charminar', 'Golconda Fort', 'Chowmahalla Palace', 'Hussain Sagar'],
  kochi: ['Fort Kochi', 'Chinese Fishing Nets Kochi', 'Mattancherry Palace'],
  goa: ['Basilica of Bom Jesus', 'Fort Aguada', 'Dudhsagar Falls'],
  panaji: ['Basilica of Bom Jesus', 'Fort Aguada', 'Dudhsagar Falls'],
  coorg: ['Abbey Falls', 'Raja Seat Madikeri', 'Madikeri Fort', 'Dubare Elephant Camp'],
  madikeri: ['Abbey Falls', 'Raja Seat Madikeri', 'Madikeri Fort', 'Dubare Elephant Camp'],
  mysuru: ['Mysore Palace', 'Chamundeshwari Temple', 'Brindavan Gardens'],
  mysore: ['Mysore Palace', 'Chamundeshwari Temple', 'Brindavan Gardens'],
  udaipur: ['City Palace Udaipur', 'Lake Pichola', 'Jag Mandir', 'Sajjangarh Palace'],
  jodhpur: ['Mehrangarh Fort', 'Umaid Bhawan Palace', 'Jaswant Thada'],
  amritsar: ['Golden Temple', 'Jallianwala Bagh', 'Wagah Border'],
  rishikesh: ['Lakshman Jhula', 'Ram Jhula Rishikesh', 'Triveni Ghat'],
  shimla: ['Christ Church Shimla', 'The Ridge Shimla', 'Jakhoo Temple'],
  srinagar: ['Dal Lake', 'Mughal Gardens Srinagar', 'Shankaracharya Temple'],
  ooty: ['Ooty Lake', 'Doddabetta Peak', 'Nilgiri Mountain Railway'],
  darjeeling: ['Darjeeling Himalayan Railway', 'Tiger Hill Darjeeling', 'Peace Pagoda Darjeeling'],
  leh: ['Leh Palace', 'Shanti Stupa Leh', 'Thiksey Monastery'],
}
const NO_CURATED_SPOTS = Object.freeze([])

const normalize = (value) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')

function metadataText(value) {
  if (!value) return ''
  return new DOMParser().parseFromString(value, 'text/html').body.textContent
    .replace(/\s+/g, ' ')
    .trim()
}

function isWikimediaUrl(value, hostnames) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && hostnames.includes(url.hostname)
  } catch {
    return false
  }
}

function toSlide(page, spot) {
  const image = page.imageinfo?.[0]
  const title = page.title.replace(/^File:/, '')
  const titleWords = spot.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word && !['of', 'the', 'in', 'at', 'and', 'a', 'an'].includes(word))
  if (!image ||
      !titleWords.every((word) => normalize(title).includes(word)) ||
      (spot === 'Chhatrapati Shivaji Terminus' && /\b(?:area|nearby|locality)\b/i.test(title)) ||
      !isWikimediaUrl(image.thumburl, ['thumb.wikimedia.org', 'upload.wikimedia.org']) ||
      !isWikimediaUrl(image.descriptionurl, ['commons.wikimedia.org'])) return null

  const metadata = image.extmetadata || {}
  return {
    title,
    imageUrl: image.thumburl,
    sourceUrl: image.descriptionurl,
    artist: metadataText(metadata.Artist?.value) || 'Artist not listed',
    license: metadataText(metadata.LicenseShortName?.value || metadata.UsageTerms?.value) || 'See source for license',
  }
}

function preloadImage(url) {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(true)
    image.onerror = () => resolve(false)
    image.src = url
  })
}

export default function RelatedCitySlideshow({ destination }) {
  const [slides, setSlides] = useState([])
  const [indices, setIndices] = useState({ active: 0, previous: null })
  const [status, setStatus] = useState('loading')

  const searchTerm = useMemo(
    () => [destination.city, destination.state, destination.country].filter(Boolean).join(' '),
    [destination.city, destination.state, destination.country],
  )
  const famousSpots = FAMOUS_SPOTS[normalize(destination.city)] || NO_CURATED_SPOTS

  useEffect(() => {
    const controller = new AbortController()

    const loadSlides = async () => {
      setSlides([])
      setIndices({ active: 0, previous: null })
      setStatus('loading')

      if (!famousSpots.length) {
        setStatus('empty')
        return
      }

      const params = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrnamespace: '6',
        gsrlimit: '6',
        prop: 'imageinfo',
        iiprop: 'url|extmetadata',
        iiurlwidth: '1400',
        format: 'json',
        origin: '*',
      })
      const results = await Promise.allSettled(famousSpots.map(async (spot) => {
        const searchParams = new URLSearchParams(params)
        searchParams.set('gsrsearch', `"${spot}" ${destination.city} ${destination.state} ${destination.country}`)
        const response = await fetch(`https://commons.wikimedia.org/w/api.php?${searchParams}`, {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`Wikimedia Commons returned HTTP ${response.status}.`)
        const result = await response.json()
        return { spot, pages: Object.values(result.query?.pages || {}) }
      }))
      const successfulResults = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
      if (!successfulResults.length && results[0]?.status === 'rejected') throw results[0].reason
      const images = []
      const usedImageUrls = new Set()
      successfulResults.forEach(({ spot, pages }) => {
        const slide = pages.map((page) => toSlide(page, spot)).find((candidate) => candidate && !usedImageUrls.has(candidate.imageUrl))
        if (!slide) return
        usedImageUrls.add(slide.imageUrl)
        images.push(slide)
      })
      if (!images.length) {
        setStatus('empty')
        return
      }

      let firstAvailableIndex = -1
      for (let index = 0; index < images.length; index += 1) {
        if (await preloadImage(images[index].imageUrl)) {
          firstAvailableIndex = index
          break
        }
        if (controller.signal.aborted) return
      }
      if (firstAvailableIndex < 0 || controller.signal.aborted) {
        setStatus('empty')
        return
      }

      setSlides(images.slice(firstAvailableIndex))
      setStatus('ready')
    }

    loadSlides().catch((loadError) => {
      if (loadError.name === 'AbortError') return
      setStatus('empty')
    })

    return () => controller.abort()
  }, [destination.city, destination.country, destination.state, famousSpots, searchTerm])

  useEffect(() => {
    if (status !== 'ready' || slides.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setInterval(() => {
      setIndices((current) => ({
        previous: current.active,
        active: (current.active + 1) % slides.length,
      }))
    }, 6500)
    return () => window.clearInterval(timer)
  }, [slides.length, status])

  useEffect(() => {
    if (status !== 'ready' || slides.length < 2) return
    const next = slides[(indices.active + 1) % slides.length]
    const image = new Image()
    image.src = next.imageUrl
  }, [indices.active, slides, status])

  useEffect(() => {
    if (indices.previous === null) return undefined
    const previous = indices.previous
    const timeout = window.setTimeout(() => {
      setIndices((current) => current.previous === previous ? { ...current, previous: null } : current)
    }, 1400)
    return () => window.clearTimeout(timeout)
  }, [indices.previous])

  const activeSlide = slides[indices.active]
  const previousSlide = indices.previous === null ? null : slides[indices.previous]
  const handleImageError = () => {
    const remaining = slides.filter((slide) => slide.imageUrl !== activeSlide?.imageUrl)
    setSlides(remaining)
    setIndices({ active: 0, previous: null })
    if (!remaining.length) setStatus('empty')
  }
  return (
    <div className="city-hero-carousel" aria-label={`Curated famous landmark photos of ${destination.city}`}>
      {status === 'ready' && previousSlide && previousSlide.imageUrl !== activeSlide?.imageUrl && (
        <div className="city-hero-background is-outgoing" key={previousSlide.imageUrl}>
          <img src={previousSlide.imageUrl} alt="" />
        </div>
      )}
      {status === 'ready' && activeSlide && (
        <div className="city-hero-background is-active" key={activeSlide.imageUrl}>
          <img
            src={activeSlide.imageUrl}
            alt=""
            onError={handleImageError}
          />
        </div>
      )}
      <div className="city-hero-image-shade" />
      {status === 'loading' && <div className="city-hero-status" role="status">Finding community photos of {destination.city}…</div>}
      {status === 'ready' && activeSlide && (
        <>
          <div className="city-hero-attribution" key={activeSlide.imageUrl}>
            <strong className="city-hero-image-title">{activeSlide.title}</strong>
            <span>{activeSlide.artist} · {activeSlide.license}</span>
            <a href={activeSlide.sourceUrl} target="_blank" rel="noreferrer">Photo source <ExternalLink size={11} /></a>
          </div>
          {slides.length > 1 && <span className="city-hero-counter">{String(indices.active + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')} · AUTO SLIDESHOW</span>}
        </>
      )}
    </div>
  )
}

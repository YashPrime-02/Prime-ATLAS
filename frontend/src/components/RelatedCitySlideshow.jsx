import { useEffect, useState } from 'react'

export default function RelatedCitySlideshow({ destination }) {
  const photos = (destination.photos || []).filter((photo) => photo.url && photo.media_type !== 'video')
  const [active, setActive] = useState(0)

  useEffect(() => {
    setActive(0)
  }, [destination.slug])

  useEffect(() => {
    if (photos.length < 2) return undefined
    const timer = window.setInterval(() => setActive((current) => (current + 1) % photos.length), 6000)
    return () => window.clearInterval(timer)
  }, [photos.length])

  const photo = photos[active]

  return (
    <div className="city-hero-carousel" aria-label={`Photos of ${destination.city}`}>
      {photo ? (
        <div className="city-hero-background is-active" key={photo.url}>
          <img
            src={photo.url?.startsWith('http') ? photo.url : photo.url}
            alt={destination.city}
          />
        </div>
      ) : null}
      <div className="city-hero-image-shade" />
      {photos.length > 1 && <span className="city-hero-counter">{String(active + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')} · AUTO SLIDESHOW</span>}
    </div>
  )
}

import travelEntries from '../data/travel.json'
import indiaStates from '../data/india-states.json'

export const assetUrl = (path) => path?.startsWith('http') ? path : path || ''

const getDestination = (slug) => {
  const entries = travelEntries.filter((entry) => entry.slug === slug)
  if (!entries.length) throw new Error('Destination not found.')

  entries.sort((a, b) => (b.visited_on || '').localeCompare(a.visited_on || ''))
  const first = entries[0]
  const photos = entries.flatMap((entry) => (entry.photos || []).map((photo) => ({
    ...photo,
    visited_on: entry.visited_on,
    description: entry.description,
    altitude_m: entry.altitude_m,
    transport_modes: entry.transport_modes || [],
  }))).sort((a, b) => (b.visited_on || '').localeCompare(a.visited_on || ''))

  return {
    slug,
    country: first.country,
    state: first.state,
    city: first.city,
    latitude: first.latitude,
    longitude: first.longitude,
    visit_count: entries.length,
    photo_count: photos.length,
    photos,
  }
}

export const api = {
  getTravel: async () => travelEntries,
  getDestination: async (slug) => getDestination(slug),
  getIndiaMap: async () => indiaStates,
}

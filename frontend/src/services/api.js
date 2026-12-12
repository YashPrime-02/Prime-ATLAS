const API_BASE = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '')
const ASSET_BASE = import.meta.env.VITE_ASSET_BASE_URL?.replace(/\/+$/, '')

async function request(path, options = {}) {
  if (!API_BASE) throw new Error('VITE_API_BASE_URL is not configured. Copy frontend/.env.example to frontend/.env.')
  const response = await fetch(`${API_BASE}${path}`, options)
  const contentType = response.headers.get('content-type') || ''
  const body = contentType.includes('application/json') ? await response.json() : await response.text()
  if (!response.ok) {
    const detail = typeof body === 'object' ? body?.detail : body
    const error = new Error(detail || `Request failed (${response.status})`)
    error.status = response.status
    throw error
  }
  return body
}

export const assetUrl = (path) => path?.startsWith('http') ? path : ASSET_BASE ? `${ASSET_BASE}${path || ''}` : path || ''

export const api = {
  health: () => request('/health'),
  getTravel: () => request('/travel'),
  getDestination: (slug) => request(`/travel/${encodeURIComponent(slug)}`),
  getIndiaMap: () => request('/map/india-states'),
  getCountries: () => request('/locations/countries'),
  getStates: (country) => request(`/locations/states?country=${encodeURIComponent(country)}`),
  getCities: (country, state) => request(`/locations/cities?country=${encodeURIComponent(country)}&state=${encodeURIComponent(state)}`),
  login: (credentials) => request('/admin/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
  }),
  validateAdminSession: (token) => request('/admin/session', {
    headers: { Authorization: `Bearer ${token}` },
  }),
  getAdminVisits: (token, slug) => request(`/admin/travel/${encodeURIComponent(slug)}/visits`, {
    headers: { Authorization: `Bearer ${token}` },
  }),
  deleteTravelVisit: (token, slug, entryId) => request(
    `/admin/travel/${encodeURIComponent(slug)}/visits/${encodeURIComponent(entryId)}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
  ),
  deleteTravelDestination: (token, slug) => request(
    `/admin/travel/${encodeURIComponent(slug)}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
  ),
  createTravel: (token, payload, images) => {
    const form = new FormData()
    form.append('payload', JSON.stringify(payload))
    images.forEach((file) => form.append('images', file))
    return request('/admin/travel', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
  },
}

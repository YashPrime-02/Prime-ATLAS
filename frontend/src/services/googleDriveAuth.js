export const GOOGLE_OAUTH_CLIENT_ID = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID || ''

export function googleDriveSetupHint() {
  return `If Google reports “no registered origin” or “invalid_client”, add ${window.location.origin} to the OAuth client’s Authorized JavaScript origins in Google Cloud Console, save, then reload this page.`
}

export function googleDriveAuthorizationError(error) {
  const message = error?.message || 'Google Drive authorization could not be completed.'
  return /invalid_client|no registered origin/i.test(message)
    ? `${message} ${googleDriveSetupHint()}`
    : message
}

export function loadGoogleIdentityServices() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-google-identity]')
    if (!script) {
      script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.dataset.googleIdentity = 'true'
      document.head.appendChild(script)
    }
    script.addEventListener('load', resolve, { once: true })
    script.addEventListener('error', () => reject(new Error('Google sign-in could not be loaded.')), { once: true })
  })
}

export function requestGoogleDriveAccessToken(clientId, hasPriorConsent) {
  if (!window.google?.accounts?.oauth2) {
    return Promise.reject(new Error('Google sign-in is not ready yet.'))
  }
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/drive',
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Google Drive authorization was not completed.'))
          return
        }
        if (response.scope && !response.scope.split(' ').includes('https://www.googleapis.com/auth/drive')) {
          reject(new Error('Google Drive access was not granted. Please reconnect and approve the requested permission.'))
          return
        }
        resolve({
          accessToken: response.access_token,
          expiresAt: Date.now() + Number(response.expires_in || 3600) * 1000,
        })
      },
      error_callback: (response) => reject(new Error(response.message || 'Google sign-in could not be completed.')),
    })
    try {
      client.requestAccessToken({ prompt: hasPriorConsent ? '' : 'consent' })
    } catch (error) {
      reject(new Error(error.message || 'Google Drive authorization could not be started.'))
    }
  })
}

import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  type Auth,
} from 'firebase/auth'
import { app } from './config'

/**
 * Explicit, durable persistence. IndexedDB first, then localStorage as a fallback for
 * browsers where IndexedDB is unavailable/flaky (older iOS Safari, some WebViews, private
 * mode), and only then sessionStorage. This keeps email/password sessions alive across
 * visits on every platform, including iOS home-screen apps.
 */
function createAuth(): Auth {
  if (!app) return null!
  if (typeof window === 'undefined') return getAuth(app)
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    })
  } catch {
    // Already initialized (e.g. Fast Refresh) — reuse the existing instance
    return getAuth(app)
  }
}

// app is null during SSR/build when env vars are absent — skip init, runtime always has them
export const auth = createAuth()
export const googleProvider = app ? new GoogleAuthProvider() : null!

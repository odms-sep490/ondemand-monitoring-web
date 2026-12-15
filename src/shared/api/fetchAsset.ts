import { env } from '../../config/env'
import { authenticatedFetch } from '../../features/auth/api/authApi'

/** Backend documents need session handling; signed storage URLs must never receive our JWT. */
export function fetchAsset(url: string, init: RequestInit = {}) {
  const backend = new URL(env.apiBaseUrl, window.location.origin)
  const target = new URL(url, backend)
  if (target.origin === backend.origin && target.pathname.startsWith('/api/')) {
    return authenticatedFetch(target.href, init)
  }
  const headers = new Headers(init.headers)
  headers.delete('Authorization')
  return fetch(target.href, { ...init, headers, credentials: 'omit' })
}

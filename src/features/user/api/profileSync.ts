import { useEffect } from 'react'
import { authSession } from '../../auth/api/authApi'
import { userProfileApi } from './userProfileApi'

const key = 'odms.profile.changed'
export function announceProfileChange() {
  try {
    localStorage.setItem(key, crypto.randomUUID())
  } catch {
    /* Tab-local updates still work. */
  }
}

export function useProfileSync(refresh?: () => void) {
  useEffect(() => {
    let controller: AbortController | undefined
    let lastRefresh = Date.now()
    function update() {
      lastRefresh = Date.now()
      if (refresh) {
        refresh()
        return
      }
      if (!authSession.getUser()) return
      controller?.abort()
      const active = new AbortController()
      controller = active
      const stamp = authSession.capture()
      void userProfileApi
        .getCurrent(active.signal)
        .then((data) => {
          if (!active.signal.aborted && authSession.isCurrent(stamp))
            authSession.updateProfile(data)
        })
        .catch(() => {
          /* The header keeps the initials when the profile is unavailable. */
        })
    }
    function onStorage(e: StorageEvent) {
      if (e.key === key) update()
    }
    if (!refresh) update()
    // Refresh the signed avatar URL on return, never poll a mounted screen.
    function onVisible() {
      if (document.visibilityState === 'visible' && Date.now() - lastRefresh >= 12 * 60 * 1000 &&
          authSession.getUser()?.avatarUrl) update()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('storage', onStorage)
    return () => {
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('storage', onStorage)
    }
  }, [refresh])
}

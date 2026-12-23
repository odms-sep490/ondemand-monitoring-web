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
    function update() {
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
    const timer = window.setInterval(
      () => {
        if (authSession.getUser()?.avatarUrl) update()
      },
      12 * 60 * 1000,
    )
    window.addEventListener('storage', onStorage)
    return () => {
      controller?.abort()
      window.clearInterval(timer)
      window.removeEventListener('storage', onStorage)
    }
  }, [refresh])
}

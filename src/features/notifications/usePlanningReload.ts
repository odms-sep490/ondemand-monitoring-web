import { useEffect, useRef } from 'react'
import { subscribeNotificationRefresh } from './notificationRealtime'
import { useRealtimeReload } from './useRealtimeReload'

export function usePlanningReload(
  key: string,
  query: { loading: boolean; reload: () => void },
  range?: { start: Date; end: Date },
) {
  const deferred = useRef(false)
  const refresh = useRealtimeReload(key, query.loading, query.reload)
  useEffect(() => {
    if (import.meta.env.VITE_REALTIME_PLANNING !== 'true') return
    // The calendar caches all days. Only revalidate on navigation if a socket
    // event was skipped outside the visible window.
    function reload() {
      deferred.current = false
      refresh()
    }
    if (range && deferred.current) reload()
    return subscribeNotificationRefresh(reload, {
      planning: true,
      range,
      onOutsideRange: () => { deferred.current = true },
    })
  }, [refresh, range])
}

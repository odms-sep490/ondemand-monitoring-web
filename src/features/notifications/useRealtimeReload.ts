import { useCallback, useLayoutEffect, useRef } from 'react'

/** Keep one trailing reload when changes arrive during an outstanding read.
 * Changing the resource cancels the pending work. The subscription stays stable. */
export function useRealtimeReload(
  key: string,
  loading: boolean,
  reload: () => void,
) {
  const state = useRef({ key, loading, reload, pending: false })
  useLayoutEffect(() => {
    const pending = state.current.key === key && state.current.pending
    state.current = { key, loading, reload, pending: loading && pending }
    if (!loading && pending) reload()
  }, [key, loading, reload])
  return useCallback(() => {
    if (state.current.loading) state.current.pending = true
    else state.current.reload()
  }, [])
}

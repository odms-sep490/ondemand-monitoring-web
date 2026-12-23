import { useRef } from 'react'
import { authSession } from '../auth/api/authApi'

type Entry = {
  controller: AbortController
  readers: number
  promise: Promise<unknown>
}
let batch = new Map<string, Entry>()

export function beginSocketBatch() {
  batch = new Map()
}

// Only join simultaneous reads requested by the same socket delivery.
// Initial loads, manual refreshes and writes never populate this map.
export function useSocketRead() {
  const next = useRef<typeof batch | null>(null)
  function reload(trigger: () => void) {
    if (import.meta.env.VITE_REALTIME_PLANNING === 'true') next.current = batch
    trigger()
  }
  function read<T>(resource: string, signal: AbortSignal, fetch: (s: AbortSignal) => Promise<T>) {
    const group = next.current
    next.current = null
    if (!group || group !== batch || signal.aborted) return fetch(signal)
    const key = JSON.stringify([authSession.getEpoch(), authSession.getUser()?.id, resource])
    let entry = group.get(key)
    if (!entry) {
      const controller = new AbortController()
      const promise = fetch(controller.signal).finally(() => {
        if (group.get(key)?.controller === controller) group.delete(key)
      })
      entry = { controller, promise, readers: 0 }
      group.set(key, entry)
    }
    const shared = entry
    shared.readers++
    function release() {
      if (--shared.readers === 0) {
        if (group?.get(key) === shared) group.delete(key)
        shared.controller.abort()
      }
    }
    signal.addEventListener('abort', release, { once: true })
    return shared.promise.finally(() => signal.removeEventListener('abort', release)) as Promise<T>
  }
  return { read, reload }
}

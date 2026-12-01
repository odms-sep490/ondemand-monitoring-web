import { flightControlApi, type FlightControlStatus } from './flightControlApi'
import type { ControlStatus } from '../pages/Flight/inFlightTypes'
import type { RuntimePreflightStatus } from '../pages/Preflight/preflightTypes'

export type ControllerEvent = {
  status: ControlStatus & FlightControlStatus & { runtimeSessionId?: string; missionCode?: string }
  preflight?: RuntimePreflightStatus | null
}
type Listener = { next: (event: ControllerEvent) => void; error?: () => void }
const listeners = new Set<Listener>()
let source: EventSource | undefined

/** One persistent telemetry stream shared by cockpit and preflight consumers. */
export function subscribeControllerEvents(next: Listener['next'], error?: Listener['error']) {
  const listener = { next, error }
  listeners.add(listener)
  if (typeof EventSource === 'undefined') {
    queueMicrotask(() => { if (listeners.has(listener)) error?.() })
    return () => { listeners.delete(listener) }
  }
  if (!source) {
    source = new EventSource(`${flightControlApi.baseUrl}/api/events`)
    source.onmessage = message => {
      let event: ControllerEvent
      try { event = JSON.parse(message.data) as ControllerEvent } catch { return }
      if (!event?.status || typeof event.status.online !== 'boolean') return
      listeners.forEach(item => { try { item.next(event) } catch { /* isolate consumers */ } })
    }
    source.onerror = () => {
      // Fail closed while EventSource reconnects; never continue on stale telemetry.
      listeners.forEach(item => { try { item.error?.() } catch { /* isolate consumers */ } })
    }
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) { source?.close(); source = undefined }
  }
}

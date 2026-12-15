import { flightControlApi } from '../../api/flightControlApi'

export type PreflightSuggestion = {
  measuredValue: string
  result?: 'ok' | 'fail'
}
export type PreflightSuggestions = Record<string, PreflightSuggestion>
type Snapshot = Awaited<ReturnType<typeof flightControlApi.preflightSnapshot>>

/** Suggestions only: never submit results or infer physical/command-link health. */
export function suggestionsFromTelemetry(
  snapshot: Snapshot,
  missionId: string,
  deviceId: string,
  now = Date.now(),
): PreflightSuggestions {
  const recordedAt = Date.parse(snapshot.updatedAt ?? '')
  const freshSample = [
    snapshot.freshness?.healthAgeS,
    snapshot.freshness?.px4BatteryAgeS,
    snapshot.freshness?.localPositionAgeS,
  ].some(
    (age) =>
      typeof age === 'number' && Number.isFinite(age) && age >= 0 && age <= 5,
  )
  if (
    !snapshot.online ||
    snapshot.missionId !== missionId ||
    snapshot.deviceId !== deviceId ||
    !Number.isFinite(recordedAt) ||
    now - recordedAt > 5000 ||
    recordedAt - now > 2000 ||
    snapshot.connection?.px4Connected !== true ||
    !freshSample
  )
    return {}
  const suggestions: PreflightSuggestions = {}
  const add = (key: string, value: string, result?: 'ok' | 'fail') => {
    suggestions[key] = { measuredValue: value, ...(result ? { result } : {}) }
  }
  const battery = snapshot.rawPx4BatteryPercent
  const age = snapshot.freshness?.px4BatteryAgeS
  // batteryPercent is the cockpit's simulated display value; only accept measured PX4 battery.
  if (
    typeof battery === 'number' &&
    Number.isFinite(battery) &&
    battery >= 0 &&
    battery <= 100 &&
    typeof age === 'number' &&
    Number.isFinite(age) &&
    age >= 0 &&
    age <= 5
  )
    add('battery_health', String(battery))
  add('aircraft_connection', 'PX4 connected', 'ok')
  if (typeof snapshot.connection.grpcConnected === 'boolean')
    add(
      'flight_controller',
      snapshot.connection.grpcConnected
        ? 'MAVSDK connected'
        : 'MAVSDK disconnected',
      snapshot.connection.grpcConnected ? 'ok' : 'fail',
    )
  add('monitoring_connection', new Date(recordedAt).toISOString(), 'ok')
  const cameraAge = snapshot.freshness?.cameraFrameAgeS
  if (
    typeof cameraAge === 'number' &&
    Number.isFinite(cameraAge) &&
    cameraAge >= 0 &&
    cameraAge <= 5
  )
    add('camera_health', `Camera frame: ${cameraAge.toFixed(1)} s`, 'ok')
  return suggestions
}

export async function collectPreflightSuggestions(
  missionId: string,
  deviceId: string,
  signal?: AbortSignal,
): Promise<PreflightSuggestions> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  if (signal?.aborted) controller.abort()
  const timeout = window.setTimeout(() => controller.abort(), 6000)
  try {
    // Binding is authorized by the backend and lets the existing telemetry sender
    // associate frames with this mission/device. Never start the old automatic checklist.
    await flightControlApi.bindSession(missionId, deviceId, controller.signal)
    const snapshot = await flightControlApi.preflightSnapshot(controller.signal)
    if (controller.signal.aborted) return {}
    return suggestionsFromTelemetry(snapshot, missionId, deviceId)
  } catch {
    return {}
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flightControlApi } from '../../api/flightControlApi'
import {
  collectPreflightSuggestions,
  suggestionsFromTelemetry,
} from './preflightTelemetry'
const now = Date.parse('2026-12-06T10:00:00Z')
const snapshot = () => ({
  online: true,
  missionId: 'mission',
  deviceId: 'device',
  updatedAt: new Date(now).toISOString(),
  connection: { px4Connected: true, grpcConnected: true, lastPx4SeenAgeS: 1 },
  rawPx4BatteryPercent: 96,
  freshness: { px4BatteryAgeS: 1, cameraFrameAgeS: 0.2 },
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})
beforeEach(() => {
  vi.spyOn(flightControlApi, 'bindSession').mockResolvedValue({
    ok: true,
    missionId: 'mission',
    deviceId: 'device',
  })
})
it('uses measured telemetry without inventing results for physical inspections or command readiness', () => {
  const data = suggestionsFromTelemetry(snapshot(), 'mission', 'device', now)
  expect(data.battery_health.measuredValue).toBe('96')
  expect(data.camera_health).toBeDefined()
  expect(data.aircraft_connection).toBeDefined()
  for (const key of [
    'propeller_inspection',
    'airframe_inspection',
    'command_link',
    'aircraft_readiness',
    'manual_override',
    'obstacle_sensor_health',
  ])
    expect(data[key]).toBeUndefined()
})
it.each([
  { online: false },
  { missionId: 'other' },
  { deviceId: 'other' },
  { updatedAt: new Date(now - 6000).toISOString() },
  { updatedAt: new Date(now + 3000).toISOString() },
  { connection: { px4Connected: false } },
  { freshness: { px4BatteryAgeS: 10, healthAgeS: 10, localPositionAgeS: 10 } },
])(
  'leaves every field blank for offline, wrong identity or stale snapshots: %j',
  (patch) => {
    expect(
      suggestionsFromTelemetry(
        { ...snapshot(), ...patch },
        'mission',
        'device',
        now,
      ),
    ).toEqual({})
  },
)
it.each([null, -1, 101, NaN])(
  'never substitutes a simulated battery when PX4 battery is invalid: %s',
  (value) => {
    const data = suggestionsFromTelemetry(
      { ...snapshot(), rawPx4BatteryPercent: value, batteryPercent: 100 },
      'mission',
      'device',
      now,
    )
    expect(data.battery_health).toBeUndefined()
    expect(data.aircraft_connection).toBeDefined()
  },
)
it('accepts a real zero battery and leaves stale/missing fields blank independently', () => {
  expect(
    suggestionsFromTelemetry(
      { ...snapshot(), rawPx4BatteryPercent: 0 },
      'mission',
      'device',
      now,
    ).battery_health.measuredValue,
  ).toBe('0')
  const data = suggestionsFromTelemetry(
    { ...snapshot(), freshness: { px4BatteryAgeS: 9 } },
    'mission',
    'device',
    now,
  )
  expect(data.battery_health).toBeUndefined()
  expect(data.camera_health).toBeUndefined()
})
it('binds the selected mission/device and reads an uncached snapshot without submitting any checklist', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(now)
  vi.spyOn(flightControlApi, 'preflightSnapshot').mockResolvedValue(snapshot())
  expect(await collectPreflightSuggestions('mission', 'device')).toHaveProperty(
    'battery_health',
  )
  expect(flightControlApi.bindSession).toHaveBeenCalledWith(
    'mission',
    'device',
    expect.any(AbortSignal),
  )
  expect(flightControlApi.preflightSnapshot).toHaveBeenCalledOnce()
})
it('falls back to entirely manual entry when telemetry fails', async () => {
  vi.spyOn(flightControlApi, 'preflightSnapshot').mockRejectedValue(
    new Error('offline'),
  )
  expect(await collectPreflightSuggestions('mission', 'device')).toEqual({})
})
it('bounds a stalled connection and returns an empty manual checklist', async () => {
  vi.useFakeTimers()
  vi.mocked(flightControlApi.bindSession).mockImplementation(
    (_mission, _device, signal) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      }),
  )
  const pending = collectPreflightSuggestions('mission', 'device')
  await vi.advanceTimersByTimeAsync(6001)
  expect(await pending).toEqual({})
})

it('accepts live samples after a long-running PX4 connection without treating connection age as sample age', () => {
  const data = suggestionsFromTelemetry(
    {
      ...snapshot(),
      connection: {
        px4Connected: true,
        grpcConnected: true,
        lastPx4SeenAgeS: 319,
      },
      freshness: {
        healthAgeS: 0.01,
        px4BatteryAgeS: 0.8,
        cameraFrameAgeS: 0.18,
      },
    },
    'mission',
    'device',
    now,
  )
  expect(data.battery_health.measuredValue).toBe('96')
  expect(data.aircraft_connection.result).toBe('ok')
  expect(data.camera_health.result).toBe('ok')
})

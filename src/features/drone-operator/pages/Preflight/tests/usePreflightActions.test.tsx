import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { usePreflightActions } from '../usePreflightActions'
import {
  startPersistedPreflight,
  fetchPersistedPreflight,
  updatePersistedPreflightItem,
} from '../preflightApi'
import {
  collectPreflightSuggestions,
  type PreflightSuggestions,
} from '../preflightTelemetry'
import type { PersistedPreflightCheck } from '../preflightTypes'
vi.mock('../preflightApi', async (original) => ({
  ...(await original<typeof import('../preflightApi')>()),
  startPersistedPreflight: vi.fn(),
  fetchPersistedPreflight: vi.fn(),
  updatePersistedPreflightItem: vi.fn(),
}))
vi.mock('../preflightTelemetry', () => ({
  collectPreflightSuggestions: vi.fn(),
}))
const args = () => ({
  setTriggering: vi.fn(),
  setError: vi.fn(),
  setCheckId: vi.fn(),
  setPersistedPreflightId: vi.fn(),
  setPersistedPreflightStatus: vi.fn(),
  syncedPersistedItemsRef: { current: {} },
  syncingPersistedItemsRef: { current: false },
  backendPreflightRegisteredRef: { current: false },
  deviceId: 'device',
  missionId: 'mission',
  storageKey: 'test',
  setRuntimeStatus: vi.fn(),
  ALL_ITEMS: [],
  setTelemetrySuggestions: vi.fn(),
})
function check(): PersistedPreflightCheck {
  return {
    id: 'check',
    status: 'CHECKING',
    progressPercent: 0,
    items: ['battery_health', 'camera_health', 'propeller_inspection'].map(
      (checkType) => ({
        checkType,
        checkName: checkType,
        status: 'PENDING',
        checkLevel: 'CRITICAL',
      }),
    ),
  }
}
function savedBattery(): PersistedPreflightCheck {
  const data = check()
  data.progressPercent = 33
  data.items[0] = { ...data.items[0], status: 'PASSED', measuredValue: '95%' }
  return data
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(startPersistedPreflight).mockResolvedValue(check())
  vi.mocked(fetchPersistedPreflight).mockResolvedValue(check())
  vi.mocked(collectPreflightSuggestions).mockResolvedValue({
    battery_health: { measuredValue: '95' },
  })
  vi.mocked(updatePersistedPreflightItem).mockResolvedValue(savedBattery())
})
it('records telemetry through the same item PATCH as manual entry and uses the backend progress', async () => {
  const options = args()
  const { result } = renderHook(() => usePreflightActions(options))
  await act(async () => {
    await result.current.handleTriggerCheck()
  })
  expect(startPersistedPreflight).toHaveBeenCalledWith('mission', 'device')
  expect(updatePersistedPreflightItem).toHaveBeenCalledWith(
    'check',
    'battery_health',
    { status: 'PASSED', message: expect.any(String), measuredValue: '95', onlyIfPending: true },
    expect.any(AbortSignal),
  )
  expect(options.setRuntimeStatus).toHaveBeenLastCalledWith(
    expect.objectContaining({
      progress: 33,
      checks: expect.arrayContaining([
        expect.objectContaining({ key: 'battery_health', status: 'PASS' }),
        expect.objectContaining({
          key: 'propeller_inspection',
          status: 'PENDING',
        }),
      ]),
    }),
  )
  expect(options.setError).toHaveBeenLastCalledWith(null)
  expect(options.setTriggering).toHaveBeenLastCalledWith(false)
})
it('does not call item PATCH or fetch when telemetry is unavailable', async () => {
  vi.mocked(collectPreflightSuggestions).mockResolvedValue({})
  const options = args()
  const { result } = renderHook(() => usePreflightActions(options))
  await act(async () => {
    await result.current.handleTriggerCheck()
  })
  expect(updatePersistedPreflightItem).not.toHaveBeenCalled()
  expect(fetchPersistedPreflight).not.toHaveBeenCalled()
  expect(options.setPersistedPreflightId).toHaveBeenLastCalledWith('check')
  expect(options.setError).toHaveBeenLastCalledWith(null)
})
it('preserves saved staff decisions even when telemetry suggests a different result', async () => {
  const current = check()
  current.items[1].status = 'FAILED'
  current.progressPercent = 33
  vi.mocked(fetchPersistedPreflight).mockResolvedValue(current)
  vi.mocked(collectPreflightSuggestions).mockResolvedValue({
    camera_health: { measuredValue: 'new frame', result: 'ok' },
  })
  const options = args()
  const { result } = renderHook(() => usePreflightActions(options))
  await act(async () => {
    await result.current.handleTriggerCheck()
  })
  expect(updatePersistedPreflightItem).not.toHaveBeenCalled()
  expect(options.setRuntimeStatus).toHaveBeenLastCalledWith(
    expect.objectContaining({
      checks: expect.arrayContaining([
        expect.objectContaining({ key: 'camera_health', status: 'FAIL' }),
      ]),
    }),
  )
})
it('saves items sequentially and retains successfully saved results if a later request fails', async () => {
  vi.mocked(collectPreflightSuggestions).mockResolvedValue({
    battery_health: { measuredValue: '95' },
    camera_health: { measuredValue: 'frame', result: 'ok' },
  })
  let resolve!: (value: PersistedPreflightCheck) => void
  vi.mocked(updatePersistedPreflightItem)
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    .mockRejectedValueOnce(new Error('save failed'))
  const options = args()
  const { result } = renderHook(() => usePreflightActions(options))
  let pending!: Promise<void>
  act(() => {
    pending = result.current.handleTriggerCheck()
  })
  await waitFor(() =>
    expect(updatePersistedPreflightItem).toHaveBeenCalledTimes(1),
  )
  await act(async () => {
    resolve(savedBattery())
    await pending
  })
  expect(updatePersistedPreflightItem).toHaveBeenCalledTimes(2)
  expect(options.setRuntimeStatus).toHaveBeenLastCalledWith(
    expect.objectContaining({ progress: 33 }),
  )
  expect(options.setRuntimeStatus).not.toHaveBeenCalledWith(null)
  expect(options.setTelemetrySuggestions).toHaveBeenLastCalledWith({
    battery_health: { measuredValue: '95' },
  })
  expect(options.setError).toHaveBeenLastCalledWith('save failed')
})
it('uses the existing backend battery threshold result rather than forcing a pass', async () => {
  const data = savedBattery()
  data.status = 'FAILED'
  data.items[0].status = 'FAILED'
  vi.mocked(updatePersistedPreflightItem).mockResolvedValue(data)
  const options = args()
  const { result } = renderHook(() => usePreflightActions(options))
  await act(async () => {
    await result.current.handleTriggerCheck()
  })
  expect(options.setPersistedPreflightStatus).toHaveBeenLastCalledWith('FAILED')
  expect(options.setRuntimeStatus).toHaveBeenLastCalledWith(
    expect.objectContaining({
      checks: expect.arrayContaining([
        expect.objectContaining({ key: 'battery_health', status: 'FAIL' }),
      ]),
    }),
  )
})
it('ignores duplicate starts and late telemetry after the selected device unmounts', async () => {
  let resolve!: (value: PreflightSuggestions) => void
  vi.mocked(collectPreflightSuggestions).mockReturnValue(
    new Promise((done) => {
      resolve = done
    }),
  )
  const options = args()
  const { result, unmount } = renderHook(() => usePreflightActions(options))
  let pending!: Promise<void>
  act(() => {
    pending = result.current.handleTriggerCheck()
    void result.current.handleTriggerCheck()
  })
  await waitFor(() =>
    expect(collectPreflightSuggestions).toHaveBeenCalledOnce(),
  )
  unmount()
  expect(vi.mocked(collectPreflightSuggestions).mock.calls[0][2]?.aborted).toBe(
    true,
  )
  resolve({ battery_health: { measuredValue: '99' } })
  await pending
  expect(startPersistedPreflight).toHaveBeenCalledOnce()
  expect(updatePersistedPreflightItem).not.toHaveBeenCalled()
})

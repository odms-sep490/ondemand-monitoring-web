import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { circleCoverageArea } from '../../../lib/createOrder/coverageGeometry'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { useMonitoringArea } from './useMonitoringArea'

vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
const request = vi.mocked(apiRequest)
const shape = circleCoverageArea([106.69, 10.64], 100)
const form = { ...createDefaultForm(), coverageArea: shape }
const assessment = {
  status: 'VALID', warnings: [], errors: [], outside: [],
  representativePoint: { latitude: 10.64, longitude: 106.69 },
}

beforeEach(() => { request.mockReset() })

it('checks only on confirmation and falls back to the system coordinates when reverse lookup fails', async () => {
  const update = vi.fn()
  request.mockResolvedValueOnce(assessment).mockRejectedValueOnce(new Error('offline'))
  const { result } = renderHook(() => useMonitoringArea(form, update))
  expect(request).not.toHaveBeenCalled()
  await act(() => result.current.confirm())
  expect(request).toHaveBeenCalledWith('/api/orders/area-validation', expect.objectContaining({
    method: 'POST', body: { coverageArea: shape },
  }))
  expect(update).toHaveBeenCalledWith('address', '10.6400000, 106.6900000')
  expect(update).toHaveBeenCalledWith('locationStatus', 'confirmed')
})

it('does not accept a blocked polygon or request an address for it', async () => {
  const update = vi.fn()
  request.mockResolvedValueOnce({ status: 'BLOCKED', errors: ['Invalid'], outside: [shape] })
  const { result } = renderHook(() => useMonitoringArea(form, update))
  await act(() => result.current.confirm())
  expect(result.current.confirmed).toBe(false)
  expect(result.current.result?.outside).toEqual([shape])
  expect(request).toHaveBeenCalledTimes(1)
  expect(update).not.toHaveBeenCalled()
})

it('ignores late responses after a boundary edit', async () => {
  let finish!: (value: typeof assessment) => void
  request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const update = vi.fn()
  const { result, rerender } = renderHook(current => useMonitoringArea(current, update), { initialProps: form })
  let pending!: ReturnType<typeof result.current.confirm>
  act(() => { pending = result.current.confirm() })
  rerender({ ...form, coverageArea: circleCoverageArea([106.69, 10.64], 200) })
  await act(async () => { finish(assessment); await pending })
  expect(result.current.result).toBeUndefined()
  expect(result.current.busy).toBe(false)
  expect(update).not.toHaveBeenCalled()
})

import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { financeApi } from './api'
import { resetTestPaymentsCache, useTestPaymentsEnabled } from './useTestPayments'

beforeEach(resetTestPaymentsCache)
afterEach(() => vi.restoreAllMocks())

describe('useTestPaymentsEnabled', () => {
  it('asks the server once and shares the answer', async () => {
    const get = vi.spyOn(financeApi, 'getPaymentCapabilities').mockResolvedValue({ testPaymentsEnabled: true })
    const first = renderHook(() => useTestPaymentsEnabled())
    const second = renderHook(() => useTestPaymentsEnabled())
    await waitFor(() => expect(first.result.current).toBe(true))
    await waitFor(() => expect(second.result.current).toBe(true))
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('stays off when the request fails and asks again later', async () => {
    const get = vi.spyOn(financeApi, 'getPaymentCapabilities').mockRejectedValue(new Error('down'))
    const hook = renderHook(() => useTestPaymentsEnabled())
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    expect(hook.result.current).toBe(false)
    renderHook(() => useTestPaymentsEnabled())
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  })
})

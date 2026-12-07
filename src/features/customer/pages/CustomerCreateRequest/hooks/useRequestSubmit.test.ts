import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiError } from '../../../../../shared/api/httpClient'
import { customerApi, type CreateOrderPayload } from '../../../api/customerApi'
import { useRequestSubmit } from './useRequestSubmit'

afterEach(() => vi.restoreAllMocks())

it('clears consent and reloads policies when they change during single-page submission', async () => {
  const error = new ApiError('Read the current policies', {
    code: 'ORDER_POLICY_CHANGED',
    status: 409,
    method: 'POST',
    path: '/api/orders',
  })
  vi.spyOn(customerApi, 'createOrder').mockRejectedValue(error)
  const changed = vi.fn()
  const onError = vi.fn()
  const reload = vi.fn()
  window.addEventListener('odms:order-policy-changed', reload)
  try {
    const { result } = renderHook(() =>
      useRequestSubmit({
        validate: () => true,
        buildPayload: () => ({}) as CreateOrderPayload,
        onError,
        onPolicyChanged: changed,
      }),
    )
    act(() => result.current.openConfirm())
    expect(result.current.confirmOpen).toBe(true)
    await act(async () => {
      await result.current.submit()
    })
    expect(changed).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
    expect(onError).toHaveBeenLastCalledWith(error.message)
    expect(result.current.confirmOpen).toBe(false)
    expect(result.current.createdId).toBeNull()
    expect(result.current.submitting).toBe(false)
  } finally {
    window.removeEventListener('odms:order-policy-changed', reload)
  }
})

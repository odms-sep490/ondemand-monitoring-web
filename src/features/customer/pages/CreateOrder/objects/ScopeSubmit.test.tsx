import { afterEach, expect, it, vi } from 'vitest'
import { act, renderHook, cleanup } from '@testing-library/react'
import {
  setHttpTransport,
  resetHttpTransport,
} from '../../../../../shared/api/httpClient'
import { useSubmitOrder } from '../hooks/useSubmitOrder'
import { CREATE_ORDER_DRAFT_STORAGE_KEY } from '../../../lib/createOrder/draftStorage'
import type { CreateOrderPayload } from '../../../api/customerApi'
import type { Draft } from './draft'

afterEach(() => {
  cleanup()
  resetHttpTransport()
  localStorage.removeItem(CREATE_ORDER_DRAFT_STORAGE_KEY)
})
it('sends only one scoped request for two clicks and preserves the legacy draft', async () => {
  const scope = { id: 'test-draft', version: 8 } as Draft
  const payload = { serviceId: 'chosen' } as CreateOrderPayload
  const requests: URL[] = []
  setHttpTransport(async (input, init) => {
    requests.push(new URL(input, 'http://localhost'))
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual(payload)
    return Response.json({
      success: true,
      data: { id: 'order-1', orderCode: 'ORD-1' },
    })
  })
  localStorage.setItem(CREATE_ORDER_DRAFT_STORAGE_KEY, 'legacy')
  const { result } = renderHook(() =>
    useSubmitOrder({
      scope,
      buildPayload: () => payload,
      onError: vi.fn(),
      validate: () => true,
    }),
  )
  await act(async () => {
    await Promise.all([result.current.submit(), result.current.submit()])
  })
  expect(result.current.createdId).toBe('order-1')
  expect(requests).toHaveLength(1)
  expect(requests[0].pathname).toBe('/api/order-drafts/test-draft/submit')
  expect(requests[0].searchParams.get('version')).toBe('8')
  expect(requests[0].searchParams.get('requestId')).toBe('test-draft')
  expect(localStorage.getItem(CREATE_ORDER_DRAFT_STORAGE_KEY)).toBe('legacy')
})

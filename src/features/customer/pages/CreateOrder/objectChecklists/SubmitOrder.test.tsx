import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import {
  resetHttpTransport,
  setHttpTransport,
} from '../../../../../shared/api/httpClient'
import { cachedOrder, startOrder } from '../objects/orderSession'
import { SubmitOrder } from './SubmitOrder'
afterEach(() => {
  cleanup()
  resetHttpTransport()
  vi.unstubAllEnvs()
  sessionStorage.clear()
  window.location.hash = ''
})
const ok = (data: unknown) => Response.json({ success: true, data })
const props = {
  id: 'draft',
  prepare: async () => ({
    revision: 2,
    policyConsent: {
      version: 'v1',
      contentHash: 'hash',
      locale: 'vi' as const,
    },
  }),
  onPolicyChanged: vi.fn(),
  version: 5,
  tr: (v: string) => v,
  lock: vi.fn(),
}
it('recovers the receipt after timeout without a second submission', async () => {
  vi.stubEnv('VITE_ORDER_V2_SUBMIT_ENABLED', 'true')
  startOrder({ id: props.id, owner: 'customer', at: Date.now() })
  let posts = 0
  let op = ''
  setHttpTransport(async (url, opts) => {
    if (url.endsWith('/capabilities'))
      return ok({ contractVersion: 1, workflowRead: true, submit: true })
    if (url.endsWith('/submit-v3')) {
      posts++
      op = JSON.parse(String(opts?.body)).operationId
      throw new Error('timeout')
    }
    expect(url.endsWith('/receipt/' + op)).toBe(true)
    return ok({ orderId: 'saved' })
  })
  render(<SubmitOrder {...props} />)
  const button = await screen.findByText('Gửi yêu cầu')
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() =>
    expect(window.location.hash).toBe('#portal/customer/orders/saved'),
  )
  expect(posts).toBe(1)
  expect(cachedOrder(props.id)).toBeUndefined()
  expect(sessionStorage.getItem('odms.pending-submit.draft')).toBeNull()
})
it('requires explicit confirmation even for order version zero', async () => {
  vi.stubEnv('VITE_ORDER_V2_SUBMIT_ENABLED', 'true')
  let input: unknown
  setHttpTransport(async (url, opts) => {
    if (url.endsWith('/capabilities'))
      return ok({ contractVersion: 1, workflowRead: true, submit: true })
    input = JSON.parse(String(opts?.body))
    return new Response(null, { status: 409 })
  })
  render(<SubmitOrder {...props} orderVersion={0} />)
  const button = await screen.findByText('Gửi bản chỉnh sửa')
  expect(button.closest('button')?.disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(button)
  await screen.findByText(/Không thể gửi/)
  expect(input).toMatchObject({
    confirmChanges: true,
    orderVersion: 0,
    version: 5,
    revision: 2,
  })
})

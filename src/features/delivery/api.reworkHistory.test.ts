import { afterEach, expect, it, vi } from 'vitest'
import { resetHttpTransport, setHttpTransport } from '../../shared/api/httpClient'
import { deliveryApi } from './api'

afterEach(resetHttpTransport)
it('loads the exact request within its order, forwarding cancellation and preserving the current-request route', async () => {
  const transport = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ success: true, data: { caseId: 'closed-case', active: false, status: 'CLOSED' } }), { status: 200 }))
  setHttpTransport(transport)
  const signal = new AbortController().signal
  const result = await deliveryApi.managerGetRevisionCaseById('order/id', 'case/id', signal)
  expect(result.status).toBe('CLOSED')
  expect(String(transport.mock.calls[0][0])).toContain('/api/manager/orders/order%2Fid/result-revision-cases/case%2Fid')
  expect(transport.mock.calls[0][1]?.signal).toBe(signal)
  await deliveryApi.managerGetRevisionCase('order/id', signal)
  expect(String(transport.mock.calls[1][0])).toContain('/api/manager/orders/order%2Fid/result-revision-case')
})


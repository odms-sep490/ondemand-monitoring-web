import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { orderCapabilities, readOrderActions } from '../api/orderWorkflowApi'
import { setLanguage } from '../i18n'
import { OrderWorkflowAccess } from './OrderWorkflowAccess'
import type { OrderWorkflow } from '../lib/orderWorkflow'

const detail: OrderWorkflow = {
  stage: 'SUBMITTED',
  status: 'PENDING',
  orderVersion: 0,
  workflowVersion: 0,
  primaryAction: 'CLAIM',
  availableActions: ['CLAIM'],
}
const ok = (data: unknown) => Response.json({ success: true, data })
const capabilities = { contractVersion: 1, workflowRead: true, submit: true }
afterEach(() => {
  cleanup()
  resetHttpTransport()
})

it.each([404, 405])(
  'keeps old servers read-only when capabilities returns %s',
  async (status) => {
    const transport = vi.fn(async () => new Response(null, { status }))
    setHttpTransport(transport)
    expect(await readOrderActions('one', detail)).toBeNull()
    expect(transport).toHaveBeenCalledTimes(1)
  },
)

it('does not trust unknown contracts or enable submission', async () => {
  setHttpTransport(async () => ok({ ...capabilities, contractVersion: 2 }))
  expect((await orderCapabilities()).workflowRead).toBe(false)
  setHttpTransport(async () => ok(capabilities))
  expect((await orderCapabilities()).submit).toBe(false)
})

it('reads current permissions for every detail, sends correlation IDs and fails closed on version drift', async () => {
  const ids = new Set<string>()
  let version = 0
  setHttpTransport(async (url, init) => {
    const id = new Headers(init?.headers).get('X-Correlation-ID')
    expect(id).toBeTruthy()
    ids.add(id!)
    if (url.endsWith('/capabilities')) return ok(capabilities)
    expect(url).toContain('/api/orders/a%2Fb/allowed-actions')
    return ok({ ...detail, workflowVersion: version++ })
  })
  expect(await readOrderActions('a/b', detail)).toEqual(detail)
  await expect(readOrderActions('a/b', detail)).rejects.toMatchObject({
    status: 409,
  })
  expect(ids.size).toBe(4)
})

it('never renders an action from a prior order when access is revoked', async () => {
  setLanguage('vi')
  setHttpTransport(async (url) => {
    if (url.endsWith('/capabilities')) return ok(capabilities)
    return url.includes('/old/')
      ? ok(detail)
      : new Response(null, { status: 403 })
  })
  const { rerender } = render(<OrderWorkflowAccess id="old" detail={detail} />)
  await screen.findByRole('button', { name: 'Tiếp nhận đơn' })
  rerender(<OrderWorkflowAccess id="new" detail={detail} />)
  expect(screen.queryByRole('button')).toBeNull()
  await screen.findByText(/không có quyền/)
  expect(screen.queryByRole('button')).toBeNull()
})

it('rejects a primary action omitted from the server allowlist', async () => {
  setHttpTransport(async (url) =>
    ok(
      url.endsWith('/capabilities')
        ? capabilities
        : { ...detail, availableActions: [] },
    ),
  )
  await expect(readOrderActions('one', detail)).rejects.toMatchObject({
    code: 'INVALID_REQUEST',
  })
})

import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { OrderWorkflowTimeline } from './OrderWorkflowTimeline'

afterEach(() => {
  cleanup()
  resetHttpTransport()
})
const event = {
  sequence: 4,
  eventType: 'RESPOND',
  stage: 'INITIAL_REVIEW',
  status: 'UNDER_REVIEW',
  scopeRevisionId: 'old-scope',
  checklistRevision: 2,
  occurredAt: '2026-01-01T10:00:00Z',
}
const ok = (data: unknown) => Response.json({ success: true, data })
it('loads lazily and opens the original scope without fetching the current revision', async () => {
  setLanguage('vi')
  const paths: string[] = []
  setHttpTransport(async (url) => {
    paths.push(new URL(url, 'http://localhost').pathname)
    return url.includes('workflow-events')
      ? ok([{ ...event, internalNote: 'private note' }])
      : new Response(null, { status: 403 })
  })
  render(<OrderWorkflowTimeline order="one" />)
  expect(paths).toHaveLength(0)
  fireEvent.click(screen.getByText('Lịch sử xử lý đơn'))
  await screen.findByText('Khách hàng đã bổ sung thông tin')
  expect(screen.queryByText(/private note/)).toBeNull()
  fireEvent.click(screen.getByText(/Checklist V2/))
  await waitFor(() =>
    expect(paths).toEqual([
      '/api/orders/one/workflow-events',
      '/api/orders/one/scope-revisions/old-scope',
    ]),
  )
})
it('pages by sequence and clears existing entries after loss of access', async () => {
  setLanguage('en')
  const transport = vi.fn(async (url: string) =>
    url.includes('before=2')
      ? new Response(null, { status: 403 })
      : ok(
          Array.from({ length: 30 }, (_, i) => ({
            ...event,
            sequence: 31 - i,
          })),
        ),
  )
  setHttpTransport(transport)
  render(<OrderWorkflowTimeline order="one" />)
  fireEvent.click(screen.getByText('Order history'))
  fireEvent.click(await screen.findByText('Load more'))
  await screen.findByText('History unavailable.')
  expect(screen.queryByText('Information submitted')).toBeNull()
  expect(transport).toHaveBeenCalledTimes(2)
})

it('shows published updates as a customer timeline and opens the selected snapshot', async () => {
  setLanguage('vi')
  setHttpTransport(async () =>
    ok([
      event,
      {
        ...event,
        sequence: 1,
        eventType: 'SUBMITTED',
        scopeRevisionId: 'first',
        checklistRevision: 1,
      },
    ]),
  )
  render(
    <OrderWorkflowTimeline
      order="one"
      renderScope={(row) => <p>{row.scopeRevisionId}</p>}
    />,
  )
  expect(await screen.findByText('Mới nhất')).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.queryByText(/Checklist V/)).toBeNull()
  fireEvent.click(screen.getAllByText('Xem chi tiết')[1])
  expect(await screen.findByText('first')).toBeInTheDocument()
})

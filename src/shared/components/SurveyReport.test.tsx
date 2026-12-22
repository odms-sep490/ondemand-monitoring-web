import { afterEach, it, expect } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { SurveyReport } from './SurveyReport'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
const ok = (data: unknown) => Response.json({ success: true, data })
const body = {
  summary: 'Site A',
  conclusion: 'FEASIBLE',
  attendees: 'Lan',
  internal: 'secret',
  findings: [
    {
      key: '1',
      result: 'CONDITIONAL',
      observation: 'private issue',
      shared: false,
      attachments: [],
    },
  ],
}
it('only requests published reports for the customer', async () => {
  setLanguage('vi')
  const requests: string[] = []
  setHttpTransport(async (url) => {
    requests.push(String(url))
    return ok([{ id: 'r', revision: 1, body }])
  })
  render(<SurveyReport id="order" />)
  fireEvent.click(screen.getByText('Biên bản khảo sát'))
  await screen.findByText('Site A')
  expect(requests).toHaveLength(1)
  expect(requests[0]).toContain('/report/published')
  expect(screen.queryByText(/private issue|secret|Lan/)).toBeNull()
})
it('retains edits when autosave conflicts and can retry', async () => {
  setLanguage('vi')
  let count = 0
  const draft = { id: 'doc', version: 3, body: { ...body, findings: [] } }
  setHttpTransport(async (url, opts) => {
    if (opts?.method === 'PUT') {
      count++
      return count === 1
        ? new Response(null, { status: 409 })
        : ok({ ...draft, version: 4 })
    }
    if (String(url).includes('order-files')) return ok([])
    return ok({
      caseId: 'case',
      workflowVersion: 7,
      editable: true,
      draft,
      history: [],
      targets: [],
      assets: [],
      tasks: [],
    })
  })
  render(<SurveyReport id="order" manager />)
  fireEvent.click(screen.getByText('Biên bản khảo sát'))
  const input = await screen.findByLabelText('Tóm tắt cho khách')
  fireEvent.change(input, { target: { value: 'Updated' } })
  await screen.findByText(/Chưa lưu/, {}, { timeout: 4000 })
  expect((input as HTMLTextAreaElement).value).toBe('Updated')
  fireEvent.click(screen.getByText('Thử lại'))
  await waitFor(() => expect(count).toBe(2), { timeout: 4000 })
  await screen.findByText(/Đã lưu · v4/)
}, 12000)

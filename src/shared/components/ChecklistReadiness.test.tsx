import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { apiRequest } from '../api/httpClient'
import { ChecklistReadiness } from './ChecklistReadiness'
import { setLanguage } from '../i18n'
vi.mock('../api/httpClient', () => ({ apiRequest: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
const report = {
  checks: [{ code: 'CONSENT', passed: false, targets: ['a'], path: '#trial' }],
  requests: { LOCATION: ['a'] },
  changes: ['a/LOCATION'],
  locked: [],
  approvals: ['a'],
  waiverAllowed: false,
  simulation: {
    survey: 'VISITED',
    reason: 'Demo',
    serviceClarified: true,
    consent: [],
  },
  payload: { revision: 1, work: [] },
}
function show() {
  setLanguage('vi')
  const inspect = vi.fn()
  render(
    <ChecklistReadiness
      url="/trial"
      version={4}
      targets={[
        { key: 'a', title: 'Mặt tiền', decision: { reason: 'Bổ sung vị trí' } },
      ]}
      editable
      inspect={inspect}
    />,
  )
  return inspect
}
it('groups clarifications and separates advice from consent before sealing a version', async () => {
  const simulated = { ...report.simulation, consent: ['a'] }
  vi.mocked(apiRequest)
    .mockResolvedValueOnce(report)
    .mockResolvedValueOnce({ ...report, simulation: simulated, token: 'v4' })
    .mockResolvedValueOnce({
      ...report,
      simulation: simulated,
      receipt: 'trial-id',
    })
  const inspect = show()
  fireEvent.click(await screen.findByText('Mặt tiền'))
  expect(inspect).toHaveBeenCalledOnce()
  const seal = () => screen.getByText('Chốt thử checklist').closest('button')!
  expect(seal().disabled).toBe(true)
  fireEvent.click(screen.getByText(/Khách đồng ý/))
  expect(seal().disabled).toBe(true)
  fireEvent.click(screen.getByText('Kiểm tra lại'))
  await waitFor(() => expect(seal().disabled).toBe(false))
  fireEvent.click(seal())
  expect(await screen.findByText(/Đã lưu bản chốt thử/)).toBeTruthy()
  expect(apiRequest).toHaveBeenLastCalledWith('/trial', {
    method: 'POST',
    body: { version: 4, simulation: simulated, confirm: 'v4' },
  })
})
it('shows a locked change and disables a stale token after edits', async () => {
  vi.mocked(apiRequest).mockResolvedValue({
    ...report,
    locked: ['a/LOCATION'],
    token: 'old',
  })
  show()
  expect(await screen.findByText(/Thay đổi ngoài phần/)).toBeTruthy()
  fireEvent.click(screen.getByText(/Khách đồng ý/))
  expect(
    screen.getByText('Chốt thử checklist').closest('button')!.disabled,
  ).toBe(true)
})

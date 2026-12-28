import { it, expect, afterEach } from 'vitest'
import { cleanup, screen, render, fireEvent } from '@testing-library/react'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { WorkflowDeadlines } from './WorkflowDeadlines'
import { WorkCalendar } from './WorkCalendar'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('lets a customer request an extension once but not approve it', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, init) => {
    if (init?.body) sent = JSON.parse(String(init.body))
    return Response.json({
      success: true,
      data: {
        workflow: 8,
        revision: 1,
        customer: true,
        responsible: 'CUSTOMER',
        due: '2026-12-01T03:00:00Z',
        seconds: 60,
        pending: !!sent,
        milestone: sent ? 'EXTENSION' : 'DUE_SOON',
      },
    })
  })
  render(<WorkflowDeadlines id="o" />)
  fireEvent.click(screen.getByText('Thời hạn'))
  fireEvent.change(
    await screen.findByPlaceholderText('Lý do hiển thị cho hai bên'),
    { target: { value: 'Bổ sung' } },
  )
  fireEvent.click(screen.getByText('Xin gia hạn'))
  expect(await screen.findByText('Chờ duyệt gia hạn')).toBeTruthy()
  expect(screen.queryByText('Cập nhật hạn')).toBeNull()
  expect(sent).toMatchObject({ workflow: 8, revision: 1, action: 'REQUEST' })
})
it('filters operational warnings on the server without showing deadline controls for broken requests', async () => {
  setLanguage('vi')
  const requests: string[] = []
  setHttpTransport(async (url) => {
    requests.push(String(url))
    return Response.json({
      success: true,
      data: String(url).includes('milestone=MISSING_REQUEST')
        ? [
            {
              order_id: 'broken',
              order_code: 'ORDER-1',
              internal: true,
              milestone: 'MISSING_REQUEST',
              responsible: 'ADMIN',
            },
          ]
        : [],
    })
  })
  render(<WorkflowDeadlines admin />)
  fireEvent.click(screen.getByText('Cảnh báo xử lý'))
  await screen.findByText('Không có cảnh báo.')
  fireEvent.change(screen.getByLabelText('Loại cảnh báo'), {
    target: { value: 'MISSING_REQUEST' },
  })
  await screen.findByText('ORDER-1')
  expect(requests.at(-1)).toContain('page=0')
  expect(screen.queryByText('Thời hạn')).toBeNull()
})
it('shows escalation filters only in the admin dashboard and opens the matching clock', async () => {
  setLanguage('vi')
  setHttpTransport(async (url) => {
    const path = String(url)
    const data = path.includes('/demo-stage')
      ? {
          workflow: 1,
          revision: 0,
          stage: 'INITIAL_REVIEW',
          scheduledMinutes: 120,
          calendarRevision: 2,
          seconds: -60,
          overdue: true,
          due: '2026-12-21T02:00:00Z',
          responsible: 'MANAGER',
          customer: false,
        }
      : path.includes('milestone=ESCALATED')
        ? [
            {
              order_id: 'demo-stage',
              order_code: 'ORD-ESCALATED',
              responsible: 'ADMIN',
              internal: true,
              milestone: 'ESCALATED',
            },
          ]
        : []
    return Response.json({ success: true, data })
  })
  const { rerender } = render(<WorkflowDeadlines />)
  fireEvent.click(screen.getByText('Cảnh báo xử lý'))
  await screen.findByText('Không có cảnh báo.')
  expect(screen.queryByText('Quá hạn cần Admin xử lý')).toBeNull()
  rerender(<WorkflowDeadlines admin />)
  fireEvent.change(screen.getByLabelText('Loại cảnh báo'), {
    target: { value: 'ESCALATED' },
  })
  await screen.findByText('ORD-ESCALATED')
  fireEvent.click(screen.getByText('Thời hạn'))
  await screen.findByText(/Kiểm tra sơ bộ · Hạn ban đầu 120 phút/)
  expect(screen.getByText(/Đã quá hạn/)).toBeTruthy()
})
const calendar = {
  revision: 3,
  enabled: true,
  opens: 480,
  closes: 1020,
  weekdays: [1, 2, 3, 4, 5],
  holidays: ['2026-12-21'],
}
it('pins working minutes and prevents mixing them with a review date', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, init) => {
    if (init?.body) sent = JSON.parse(String(init.body))
    return Response.json({
      success: true,
      data: {
        workflow: 2,
        revision: 1,
        customer: false,
        responsible: 'CUSTOMER',
        due: '2026-12-01T03:00:00Z',
        seconds: 3600,
        calendarRevision: sent ? 3 : null,
        availableCalendar: calendar,
      },
    })
  })
  render(<WorkflowDeadlines id="o" />)
  fireEvent.click(screen.getByText('Thời hạn'))
  fireEvent.change(await screen.findByRole('combobox'), {
    target: { value: 'calendar' },
  })
  expect(screen.queryByText('Tạm dừng tính giờ')).toBeNull()
  const submit = screen.getByRole('button', {
    name: 'Cập nhật hạn',
  }) as HTMLButtonElement
  fireEvent.change(screen.getByPlaceholderText('Lý do hiển thị cho hai bên'), {
    target: { value: 'Mưa' },
  })
  fireEvent.change(screen.getByRole('spinbutton'), {
    target: { value: '14401' },
  })
  expect(submit.disabled).toBe(true)
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '60' } })
  fireEvent.click(submit)
  await screen.findByText(/phút làm việc · V3/)
  expect(sent).toMatchObject({
    calendarRevision: 3,
    minutes: 60,
    action: 'EXTEND',
    date: null,
  })
})
it('saves admin holidays against the loaded revision', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (url, init) => {
    expect(String(url)).toContain('/settings/calendar')
    if (init?.body) sent = JSON.parse(String(init.body))
    return Response.json({ success: true, data: calendar })
  })
  render(<WorkCalendar />)
  fireEvent.click(screen.getByText('Lịch làm việc'))
  const day = await screen.findByLabelText('Ngày nghỉ')
  fireEvent.click(screen.getByText(/Hạn tự động theo giai đoạn/))
  const intake = screen.getByLabelText('Tiếp nhận đơn')
  fireEvent.change(intake, { target: { value: '14401' } })
  expect(
    (screen.getByText('Lưu lịch').closest('button') as HTMLButtonElement)
      .disabled,
  ).toBe(true)
  fireEvent.change(intake, { target: { value: '90' } })
  expect(screen.queryByLabelText('Chờ khách phản hồi')).toBeNull()
  fireEvent.change(day, { target: { value: '2026-12-25' } })
  fireEvent.click(screen.getByText('Thêm ngày nghỉ'))
  fireEvent.click(screen.getByText('Lưu lịch'))
  await screen.findByText('Đã lưu lịch')
  expect(sent).toMatchObject({
    revision: 3,
    holidays: ['2026-12-21', '2026-12-25'],
    stageMinutes: { SUBMITTED: 90 },
  })
})

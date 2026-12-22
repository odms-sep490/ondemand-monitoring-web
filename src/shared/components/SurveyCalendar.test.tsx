import { afterEach, it, expect } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { SurveyCalendar, SurveyPolicy } from './SurveyCalendar'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
const ok = (data: unknown) => Response.json({ success: true, data })
const slot = {
  position: 1,
  starts_at: '2027-01-01T01:00:00Z',
  ends_at: '2027-01-01T02:00:00Z',
}
const offer = {
  caseId: 'case',
  workflowVersion: 7,
  manager: false,
  travelMinutes: 30,
  appointment: {
    id: 'abc',
    status: 'OPEN',
    mine: false,
    expired: false,
    contact: 'Test',
    location: 'Gate',
    instructions: 'Meet here',
    expires_at: '2026-12-30T00:00:00Z',
  },
  slots: [slot, { ...slot, position: 2 }],
  busy: [],
}
it('customer selects one slot and cannot view the manager calendar or offline action', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') {
      sent = JSON.parse(String(opts.body))
      return ok(true)
    }
    return ok(
      sent
        ? {
            ...offer,
            appointment: { ...offer.appointment, status: 'CONFIRMED' },
            slots: [{ ...slot, chosen: true }],
          }
        : offer,
    )
  })
  render(<SurveyCalendar id="order" />)
  fireEvent.click(await screen.findByText('Chọn giờ 1'))
  await screen.findByText('Đã xác nhận lịch')
  expect(
    screen.queryByText(/Lịch của tôi|Ghi nhận thỏa thuận|Chọn giờ 2/),
  ).toBeNull()
  expect(sent).toMatchObject({
    action: 'CONFIRM',
    appointment: 'abc',
    position: 1,
    workflowVersion: 7,
    caseId: 'case',
  })
})
it('manager sends slots using Vietnam time independently of browser timezone', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') {
      sent = JSON.parse(String(opts.body))
      return ok(true)
    }
    return ok({
      ...offer,
      manager: true,
      appointment: null,
      slots: [],
      busy: [{ ...slot, kind: 'HARD' }],
    })
  })
  render(<SurveyCalendar id="order" />)
  await screen.findByText('Gửi đề xuất lịch')
  expect(screen.getByText(/Kết thúc di chuyển lúc/).textContent).toContain(
    '9:30',
  )
  for (const [key, value] of Object.entries({
    'Người gặp': 'Lan',
    'Điểm hẹn': 'Gate A',
    'Hạn phản hồi': '2027-01-01T08:00',
    'Từ 1': '2027-01-02T09:00',
    'Đến 1': '2027-01-02T10:00',
  })) {
    fireEvent.change(screen.getByLabelText(key), { target: { value } })
  }
  fireEvent.click(screen.getByText('Gửi đề xuất lịch'))
  await waitFor(() =>
    expect(sent).toMatchObject({
      action: 'PROPOSE',
      slots: [
        {
          start: '2027-01-02T09:00:00+07:00',
          end: '2027-01-02T10:00:00+07:00',
        },
      ],
    }),
  )
})
it('expired offers cannot be accepted', async () => {
  setLanguage('vi')
  setHttpTransport(async () =>
    ok({ ...offer, appointment: { ...offer.appointment, expired: true } }),
  )
  render(<SurveyCalendar id="order" />)
  await screen.findByText('Đề xuất hết hiệu lực')
  expect(screen.queryByText('Chọn giờ 1')).toBeNull()
})
it('admin submits changes against the loaded policy version', async () => {
  setLanguage('vi')
  let sent: unknown
  const policy = {
    version: 2,
    coverage: 100,
    waiver: false,
    ageDays: 90,
    travelMinutes: 30,
  }
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') sent = JSON.parse(String(opts.body))
    return ok(policy)
  })
  render(<SurveyPolicy />)
  fireEvent.click(screen.getByText('Tải cấu hình'))
  fireEvent.click(await screen.findByLabelText('Cho phép miễn khi trùng khớp'))
  fireEvent.click(screen.getByText('Lưu'))
  await waitFor(() => expect(sent).toEqual({ ...policy, waiver: true }))
})
const booking = {
  id: 'booked',
  start: '2098-01-01T08:00:00+07:00',
  end: '2098-01-01T10:00:00+07:00',
  location: 'Gate B',
}
const confirmed = {
  ...offer,
  booking,
  appointment: { ...offer.appointment, status: 'CONFIRMED', id: booking.id },
  slots: [{ ...slot, chosen: true }],
}
it('keeps the original booking visible while the replacement is pending', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') sent = JSON.parse(String(opts.body))
    return ok({
      ...offer,
      booking,
      appointment: { ...offer.appointment, change_reason: 'Gate closed' },
    })
  })
  render(<SurveyCalendar id="order" />)
  await screen.findByText(/Lịch cũ vẫn có hiệu lực/)
  expect(screen.getByText('Gate closed')).toBeTruthy()
  fireEvent.click(screen.getByText('Từ chối đề xuất'))
  const action = screen.getByText('Xác nhận thao tác').closest('button')
  expect(action?.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText(/Lý do chia sẻ/), {
    target: { value: 'Giữ lịch cũ' },
  })
  fireEvent.click(action!)
  await waitFor(() =>
    expect(sent).toMatchObject({
      action: 'DECLINE',
      appointment: 'abc',
      reason: 'Giữ lịch cũ',
    }),
  )
})
it('customer can request a replacement but cannot record manager travel', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') sent = JSON.parse(String(opts.body))
    return ok(confirmed)
  })
  render(<SurveyCalendar id="order" />)
  fireEvent.click(await screen.findByText('Đề nghị đổi lịch'))
  expect(screen.queryByText('Đã khởi hành')).toBeNull()
  fireEvent.change(screen.getByLabelText(/Lý do chia sẻ/), {
    target: { value: 'Meeting' },
  })
  for (const [key, value] of Object.entries({
    'Hạn phản hồi': '2097-12-27T08:00',
    'Từ 1': '2098-01-02T09:00',
    'Đến 1': '2098-01-02T10:00',
  })) {
    fireEvent.change(screen.getByLabelText(key), { target: { value } })
  }
  fireEvent.click(screen.getByText('Gửi yêu cầu đổi lịch'))
  await waitFor(() =>
    expect(sent).toMatchObject({
      action: 'RESCHEDULE',
      appointment: 'booked',
      reason: 'Meeting',
    }),
  )
})
it('partial visit sends only the selected pending service', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') sent = JSON.parse(String(opts.body))
    return ok({
      ...confirmed,
      manager: true,
      booking: {
        ...booking,
        start: '2020-01-01T00:00:00Z',
        started: '2020-01-01T00:10:00Z',
      },
      targets: ['roof', 'gate', 'front'].map((k) => ({
        application_id: k,
        label: k,
        completed_on: k === 'gate' ? 'previous' : null,
      })),
    })
  })
  render(<SurveyCalendar id="order" />)
  fireEvent.click(await screen.findByText('Khảo sát một phần'))
  expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  fireEvent.click(screen.getByLabelText(/roof/))
  fireEvent.change(screen.getByLabelText(/Lý do chia sẻ/), {
    target: { value: 'Rain' },
  })
  fireEvent.click(screen.getByText('Xác nhận thao tác'))
  await waitFor(() =>
    expect(sent).toMatchObject({
      action: 'PARTIAL',
      appointment: 'booked',
      reason: 'Rain',
      completed: ['roof'],
    }),
  )
})
it('expired feasibility blocks further bookings but still permits visit cancellation', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') sent = JSON.parse(String(opts.body))
    return ok({ ...confirmed, reviewExpired: true })
  })
  render(<SurveyCalendar id="order" />)
  await screen.findByText(/Đánh giá khu vực đã hết hạn/)
  expect(screen.queryByText('Đề nghị đổi lịch')).toBeNull()
  fireEvent.click(screen.getByText('Hủy lịch khảo sát'))
  await screen.findByText(/Chỉ hủy lịch hẹn/)
  fireEvent.change(screen.getByLabelText(/Lý do chia sẻ/), {
    target: { value: 'Unavailable' },
  })
  fireEvent.click(screen.getByText('Xác nhận thao tác'))
  await waitFor(() =>
    expect(sent).toMatchObject({
      action: 'CANCEL',
      appointment: 'booked',
      reason: 'Unavailable',
    }),
  )
})

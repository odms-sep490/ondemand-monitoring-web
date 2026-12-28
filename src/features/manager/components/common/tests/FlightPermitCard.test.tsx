import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { setLanguage } from '../../../../../shared/i18n'
import { missionsApi } from '../../../api/missionsApi'
import { ApiError } from '../../../../../shared/api/httpClient'
import { refundApi, type RefundResponse } from '../../../../finance/refundApi'
import type { MissionResponse } from '../../../types/missions'
import { FlightPermitCard } from '../FlightPermitCard'

const rejectedMission = {
  id: 'mission-1',
  orderId: 'order-1',
  missionCode: 'MS-001',
  status: 'READY',
  staffAssignments: [
    {
      id: 'pilot-row',
      staffId: 'pilot',
      assignedRole: 'PILOT',
      isCurrent: true,
      responseStatus: 'ACCEPTED',
    },
  ],
  flightPermitStatus: 'REJECTED',
  flightPermitNote: 'Thiếu tài liệu khu vực bay',
  flightPermitResourceHoldUntil: '2026-10-30T01:00:00Z',
  scheduledStartAt: '2026-11-02T01:00:00Z',
  scheduledEndAt: '2026-11-02T02:00:00Z',
  orderPreferredDateFrom: '2026-11-10',
  orderPreferredDateTo: '2026-11-12',
  orderPreferredTimeStart: '08:00:00',
  orderPreferredTimeEnd: '11:00:00',
} as MissionResponse

afterEach(() => {
  vi.restoreAllMocks()
  setLanguage('vi')
})

it('keeps a rejected permit separate from order rejection and exposes remediation actions', () => {
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      depositPaid
    />,
  )

  expect(screen.getByText('Nhiệm vụ đang bị khóa thực thi')).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Bổ sung & gửi duyệt lại' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Đề nghị dời lịch' }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Xác nhận đã được cấp phép' }),
  ).not.toBeInTheDocument()
})

it('makes permit details read-only and hides every action after cancellation', () => {
  render(
    <FlightPermitCard
      mission={{ ...rejectedMission, orderStatus: 'CANCELLED' }}
      onChanged={vi.fn()}
    />,
  )

  expect(
    screen.getByText(/đã hủy.*chỉ được giữ để đối chiếu/i),
  ).toBeInTheDocument()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Chọn tệp giấy phép')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('resubmits only after the manager chooses a new permit file', async () => {
  const update = vi
    .spyOn(missionsApi, 'updateFlightPermit')
    .mockResolvedValue(rejectedMission)
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      depositPaid
    />,
  )

  fireEvent.click(
    screen.getByRole('button', { name: 'Bổ sung & gửi duyệt lại' }),
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'tải tệp giấy phép mới',
  )
  expect(update).not.toHaveBeenCalled()

  fireEvent.change(screen.getByLabelText('Chọn tệp giấy phép'), {
    target: { files: [new File(['permit'], 'permit.pdf', { type: 'application/pdf' })] },
  })
  fireEvent.click(
    screen.getByRole('button', { name: 'Bổ sung & gửi duyệt lại' }),
  )
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      'mission-1',
      expect.objectContaining({ status: 'PENDING', fileName: 'permit.pdf' }),
    ),
  )
})

it('saves a replacement file and confirms the permit in one step', async () => {
  const pendingMission = {
    ...rejectedMission,
    flightPermitStatus: 'PENDING',
    flightPermitNote: 'Đã gửi hồ sơ',
    flightPermitFileName: 'permit-current.pdf',
    flightPermitDataUrl: 'data:application/pdf;base64,AA==',
  } as MissionResponse
  const update = vi
    .spyOn(missionsApi, 'updateFlightPermit')
    .mockResolvedValue(pendingMission)
  render(
    <FlightPermitCard
      mission={pendingMission}
      onChanged={vi.fn()}
      depositPaid
    />,
  )

  expect(screen.queryByText('Chưa chọn tệp')).not.toBeInTheDocument()
  expect(screen.getByText('Thay tệp')).toBeInTheDocument()

  const file = new File(['permit'], 'permit.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByLabelText('Chọn tệp giấy phép'), {
    target: { files: [file] },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và xác nhận cấp phép' }))

  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      'mission-1',
      expect.objectContaining({ status: 'APPROVED', fileName: 'permit.pdf' }),
    ),
  )
})

it('requires a reason and submits a refund request for a paid Deposit', async () => {
  setLanguage('en')
  vi.spyOn(refundApi, 'getManagerOrderRefund').mockRejectedValue(
    new ApiError('Not found', { status: 404, method: 'GET', path: '/refund' }),
  )
  const request = vi.spyOn(refundApi, 'requestForOrder').mockResolvedValue({
    id: 'refund-1',
    status: 'REQUESTED',
    refundableAmount: 500000,
    refundedAmount: 0,
  } as RefundResponse)
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      depositPaid
    />,
  )

  fireEvent.click(
    await screen.findByRole('button', { name: 'Request Deposit Refund' }),
  )
  const submit = screen.getByRole('button', { name: 'Submit refund request' })
  expect(submit).toBeDisabled()
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Reason for the refund request' }),
    {
      target: { value: 'Permit could not be obtained' },
    },
  )
  fireEvent.click(submit)

  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      'order-1',
      'Permit could not be obtained',
    ),
  )
  expect(
    await screen.findByText('Deposit refund requested'),
  ).toBeInTheDocument()
})

it('offers the refund action for an Order-level permit rejection', async () => {
  setLanguage('en')
  vi.spyOn(refundApi, 'getManagerOrderRefund').mockRejectedValue(
    new ApiError('Not found', { status: 404, method: 'GET', path: '/refund' }),
  )
  render(
    <FlightPermitCard
      mission={{ ...rejectedMission, flightPermitStatus: 'PENDING' }}
      onChanged={vi.fn()}
      depositPaid
      orderPermitRejected
    />,
  )

  expect(
    await screen.findByRole('button', { name: 'Request Deposit Refund' }),
  ).toBeInTheDocument()
})

it('shows the order preferred schedule before rescheduling', () => {
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      depositPaid
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị dời lịch' }))

  expect(screen.getByText('Khách mong muốn')).toBeInTheDocument()
  expect(screen.getByText('Lịch bay hiện tại')).toBeInTheDocument()
  expect(screen.getByText('10/11/2026 – 12/11/2026')).toBeInTheDocument()
  expect(screen.getByText('08:00–11:00')).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: /Chỉ dời lịch bay/ })).toBeChecked()
  expect(screen.getByText('Lịch bay mới')).toBeInTheDocument()
  expect(screen.queryByText('Lịch khách muốn đổi sang')).not.toBeInTheDocument()
  expect(
    screen.getByRole('radio', { name: /Đổi cả lịch đơn hàng/ }),
  ).toBeInTheDocument()
})

it('reschedules both Order and Mission when the new time is outside the current preference', async () => {
  vi.spyOn(missionsApi, 'listPreferredTimes').mockResolvedValue([
    {
      id: 'CUSTOM:08:00-11:00',
      name: 'Morning',
      startTime: '08:00:00',
      endTime: '11:00:00',
    },
  ])
  const patchSchedule = vi
    .spyOn(missionsApi, 'patchSchedule')
    .mockResolvedValue({} as never)
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      depositPaid
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị dời lịch' }))
  fireEvent.click(
    screen.getByRole('radio', { name: /Đổi cả lịch đơn hàng/ }),
  )
  expect(
    await screen.findByText(
      'Lịch khách muốn đổi sang',
    ),
  ).toBeInTheDocument()
  expect(screen.getByRole('option', { name: /Buổi sáng/ })).toBeInTheDocument()
  expect(
    screen.getByText('Lịch bay mới'),
  ).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Từ ngày'), {
    target: { value: '2026-11-15' },
  })
  fireEvent.change(screen.getByLabelText('Đến ngày'), {
    target: { value: '2026-11-20' },
  })
  fireEvent.change(screen.getByLabelText('Khung giờ'), {
    target: { value: 'CUSTOM:08:00-11:00' },
  })
  fireEvent.change(screen.getByLabelText('Ngày bay mới'), {
    target: { value: '2026-11-15' },
  })
  fireEvent.change(screen.getByLabelText('Giờ bắt đầu'), {
    target: { value: '08:00' },
  })
  fireEvent.change(screen.getByLabelText('Giờ kết thúc'), {
    target: { value: '09:00' },
  })
  fireEvent.click(
    screen.getByRole('checkbox', { name: /Khách hàng đã đồng ý lịch mới/ }),
  )
  fireEvent.click(
    screen.getByRole('button', { name: 'Xác nhận dời lịch' }),
  )

  await waitFor(() =>
    expect(patchSchedule).toHaveBeenCalledWith(
      'mission-1',
      expect.objectContaining({
        scope: 'ORDER_AND_MISSION',
        orderPreferredDateFrom: '2026-11-15',
        orderPreferredDateTo: '2026-11-20',
        orderStartTime: '08:00',
        orderEndTime: '11:00',
      }),
    ),
  )
})

it('keeps the order time window when rescheduling and accepts a custom one', async () => {
  render(
    <FlightPermitCard
      mission={{ ...rejectedMission, orderPreferredTimeStart: '08:15:00', orderPreferredTimeEnd: '10:45:00' }}
      onChanged={vi.fn()}
      depositPaid
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Đề nghị dời lịch' }))
  fireEvent.click(
    screen.getByRole('radio', { name: /Đổi cả lịch đơn hàng/ }),
  )
  expect(await screen.findByRole('option', { name: /Buổi chiều/ })).toBeInTheDocument()
  expect(screen.getByLabelText('Khung giờ')).toHaveValue('CUSTOM')
  expect(screen.getByLabelText('Từ giờ')).toHaveValue('08:15')
  expect(screen.getByLabelText('Đến giờ')).toHaveValue('10:45')

  fireEvent.change(screen.getByLabelText('Khung giờ'), {
    target: { value: 'CUSTOM:13:00-17:00' },
  })
  expect(screen.getByLabelText('Khung giờ')).toHaveValue('CUSTOM:13:00-17:00')
  expect(screen.queryByLabelText('Từ giờ')).not.toBeInTheDocument()
})

it('preserves read-only access even after full payment', () => {
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      readOnly
      depositPaid
    />,
  )
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Chọn tệp giấy phép')).not.toBeInTheDocument()
})

it('blocks permit changes until the Deposit is confirmed', () => {
  render(
    <FlightPermitCard
      mission={rejectedMission}
      onChanged={vi.fn()}
      depositPaid={false}
    />,
  )
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Chọn tệp giấy phép')).not.toBeInTheDocument()
  // Cancelling the order stays available without a Deposit.
  for (const button of screen.getAllByRole('button'))
    if (button.textContent !== 'Hủy đơn hàng') expect(button).toBeDisabled()
})

it.each(['PLANNING', 'PENDING', 'REJECTED'])(
  'blocks every permit mutation while crew response is %s',
  async (responseStatus) => {
    const update = vi.spyOn(missionsApi, 'updateFlightPermit')
    render(
      <FlightPermitCard
        mission={{
          ...rejectedMission,
          status: 'PENDING_CONFIRMATION',
          staffAssignments: [
            {
              id: 'row',
              staffId: 'pilot',
              assignedRole: 'PILOT',
              isCurrent: true,
              responseStatus,
            },
          ] as MissionResponse['staffAssignments'],
        }}
        depositPaid
        onChanged={vi.fn()}
      />,
    )
    expect(
      screen.queryByRole('button', { name: 'Bổ sung & gửi duyệt lại' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Chọn tệp giấy phép')).not.toBeInTheDocument()
    expect(update).not.toHaveBeenCalled()
  },
)


it('requires a Manager upload for a previously inherited permit', async () => {
  const update = vi.spyOn(missionsApi, 'updateFlightPermit').mockResolvedValue(rejectedMission)
  render(<FlightPermitCard mission={{ ...rejectedMission, flightPermitStatus: 'APPROVED', flightPermitReusedFromMissionId: 'original', flightPermitDataUrl: 'data:application/pdf;base64,AA==' }} onChanged={vi.fn()} depositPaid />)
  expect(screen.getByText(/Cần tải lên giấy phép riêng/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã được cấp phép' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Cần tải lên giấy phép riêng')
  expect(update).not.toHaveBeenCalled()
})

it('requires a new document after the Pilot changes even when the old file remains in history', async () => {
  const update = vi.spyOn(missionsApi, 'updateFlightPermit').mockResolvedValue(rejectedMission)
  render(<FlightPermitCard mission={{ ...rejectedMission, flightPermitStatus: 'PENDING', flightPermitReplacementRequired: true, flightPermitDataUrl: 'data:application/pdf;base64,AA==', flightPermitFileName: 'old.pdf' }} onChanged={vi.fn()} depositPaid />)
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã được cấp phép' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Phi công đã thay đổi')
  expect(update).not.toHaveBeenCalled()
})

it('keeps an inherited historical flight read-only without requesting a replacement', () => {
  render(<FlightPermitCard mission={{ ...rejectedMission, status: 'COMPLETED', flightPermitStatus: 'APPROVED', flightPermitReusedFromMissionId: 'original', flightPermitDataUrl: 'data:application/pdf;base64,AA==' }} onChanged={vi.fn()} depositPaid />)
  expect(screen.queryByText(/Cần tải lên giấy phép riêng/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', {name: 'Xác nhận đã được cấp phép'})).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Chọn tệp giấy phép')).not.toBeInTheDocument()
})

it.each([null, 'PENDING'] as const)('records a first application without requiring an issued permit (%s)', async (flightPermitStatus) => {
  const update = vi.spyOn(missionsApi, 'updateFlightPermit').mockResolvedValue(rejectedMission)
  render(
    <FlightPermitCard
      mission={{ ...rejectedMission, flightPermitStatus, flightPermitNote: null }}
      onChanged={vi.fn()}
      depositPaid
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Đã nộp hồ sơ' }))
  await waitFor(() => expect(update).toHaveBeenCalledWith(
    rejectedMission.id, expect.objectContaining({ status: 'PENDING', dataUrl: null, note: 'Đã nộp hồ sơ' }),
  ))
})

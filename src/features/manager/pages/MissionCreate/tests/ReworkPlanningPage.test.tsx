import * as notificationRealtime from '../../../../notifications/notificationRealtime'
import { act } from '@testing-library/react'
import { InternalCorrectionPlanningPage } from '../InternalCorrectionPlanningPage'
import {
  inspectionCorrectionApi,
  type InspectionCorrection,
} from '../../../../mission/inspection/inspectionCorrectionApi'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ReworkPlanningPage } from '../ReworkPlanningPage'
import { OrderMissionPlanningSection } from '../../OrderReview/components/OrderMissionPlanningSection'
import { setLanguage } from '../../../../../shared/i18n'
import { ordersApi } from '../../../api/ordersApi'
import { planningApi } from '../../../api/planningApi'
import { missionsApi } from '../../../api/missionsApi'
import { financeApi } from '../../../../finance/api'
import { deliveryApi, type ResultRevisionCase } from '../../../../delivery/api'
import type { MissionResponse } from '../../../types/missions'
import type { OrderDetail, OrderMissionBrief } from '../../../types/orders'
import type { Invoice } from '../../../../finance/types'
import type { ExecutionPlan } from '../../../types/planning'

const checklistItems = ['A', 'B', 'C'].map((id, displayOrder) => ({
  id,
  content: `Công việc ${id}`,
  displayOrder,
  sourceType: 'CUSTOMER_CUSTOM' as const,
  sourceChecklistId: null,
}))
const original = {
  id: 'original',
  orderId: 'order',
  missionCode: 'MS-ORIGINAL',
  purpose: 'ORIGINAL',
  status: 'COMPLETED',
  staffAssignments: [],
  deviceAssignments: [],
} as unknown as MissionResponse
let missions: MissionResponse[]
let assignments: Record<string, string[]>
let revisionCase: ResultRevisionCase
let invoice: Invoice

function reworkMission(): MissionResponse {
  return {
    ...original,
    id: 'rework-1',
    missionCode: 'MS-REWORK',
    purpose: 'REWORK',
    resultRevisionCaseId: 'case',
    status: 'PLANNING',
    scheduledStartAt: '2099-11-11T03:00:00Z',
    scheduledEndAt: '2099-11-11T04:00:00Z',
  }
}

beforeEach(() => {
  vi.spyOn(deliveryApi, 'managerEnsureReworkDrafts').mockResolvedValue(
    undefined,
  )
  vi.spyOn(inspectionCorrectionApi, 'ensureDraft').mockResolvedValue(
    {} as MissionResponse,
  )
  setLanguage('vi')
  window.location.hash = '#portal/manager/orders/order/rework/case'
  missions = [original]
  assignments = { original: ['A', 'B', 'C'] }
  invoice = {
    id: 'invoice',
    status: 'PAID',
    remainingAmount: 0,
    paidAmount: 100,
    totalAmount: 100,
    depositAmount: 30,
    finalPaymentAllowed: false,
  } as Invoice
  revisionCase = {
    caseId: 'case',
    orderId: 'order',
    ticketId: 'ticket',
    ticketCode: 'TKT-1',
    status: 'OPEN',
    active: true,
    version: 1,
    openedAt: '',
    items: ['A', 'B', 'C'].map((id) => ({
      caseItemId: `case-${id}`,
      orderChecklistItemId: id,
      title: `Công việc ${id}`,
      scopeDecision: id === 'C' ? 'OUT_OF_SCOPE' : 'IN_SCOPE',
      strategy: id === 'C' ? 'UNDECIDED' : 'REWORK',
      status: 'IN_PROGRESS',
      scopeReason: '',
      managerInstructions: '',
      assignedReworkMissionId: null,
      assignedReworkMissionStatus: null,
      version: 1,
      feedback: [],
    })),
  }
  vi.spyOn(ordersApi, 'getOrder').mockResolvedValue({
    id: 'order',
    status: 'COMPLETED',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  vi.spyOn(ordersApi, 'getOrderForMission').mockResolvedValue({
    id: 'order',
    code: 'ORD-1',
    serviceName: 'Giám sát',
    customerFullName: 'Customer',
    preferredDate: '09/11',
    preferredTimeName: 'Buổi sáng',
    center: null,
    checklistItems,
  } as OrderMissionBrief)
  vi.spyOn(financeApi, 'getManagerInvoice').mockImplementation(async () =>
    structuredClone(invoice),
  )
  vi.spyOn(deliveryApi, 'managerGetRevisionCaseById').mockImplementation(async () =>
    structuredClone(revisionCase),
  )
  vi.spyOn(planningApi, 'getOrderMissions').mockImplementation(async () =>
    structuredClone(missions),
  )
  vi.spyOn(planningApi, 'getExecutionPlan').mockResolvedValue({
    orderId: 'order',
    planStatus: 'FINALIZED',
    revision: 4,
    missions: [
      {
        missionId: 'original',
        scopeLabel: 'Original',
        assignmentCount: 3,
        checklistItemIds: ['A', 'B', 'C'],
      },
    ],
    coverage: {
      total: 3,
      covered: 3,
      uncovered: 0,
      repeated: 0,
      coverageReady: true,
      uncoveredItemIds: [],
    },
    blockers: [],
  } as ExecutionPlan)
  vi.spyOn(planningApi, 'getAssignments').mockImplementation(async (id) => ({
    missionId: id,
    revision: 4,
    assignments: (assignments[id] ?? []).map(
      (orderChecklistItemId, displayOrder) => ({
        assignmentId: `${id}-${orderChecklistItemId}`,
        orderChecklistItemId,
        content: `Công việc ${orderChecklistItemId}`,
        sourceType: 'CUSTOMER_CUSTOM',
        displayOrder,
        active: true,
        version: 0,
      }),
    ),
  }))
})
afterEach(() => {
  vi.restoreAllMocks()
  window.location.hash = ''
})

it('keeps the original workspace locked before the deposit is paid', async () => {
  missions = []
  invoice = {
    ...invoice,
    status: 'ISSUED',
    paidAmount: 0,
    remainingAmount: 100,
  }
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'APPROVED',
    checklistItems,
  } as OrderDetail)
  const plan = await planningApi.getExecutionPlan('order')
  vi.mocked(planningApi.getExecutionPlan).mockResolvedValue({
    ...plan,
    planStatus: 'DRAFT',
  })
  render(<OrderMissionPlanningSection orderId="order" />)
  expect(
    await screen.findByText(/Đang chờ khách hàng thanh toán đặt cọc/),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: /Thêm mới nhiệm vụ/ }),
  ).not.toBeInTheDocument()
  expect(deliveryApi.managerGetRevisionCaseById).not.toHaveBeenCalled()
})

it('preserves original planning after the deposit without requiring the final balance', async () => {
  invoice = {
    ...invoice,
    status: 'PARTIALLY_PAID',
    paidAmount: 30,
    remainingAmount: 70,
  }
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'APPROVED',
    checklistItems,
  } as OrderDetail)
  const plan = await planningApi.getExecutionPlan('order')
  vi.mocked(planningApi.getExecutionPlan).mockResolvedValue({
    ...plan,
    planStatus: 'DRAFT',
  })
  render(<OrderMissionPlanningSection orderId="order" />)
  expect(
    await screen.findByRole('button', { name: /Thêm mới nhiệm vụ/ }),
  ).toBeEnabled()
  expect(deliveryApi.managerGetRevisionCaseById).not.toHaveBeenCalled()
})

it.each(['IN_PROGRESS', 'COMPLETED'] as const)(
  'opens automatically prepared rework drafts while the Order is %s',
  async (status) => {
    vi.mocked(ordersApi.getOrder).mockResolvedValue({
      id: 'order',
      status,
      checklistItems,
      customer: { fullName: 'Customer' },
    } as OrderDetail)
    vi.mocked(deliveryApi.managerEnsureReworkDrafts).mockImplementation(
      async () => {
        if (!missions.some((mission) => mission.id === 'rework-1')) {
          missions.push({
            ...reworkMission(),
            scheduledStartAt: null,
            scheduledEndAt: null,
          })
          assignments['rework-1'] = ['A', 'B']
        }
      },
    )
    const manual = vi.spyOn(missionsApi, 'createReworkMission')
    const originalCreate = vi.spyOn(missionsApi, 'createMission')
    render(<ReworkPlanningPage orderId="order" caseId="case" />)
    const card = await screen.findByRole('article', { name: 'MS-REWORK' })
    expect(within(card).getByText('Công việc A')).toBeInTheDocument()
    expect(within(card).getByText('Công việc B')).toBeInTheDocument()
    expect(within(card).queryByText('Công việc C')).toBeNull()
    expect(deliveryApi.managerEnsureReworkDrafts).toHaveBeenCalledWith(
      'case',
      expect.any(AbortSignal),
    )
    expect(
      screen.queryByRole('button', { name: /Thêm mới nhiệm vụ/ }),
    ).toBeNull()
    expect(manual).not.toHaveBeenCalled()
    expect(originalCreate).not.toHaveBeenCalled()
  },
)

it('finalizes customer rework then opens the normal mission detail through the shared action', async () => {
  missions.push(reworkMission())
  assignments['rework-1'] = ['A', 'B']
  const finalize = vi
    .spyOn(planningApi, 'finalizeExecutionPlan')
    .mockImplementation(async () => {
      missions[1].status = 'PENDING_CONFIRMATION'
    })
  const confirm = vi.spyOn(missionsApi, 'confirmMissionPlanning')
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: 'MS-REWORK' })
  expect(within(card).getByText('Công việc A')).toBeInTheDocument()
  expect(
    within(card).queryByRole('button', { name: 'Xác nhận' }),
  ).not.toBeInTheDocument()
  expect(screen.queryByRole('tab', { name: 'Giấy phép bay' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Chốt kế hoạch' }))
  const dialog = await screen.findByRole('dialog', { name: 'Chốt kế hoạch?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Chốt kế hoạch' }))
  await waitFor(() => expect(finalize).toHaveBeenCalledWith('order', 4, 'case'))
  const openMission = await screen.findByRole('link', { name: 'Mở nhiệm vụ · MS-REWORK' })
  expect(openMission).toHaveAttribute('href', '#portal/manager/missions/rework-1/detail?tab=plan')
  expect(screen.queryByRole('tab', { name: 'Giấy phép bay' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xác nhận đã được cấp phép' })).not.toBeInTheDocument()
  expect(confirm).not.toHaveBeenCalled()
})

it('reopens finalized customer rework with the shared mission action instead of inline permits', async () => {
  missions.push({ ...reworkMission(), status: 'PENDING_CONFIRMATION' })
  assignments['rework-1'] = ['A', 'B']
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const openMission = await screen.findByRole('link', { name: 'Mở nhiệm vụ · MS-REWORK' })
  expect(openMission).toHaveAttribute('href', '#portal/manager/missions/rework-1/detail?tab=plan')
  expect(screen.queryByRole('tab', { name: 'Giấy phép bay' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xác nhận đã được cấp phép' })).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Chốt kế hoạch' }),
  ).not.toBeInTheDocument()
})

it('cannot finalize while checklist items remain unassigned', async () => {
  missions.push(reworkMission())
  assignments['rework-1'] = ['A']
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  expect(
    await screen.findByRole('button', { name: 'Chốt kế hoạch' }),
  ).toBeDisabled()
  expect(screen.queryByRole('tab', { name: 'Giấy phép bay' })).not.toBeInTheDocument()
})

it('keeps planning open after finalization fails', async () => {
  missions.push(reworkMission())
  assignments['rework-1'] = ['A', 'B']
  vi.spyOn(planningApi, 'finalizeExecutionPlan').mockRejectedValue(
    new Error('Missing crew'),
  )
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Chốt kế hoạch' }))
  const dialog = await screen.findByRole('dialog', { name: 'Chốt kế hoạch?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Chốt kế hoạch' }))
  await waitFor(() =>
    expect(planningApi.finalizeExecutionPlan).toHaveBeenCalledWith(
      'order',
      4,
      'case',
    ),
  )
  expect(screen.queryByRole('tab', { name: 'Giấy phép bay' })).not.toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'MS-REWORK' })).toBeInTheDocument()
})

it('keeps a closed revision case read-only', async () => {
  revisionCase.active = false
  revisionCase.status = 'CLOSED'
  missions.push(reworkMission())
  assignments['rework-1'] = ['A']
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: 'MS-REWORK' })
  expect(
    screen.queryByRole('button', { name: /Thêm mới nhiệm vụ/ }),
  ).not.toBeInTheDocument()
  expect(
    within(card).queryByRole('button', { name: 'Xác nhận' }),
  ).not.toBeInTheDocument()
  expect(screen.getByText(/Yêu cầu chỉnh sửa đã kết thúc/)).toBeInTheDocument()
})

it('edits a planning rework schedule in the shared editor while keeping its checklist scope fixed', async () => {
  missions.push(reworkMission())
  assignments['rework-1'] = ['A', 'B']
  const update = vi
    .spyOn(missionsApi, 'updateMission')
    .mockResolvedValue(missions[1])
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: 'MS-REWORK' })
  fireEvent.click(within(card).getByRole('button', { name: 'Chỉnh sửa' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Chỉnh sửa nhiệm vụ MS-REWORK',
  })
  expect(within(dialog).getAllByRole('checkbox')).toHaveLength(2)
  within(dialog)
    .getAllByRole('checkbox')
    .forEach((checkbox) => expect(checkbox).toBeDisabled())
  expect(
    within(dialog).queryByText('Khoảng thời gian khách yêu cầu'),
  ).not.toBeInTheDocument()
  expect(within(dialog).getByText('Thực hiện lại')).toBeInTheDocument()
  expect(
    within(dialog).getByText(/Thực hiện lại theo phiếu TKT-1/),
  ).toBeInTheDocument()
  expect(within(dialog).getByText('Phạm vi cố định')).toBeInTheDocument()
  expect(
    within(dialog).queryByRole('button', { name: 'Chọn tất cả' }),
  ).not.toBeInTheDocument()
  expect(
    within(dialog).getByText('Xem ảnh và phản hồi trước đó của khách hàng'),
  ).toBeInTheDocument()
  fireEvent.change(within(dialog).getByLabelText('Giờ cất cánh'), {
    target: { value: '2099-11-12T10:00' },
  })
  fireEvent.change(within(dialog).getByLabelText('Giờ kết thúc dự kiến'), {
    target: { value: '2099-11-12T11:00' },
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith('rework-1', {
      scheduledStartAt: new Date('2099-11-12T10:00').toISOString(),
      scheduledEndAt: new Date('2099-11-12T11:00').toISOString(),
    }),
  )
})

it('defaults unscheduled rework weather check date to today instead of the original order date', async () => {
  vi.spyOn(ordersApi, 'getOrder').mockResolvedValue({
    id: 'order',
    status: 'COMPLETED',
    preferredDateFrom: '2099-12-25',
    preferredDateTo: '2099-12-25',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  missions.push({
    ...reworkMission(),
    scheduledStartAt: null,
    scheduledEndAt: null,
  } as unknown as MissionResponse)
  assignments['rework-1'] = ['A', 'B']
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: 'MS-REWORK' })
  fireEvent.click(within(card).getByRole('button', { name: 'Chỉnh sửa' }))
  const dialog = await screen.findByRole('dialog', {
    name: 'Chỉnh sửa nhiệm vụ MS-REWORK',
  })
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const todayLocal = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  expect(within(dialog).getByLabelText('Ngày muốn kiểm tra')).toHaveValue(
    todayLocal,
  )
})

it('does not open a foreign revision case or display the original missions', async () => {
  revisionCase.orderId = 'other-order'
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /Không còn hạng mục đủ điều kiện/,
  )
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  expect(screen.queryByText('MS-ORIGINAL')).not.toBeInTheDocument()
})

function internalRequest(): InspectionCorrection {
  return {
    id: 'correction',
    missionId: 'original',
    version: 2,
    status: 'OPEN',
    reviewToken: 'token',
    requestedBy: 'inspector',
    requestedAt: '2026-11-15T00:00:00Z',
    resolvedAt: null,
    supplementalMissionId: null,
    supplementalMissionCode: null,
    supplementalMissionStatus: null,
    items: [
      {
        executionId: 'execution-A',
        orderChecklistItemId: 'A',
        content: 'Công việc A',
        requestedExecutionVersion: 1,
        reason: 'Ảnh mờ',
        mediaIds: [],
      },
    ],
    events: [],
  }
}
it('opens the automatically created internal draft with its fixed failed checklist scope', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    code: 'ORD-1',
    serviceName: 'Monitoring',
    preferredDate: '2099-11-11',
    preferredTimeName: 'Morning',
    center: null,
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  const correction = internalRequest()
  correction.items.push({ ...correction.items[0], executionId: 'execution-B', orderChecklistItemId: 'B', content: 'Công việc B', reason: 'Đã đạt ở lần kiểm tra lại' })
  vi.spyOn(inspectionCorrectionApi, 'list').mockImplementation(async () =>
    structuredClone([correction]),
  )
  const create = vi
    .mocked(inspectionCorrectionApi.ensureDraft)
    .mockImplementation(async () => {
      const child = {
        ...reworkMission(),
        scheduledStartAt: null,
        scheduledEndAt: null,
        id: 'internal-1',
        missionCode: 'MS-INTERNAL',
        resultRevisionCaseId: null,
        inspectionCorrectionId: 'correction',
        inspectionSourceMissionId: 'original',
      }
      missions.push(child)
      assignments['internal-1'] = ['A']
      correction.supplementalMissionId = 'internal-1'
      correction.supplementalMissionStatus = 'PLANNING'
      return child
    })
  const createRework = vi.spyOn(missionsApi, 'createReworkMission')
  const createOriginal = vi.spyOn(missionsApi, 'createMission')
  render(
    <InternalCorrectionPlanningPage
      orderId="order"
      sourceMissionId="original"
      correctionId="correction"
    />,
  )
  const sidebar = await screen.findByRole('complementary')
  expect(within(sidebar).getByText('Công việc A')).toBeInTheDocument()
  expect(within(sidebar).queryByText('Công việc B')).toBeNull()
  const scopeNotice = screen.getByText('Bổ sung theo yêu cầu nghiệm thu').closest('.ant-alert') as HTMLElement
  expect(within(scopeNotice).getByText('Công việc A')).toBeInTheDocument()
  expect(within(scopeNotice).queryByText('Công việc B')).not.toBeInTheDocument()
  expect(screen.queryByText('MS-ORIGINAL')).toBeNull()
  await screen.findByRole('article', { name: 'MS-INTERNAL' })
  expect(create).toHaveBeenCalledWith(
    'original',
    'correction',
    expect.any(AbortSignal),
  )
  expect(screen.queryByRole('button', { name: /Thêm mới nhiệm vụ/ })).toBeNull()
  expect(createOriginal).not.toHaveBeenCalled()
  expect(createRework).not.toHaveBeenCalled()
  expect(deliveryApi.managerGetRevisionCaseById).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: /Thêm mới nhiệm vụ/ })).toBeNull()
})
it('finalizes internal scope then opens the normal mission detail instead of an inline permit form', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    code: 'ORD-1',
    serviceName: 'Monitoring',
    preferredDate: '2099-11-11',
    preferredTimeName: 'Morning',
    center: null,
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  const correction = {
    ...internalRequest(),
    supplementalMissionId: 'internal-1',
    supplementalMissionStatus: 'PLANNING',
  }
  missions.push({
    ...reworkMission(),
    id: 'internal-1',
    missionCode: 'MS-INTERNAL',
    resultRevisionCaseId: null,
    inspectionCorrectionId: 'correction',
    inspectionSourceMissionId: 'original',
  })
  assignments['internal-1'] = ['A']
  vi.spyOn(inspectionCorrectionApi, 'list').mockImplementation(async () =>
    structuredClone([correction]),
  )
  const finalize = vi
    .spyOn(inspectionCorrectionApi, 'finalize')
    .mockImplementation(async () => {
      missions[1].status = 'PENDING_CONFIRMATION'
      correction.supplementalMissionStatus = 'PENDING_CONFIRMATION'
      return missions[1]
    })
  const finalizeOriginal = vi.spyOn(planningApi, 'finalizeExecutionPlan')
  render(
    <InternalCorrectionPlanningPage
      orderId="order"
      sourceMissionId="original"
      correctionId="correction"
    />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Chốt kế hoạch' }))
  const dialog = await screen.findByRole('dialog', { name: 'Chốt kế hoạch?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Chốt kế hoạch' }))
  await waitFor(() =>
    expect(finalize).toHaveBeenCalledWith(
      'original',
      expect.objectContaining({ id: 'correction' }),
      4,
    ),
  )
  const openMission = await screen.findByRole('link', { name: 'Mở nhiệm vụ · MS-INTERNAL' })
  expect(openMission).toHaveAttribute('href', '#portal/manager/missions/internal-1/detail?tab=plan')
  expect(screen.queryByRole('tab', { name: 'Giấy phép bay' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xác nhận đã được cấp phép' })).not.toBeInTheDocument()
  expect(finalizeOriginal).not.toHaveBeenCalled()
})

it('shows derived Missions with shared cards while keeping edits inside their scoped planning workflow', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  missions.push(reworkMission(), {
    ...reworkMission(),
    id: 'internal',
    missionCode: 'MS-INTERNAL',
    resultRevisionCaseId: null,
    inspectionCorrectionId: 'correction',
    inspectionSourceMissionId: 'original',
  })
  render(<OrderMissionPlanningSection orderId="order" />)
  expect(
    await screen.findByRole('article', { name: 'MS-ORIGINAL' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'MS-REWORK' })).toBeInTheDocument()
  expect(
    screen.getByRole('article', { name: 'MS-INTERNAL' }),
  ).toBeInTheDocument()
  for (const code of ['MS-REWORK', 'MS-INTERNAL']) {
    const card = within(screen.getByRole('article', { name: code }))
    expect(card.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull()
    expect(card.getByText('Giấy phép bay')).toBeInTheDocument()
    expect(
      card.getByRole('link', { name: 'Xem chi tiết nhiệm vụ' }),
    ).toBeInTheDocument()
  }
  const links = screen
    .getAllByRole('link', { name: 'Mở lập kế hoạch' })
    .map((a) => a.getAttribute('href'))
  expect(links).toEqual(
    expect.arrayContaining([
      '#portal/manager/orders/order/rework/case',
      '#portal/manager/orders/order/inspection/original/correction',
    ]),
  )
})
it('allows a replacement plan after an internal supplemental Mission failed', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  missions.push({
    ...reworkMission(),
    id: 'failed-internal',
    status: 'FAILED',
    resultRevisionCaseId: null,
    inspectionCorrectionId: 'correction',
    inspectionSourceMissionId: 'original',
  })
  assignments['failed-internal'] = ['A']
  vi.spyOn(inspectionCorrectionApi, 'list').mockResolvedValue([
    {
      ...internalRequest(),
      supplementalMissionId: 'failed-internal',
      supplementalMissionStatus: 'FAILED',
    },
  ])
  render(
    <InternalCorrectionPlanningPage
      orderId="order"
      sourceMissionId="original"
      correctionId="correction"
    />,
  )
  const recreate = await screen.findByRole('button', {
    name: 'Tạo lại bản nháp',
  })
  expect(recreate).toBeEnabled()
  expect(inspectionCorrectionApi.ensureDraft).not.toHaveBeenCalled()
  fireEvent.click(recreate)
  await waitFor(() =>
    expect(inspectionCorrectionApi.ensureDraft).toHaveBeenCalledWith(
      'original',
      'correction',
      undefined,
      true,
    ),
  )
  expect(
    missions.some(
      (mission) =>
        mission.id === 'failed-internal' && mission.status === 'FAILED',
    ),
  ).toBe(true)
})
it('explains why a resolved internal correction is read-only', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  vi.spyOn(inspectionCorrectionApi, 'list').mockResolvedValue([
    { ...internalRequest(), status: 'RESOLVED' },
  ])
  render(
    <InternalCorrectionPlanningPage
      orderId="order"
      sourceMissionId="original"
      correctionId="correction"
    />,
  )
  expect(
    await screen.findByText(
      'Yêu cầu bổ sung hoặc đơn hàng không còn cho phép lập kế hoạch. Nội dung được hiển thị để tra cứu.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Thêm mới nhiệm vụ/ })).toBeNull()
})

it('uses each derived Mission assignment scope without changing original coverage', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  missions.push(reworkMission())
  assignments['rework-1'] = ['B']
  render(<OrderMissionPlanningSection orderId="order" />)
  const card = within(await screen.findByRole('article', { name: 'MS-REWORK' }))
  expect(card.getByText('Công việc (1)')).toBeInTheDocument()
  expect(card.getByText('Công việc B')).toBeInTheDocument()
  expect(card.queryByText('Công việc A')).toBeNull()
  const main = within(screen.getByRole('article', { name: 'MS-ORIGINAL' }))
  expect(main.getByText('Công việc (3)')).toBeInTheDocument()
  expect(planningApi.getAssignments).toHaveBeenCalledWith(
    'rework-1',
    expect.any(AbortSignal),
  )
})

it('keeps internal correction planning writable when source is a REWORK mission on a COMPLETED order', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'COMPLETED',
    code: 'ORD-1',
    serviceName: 'Monitoring',
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  const sourceRework = {
    ...reworkMission(),
    id: 'source-rework',
    missionCode: 'MS-34099',
    status: 'IN_PROGRESS',
    resultRevisionCaseId: 'case',
  } as unknown as MissionResponse
  const childInternal = {
    ...reworkMission(),
    id: 'internal-1',
    missionCode: 'MS-68575',
    scheduledStartAt: null,
    scheduledEndAt: null,
    resultRevisionCaseId: null,
    inspectionCorrectionId: 'correction',
    inspectionSourceMissionId: 'source-rework',
  } as unknown as MissionResponse
  missions.push(sourceRework, childInternal)
  assignments['internal-1'] = ['A']
  const correction = {
    ...internalRequest(),
    missionId: 'source-rework',
    supplementalMissionId: 'internal-1',
    supplementalMissionStatus: 'PLANNING' as const,
  }
  vi.spyOn(inspectionCorrectionApi, 'list').mockResolvedValue([correction])

  render(
    <InternalCorrectionPlanningPage
      orderId="order"
      sourceMissionId="source-rework"
      correctionId="correction"
    />,
  )

  const card = within(await screen.findByRole('article', { name: 'MS-68575' }))
  expect(
    screen.queryByText(
      'Yêu cầu bổ sung hoặc đơn hàng không còn cho phép lập kế hoạch. Nội dung được hiển thị để tra cứu.',
    ),
  ).not.toBeInTheDocument()
  expect(
    card.getByRole('button', { name: 'Cập nhật lịch' }),
  ).toBeInTheDocument()
  expect(
    card.getByText('Vui lòng cập nhật lịch bay trước khi phân công nhân sự.'),
  ).toBeInTheDocument()
  expect(
    card.getByText('Vui lòng cập nhật lịch bay trước khi phân công thiết bị.'),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Chốt kế hoạch' })).toBeInTheDocument()
})

it('blocks customer rework finalization with less than seven days for the permit', async () => {
  const mission = reworkMission()
  mission.scheduledStartAt = new Date(Date.now() + 3 * 86400000).toISOString()
  mission.scheduledEndAt = new Date(Date.now() + 3 * 86400000 + 3600000).toISOString()
  missions.push(mission)
  assignments['rework-1'] = ['A', 'B']
  const finalize = vi.spyOn(planningApi, 'finalizeExecutionPlan')
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  await screen.findByRole('article', { name: 'MS-REWORK' })
  expect(screen.getByRole('button', { name: 'Chốt kế hoạch' })).toBeDisabled()
  expect(screen.getByText('Vui lòng chọn giờ cất cánh cách thời điểm chốt kế hoạch ít nhất 7 ngày để xin giấy phép bay.')).toBeInTheDocument()
  expect(finalize).not.toHaveBeenCalled()
})

it('blocks inspector supplemental flight finalization inside the permit lead time', async () => {
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order',
    status: 'IN_PROGRESS',
    code: 'ORD-1',
    serviceName: 'Monitoring',
    preferredDate: '2099-11-11',
    preferredTimeName: 'Morning',
    center: null,
    checklistItems,
    customer: { fullName: 'Customer' },
  } as OrderDetail)
  const correction = {
    ...internalRequest(),
    supplementalMissionId: 'internal-1',
    supplementalMissionStatus: 'PLANNING',
  }
  missions.push({
    ...reworkMission(),
    scheduledStartAt: new Date(Date.now() + 6 * 86400000).toISOString(),
    scheduledEndAt: new Date(Date.now() + 6 * 86400000 + 3600000).toISOString(),
    id: 'internal-1',
    missionCode: 'MS-INTERNAL',
    resultRevisionCaseId: null,
    inspectionCorrectionId: 'correction',
    inspectionSourceMissionId: 'original',
  })
  assignments['internal-1'] = ['A']
  vi.spyOn(inspectionCorrectionApi, 'list').mockImplementation(async () =>
    structuredClone([correction]),
  )
  const finalize = vi.spyOn(inspectionCorrectionApi, 'finalize')
  render(<InternalCorrectionPlanningPage orderId="order" sourceMissionId="original" correctionId="correction" />)
  const button = await screen.findByRole('button', { name: 'Chốt kế hoạch' })
  expect(button).toBeDisabled()
  expect(screen.getByText('Vui lòng chọn giờ cất cánh cách thời điểm chốt kế hoạch ít nhất 7 ngày để xin giấy phép bay.')).toBeInTheDocument()
  expect(finalize).not.toHaveBeenCalled()
})

it('excludes duplicate and rejected requests from the original mission assignment workspace', async () => {
  missions = []
  vi.mocked(ordersApi.getOrder).mockResolvedValue({
    id: 'order', status: 'APPROVED', checklistItems: [
      { ...checklistItems[0], content: 'Nội dung được thực hiện', reviewStatus: 'ADDITIONAL' },
      { ...checklistItems[1], content: 'Yêu cầu trùng không phân công', reviewStatus: 'DUPLICATE' },
      { ...checklistItems[2], content: 'Yêu cầu từ chối không phân công', reviewStatus: 'REJECTED' },
    ],
  } as OrderDetail)
  const plan = await planningApi.getExecutionPlan('order')
  vi.mocked(planningApi.getExecutionPlan).mockResolvedValue({ ...plan, planStatus: 'DRAFT', missions: [],
    coverage: { total: 1, covered: 0, uncovered: 1, repeated: 0, coverageReady: false, uncoveredItemIds: ['A'] } })
  render(<OrderMissionPlanningSection orderId="order" />)
  expect(await screen.findByText('Nội dung được thực hiện')).toBeInTheDocument()
  expect(screen.queryByText('Yêu cầu trùng không phân công')).not.toBeInTheDocument()
  expect(screen.queryByText('Yêu cầu từ chối không phân công')).not.toBeInTheDocument()
})


it.each([
  ['customer', 'PLANNING'],
  ['customer', 'PENDING_CONFIRMATION'],
  ['inspector', 'PLANNING'],
  ['inspector', 'PENDING_CONFIRMATION'],
] as const)('uses the shared planning layout for %s in %s without a new-mission action', async (origin, status) => {
  const internal = origin === 'inspector'
  const child = {
    ...reworkMission(),
    status,
    ...(internal ? {
      resultRevisionCaseId: null,
      inspectionCorrectionId: 'correction',
      inspectionSourceMissionId: 'original',
    } : {}),
  }
  missions.push(child)
  assignments[child.id] = internal ? ['A'] : ['A', 'B']
  if (internal) {
    vi.mocked(ordersApi.getOrder).mockResolvedValue({
      id: 'order', status: 'IN_PROGRESS', checklistItems,
      customer: { fullName: 'Customer' },
    } as OrderDetail)
    vi.spyOn(inspectionCorrectionApi, 'list').mockResolvedValue([{
      ...internalRequest(), supplementalMissionId: child.id,
      supplementalMissionStatus: status,
    }])
  }
  render(internal
    ? <InternalCorrectionPlanningPage orderId="order" sourceMissionId="original" correctionId="correction" />
    : <ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: child.missionCode! })
  expect(card).toHaveClass('odm-mission-grid-card')
  expect(card.closest('.odm-unified-mission-list')).not.toBeNull()
  expect(screen.getByRole('heading', { name: 'Nhiệm vụ thực hiện lại' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Thêm mới nhiệm vụ|Tạo lại bản nháp/ })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tải lại kế hoạch' })).toBeInTheDocument()
  expect(card.querySelector('.odm-mcard-title-group .odm-mcard-origin')).not.toBeNull()
  const office = within(card).getByRole('link', {
    name: status === 'PLANNING' ? /Phân công trong Văn phòng 3D/ : /Xem trong Văn phòng 3D/,
  })
  expect(office).toBeInTheDocument()
  if (status === 'PLANNING') {
    expect(within(card).getByRole('button', { name: 'Thêm' })).toBeEnabled()
  } else {
    expect(within(card).queryByRole('button', { name: 'Thêm' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: `Mở nhiệm vụ · ${child.missionCode}` })).toHaveAttribute(
      'href', '#portal/manager/missions/rework-1/detail?tab=plan',
    )
  }
})


it('reopens a completed Customer rework by exact case ID without preparing drafts or reading the active case', async () => {
  revisionCase.active = false
  revisionCase.status = 'CLOSED'
  missions.push({ ...reworkMission(), status: 'COMPLETED' })
  assignments['rework-1'] = ['A', 'B']
  const activeRequest = vi.spyOn(deliveryApi, 'managerGetRevisionCase').mockRejectedValue(new Error('No active request'))
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: 'MS-REWORK' })
  expect(deliveryApi.managerGetRevisionCaseById).toHaveBeenCalledWith('order', 'case', expect.any(AbortSignal))
  expect(activeRequest).not.toHaveBeenCalled()
  expect(deliveryApi.managerEnsureReworkDrafts).not.toHaveBeenCalled()
  expect(within(card).queryByRole('button', { name: 'Thêm' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Chốt kế hoạch' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Mở nhiệm vụ · MS-REWORK' })).toHaveAttribute('href', '#portal/manager/missions/rework-1/detail?tab=plan')
})

it('loads an existing Inspector draft without mutations and keeps realtime reloads read-only', async () => {
  let listener: Parameters<typeof notificationRealtime.subscribeNotificationRefresh>[0] | undefined
  vi.spyOn(notificationRealtime, 'subscribeNotificationRefresh').mockImplementation(callback => {
    listener = callback
    return () => { listener = undefined }
  })
  const child = {
    ...reworkMission(), id: 'internal-1', missionCode: 'MS-INTERNAL',
    resultRevisionCaseId: null, inspectionCorrectionId: 'correction',
    inspectionSourceMissionId: 'original',
  }
  missions.push(child)
  assignments[child.id] = ['A']
  vi.spyOn(inspectionCorrectionApi, 'list').mockResolvedValue([{
    ...internalRequest(), supplementalMissionId: child.id, supplementalMissionStatus: 'PLANNING',
  }])
  render(<InternalCorrectionPlanningPage orderId="order" sourceMissionId="original" correctionId="correction" />)
  const card = await screen.findByRole('article', { name: 'MS-INTERNAL' })
  expect(inspectionCorrectionApi.ensureDraft).not.toHaveBeenCalled()
  const reads = vi.mocked(planningApi.getExecutionPlan).mock.calls.length
  act(() => listener?.())
  await waitFor(() => expect(planningApi.getExecutionPlan).toHaveBeenCalledTimes(reads + 1))
  await waitFor(() => expect(screen.queryByText('Đang tải kế hoạch…')).not.toBeInTheDocument())
  expect(screen.getByRole('article', { name: 'MS-INTERNAL' })).toBe(card)
  expect(inspectionCorrectionApi.ensureDraft).not.toHaveBeenCalled()
})

it('keeps an existing Customer rework plan read-only during initial load and realtime reload', async () => {
  let listener: Parameters<typeof notificationRealtime.subscribeNotificationRefresh>[0] | undefined
  vi.spyOn(notificationRealtime, 'subscribeNotificationRefresh').mockImplementation(callback => {
    listener = callback
    return () => { listener = undefined }
  })
  missions.push(reworkMission())
  assignments['rework-1'] = ['A', 'B']
  revisionCase.items.filter(item => item.strategy === 'REWORK').forEach(item => {
    item.assignedReworkMissionId = 'rework-1'
    item.assignedReworkMissionStatus = 'PLANNING'
  })
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  const card = await screen.findByRole('article', { name: 'MS-REWORK' })
  expect(deliveryApi.managerEnsureReworkDrafts).not.toHaveBeenCalled()
  const reads = vi.mocked(planningApi.getExecutionPlan).mock.calls.length
  act(() => listener?.())
  await waitFor(() => expect(planningApi.getExecutionPlan).toHaveBeenCalledTimes(reads + 1))
  await waitFor(() => expect(screen.queryByText('Đang tải kế hoạch…')).toBeNull())
  expect(screen.getByRole('article', { name: 'MS-REWORK' })).toBe(card)
  expect(deliveryApi.managerEnsureReworkDrafts).not.toHaveBeenCalled()
})

it('fills missing Customer rework scope once and never repeats creation after a realtime reload', async () => {
  let listener: Parameters<typeof notificationRealtime.subscribeNotificationRefresh>[0] | undefined
  vi.spyOn(notificationRealtime, 'subscribeNotificationRefresh').mockImplementation(callback => {
    listener = callback
    return () => { listener = undefined }
  })
  missions.push(reworkMission())
  assignments['rework-1'] = ['A']
  revisionCase.items[0].assignedReworkMissionId = 'rework-1'
  const ensure = vi.mocked(deliveryApi.managerEnsureReworkDrafts).mockImplementation(async () => {
    assignments['rework-1'] = ['A', 'B']
    revisionCase.items[1].assignedReworkMissionId = 'rework-1'
  })
  render(<ReworkPlanningPage orderId="order" caseId="case" />)
  await screen.findByRole('article', { name: 'MS-REWORK' })
  expect(ensure).toHaveBeenCalledTimes(1)
  const reads = vi.mocked(planningApi.getExecutionPlan).mock.calls.length
  act(() => listener?.())
  await waitFor(() => expect(planningApi.getExecutionPlan).toHaveBeenCalledTimes(reads + 1))
  await waitFor(() => expect(screen.queryByText('Đang tải kế hoạch…')).toBeNull())
  expect(ensure).toHaveBeenCalledTimes(1)
  expect(assignments['rework-1']).toEqual(['A', 'B'])
})

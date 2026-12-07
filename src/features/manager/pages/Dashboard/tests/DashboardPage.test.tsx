import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../../../shared/api/httpClient'
import { managerApi } from '../../../api/dashboardApi'
import { missionsApi } from '../../../api/missionsApi'
import type {
  ManagerDashboardData,
  ManagerDashboardResponse,
} from '../../../types/dashboard'
import { DashboardPage } from '../DashboardPage'

vi.mock('../components/MissionDrone3DStage', () => ({ default: () => null }))

const sampleData: ManagerDashboardData = {
  summary: {
    totalOrders: 42,
    totalQuoteValue: 185500000,
    pendingOrderCount: 12,
    pendingAdditionalChecklistCount: 5,
    waitingDepositCount: 4,
    activeMissionCount: 8,
    attentionRequiredCount: 3,
  },
  orderStatusDistribution: [
    { key: 'PENDING', count: 12 },
    { key: 'COMPLETED', count: 30 },
  ],
  serviceDistribution: [
    { serviceId: 'service-1', serviceName: 'Giám sát công trình', count: 18 },
  ],
  additionalServiceDistribution: [
    { key: 'NEEDS_MANAGER_REVIEW', count: 5 },
    { key: 'ADJUSTED_AND_APPROVED', count: 2 },
  ],
  priceAdjustmentSummary: { approvedAtSystemPrice: 6, adjustedByManager: 2 },
  missionStatusDistribution: [
    { key: 'SCHEDULED', count: 4 },
    { key: 'COMPLETED', count: 12 },
  ],
  missionTrend: [
    { periodStart: '2026-10-22', completed: 3, failed: 1, incomplete: 2 },
  ],
  orderTrend: [],
  actionItems: [
    {
      id: 'checklist-1',
      type: 'ADDITIONAL_CHECKLIST_PRICING',
      priority: 'MEDIUM',
      orderId: 'order-1',
      orderCode: 'ORD-2026-00124',
      missionId: null,
      checklistItemId: 'item-1',
      title: 'Dịch vụ bổ sung chờ duyệt giá',
      description: 'Kiểm tra mái phía sau',
      status: 'NEEDS_MANAGER_REVIEW',
      systemCalculatedAmount: 800000,
      createdAt: '2026-10-22T02:00:00Z',
      actionType: 'REVIEW_PRICING',
    },
  ],
  recentOrders: [
    {
      orderId: 'order-1',
      orderCode: 'ORD-2026-00124',
      customerName: 'Nguyễn A',
      serviceName: 'Giám sát công trình',
      createdAt: '2026-10-22T01:00:00Z',
      status: 'PENDING',
      additionalChecklistCount: 2,
      pendingAdditionalChecklistCount: 1,
      pricingState: 'NEEDS_MANAGER_REVIEW',
    },
  ],
  pricingPipeline: {
    pricingReviewCount: 5,
    quoteReadyCount: 3,
    waitingCustomerCount: 7,
    waitingDepositCount: 4,
    depositPaidCount: 9,
  },
  missionOverview: {
    scheduledCount: 4,
    readyCount: 2,
    inFlightCount: 1,
    returningCount: 1,
    completedTodayCount: 3,
    issueCount: 1,
  },
  activeMissions: [
    {
      missionId: 'mission-1',
      missionCode: 'MIS-001',
      orderId: 'order-1',
      orderCode: 'ORD-2026-00124',
      operatorName: null,
      droneName: null,
      status: 'SCHEDULED',
      scheduledStartAt: '2026-10-22T05:00:00Z',
      attentionRequired: true,
    },
  ],
  recentActivities: [
    {
      id: 'activity-1',
      type: 'PAYMENT_SUCCESS',
      orderId: 'order-1',
      orderCode: 'ORD-2026-00124',
      missionId: null,
      description: 'Đặt cọc cho ORD-2026-00124 đã thành công',
      occurredAt: '2026-10-22T03:00:00Z',
    },
  ],
  generatedAt: '2026-10-22T03:30:00Z',
}

beforeEach(() =>
  vi.spyOn(missionsApi, 'listMissions').mockResolvedValue({ items: [] }),
)
afterEach(() => vi.restoreAllMocks())

describe('DashboardPage', () => {
  it('shows loading before rendering backend data', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue(sampleData)
    render(<DashboardPage />)
    expect(screen.getByText('Đang tải bảng điều khiển…')).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Tổng quan điều hành' }),
    ).toBeInTheDocument()
  })

  it('keeps four KPI tiles and counts orders separately from missions', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue({
      ...sampleData,
      summary: { ...sampleData.summary, pendingOrderCount: 2 },
      orderStatusDistribution: [
        { key: 'COMPLETED', count: 3 },
        { key: 'UNDER_REVIEW', count: 2 },
      ],
      missionTrend: [
        { periodStart: '2026-12-04', completed: 5, failed: 0, incomplete: 0 },
      ],
    })
    render(<DashboardPage />)
    await screen.findByRole('link', { name: 'Đơn đã hoàn thành: 3' })
    expect(
      screen.getByRole('link', { name: 'Chờ duyệt: 2' }),
    ).toBeInTheDocument()
    expect(document.querySelectorAll('.mgr-dash-kpi')).toHaveLength(4)
    expect(screen.queryByText('Sẵn sàng báo giá')).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Đơn đã hoàn thành: 3' }),
    ).toHaveAttribute('href', '#portal/manager/orders')
  })

  it('renders both order charts in the operations tab', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue(sampleData)
    render(<DashboardPage />)
    await screen.findByRole('heading', { name: 'Trạng thái đơn' })
    expect(
      screen.getByRole('heading', { name: 'Trạng thái đơn hàng theo ngày' }),
    ).toBeInTheDocument()
    expect(
      document.querySelector('.mgr-dashboard-overview-charts')?.children,
    ).toHaveLength(2)
  })

  it('reloads the selected period and switches daily/weekly titles', async () => {
    const api = vi
      .spyOn(managerApi, 'getDashboard')
      .mockResolvedValue(sampleData)
    render(<DashboardPage />)
    await screen.findByRole('heading', { name: 'Trạng thái đơn' })
    expect(api).toHaveBeenCalledWith('30D', expect.any(AbortSignal))
    fireEvent.click(screen.getByRole('button', { name: '7 ngày' }))
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('7D', expect.any(AbortSignal)),
    )
    await screen.findByRole('heading', {
      name: 'Trạng thái đơn hàng theo ngày',
    })
    fireEvent.click(screen.getByRole('button', { name: '90 ngày' }))
    await screen.findByRole('heading', {
      name: 'Trạng thái đơn hàng theo tuần',
    })
    expect(api).toHaveBeenCalledWith('90D', expect.any(AbortSignal))
  })

  it('refreshes current workload after returning from another tab', async () => {
    const api = vi
      .spyOn(managerApi, 'getDashboard')
      .mockResolvedValue(sampleData)
    render(<DashboardPage />)
    await screen.findByRole('heading', { name: 'Tổng quan điều hành' })
    fireEvent(window, new Event('focus'))
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2))
  })

  it('does not hide ready quotation actions from the work queue', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue({
      ...sampleData,
      actionItems: [
        {
          ...sampleData.actionItems[0],
          type: 'QUOTE_READY',
          title: 'Báo giá sẵn sàng tạo',
        },
      ],
    })
    render(<DashboardPage />)
    expect(await screen.findByText('Báo giá sẵn sàng tạo')).toBeInTheDocument()
  })

  it('distinguishes missing data from real zero workload', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue({
      pricingPipeline: {
        pricingReviewCount: 0,
        quoteReadyCount: 0,
        waitingCustomerCount: 0,
        waitingDepositCount: 0,
        depositPaidCount: 0,
      },
    } satisfies ManagerDashboardResponse)
    render(<DashboardPage />)
    await screen.findByRole('link', { name: 'Chờ duyệt: Chưa có dữ liệu' })
    expect(
      screen.getByRole('link', { name: 'Chờ đặt cọc: 0' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Đơn đã hoàn thành: Chưa có dữ liệu' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Chưa tải được danh sách việc cần làm.'),
    ).toBeInTheDocument()
  })

  it('opens order data and pricing in their dedicated tab', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue({
      ...sampleData,
      recentOrders: [{ ...sampleData.recentOrders[0], status: 'UNDER_REVIEW' }],
    })
    render(<DashboardPage />)
    await screen.findByRole('heading', { name: 'Tổng quan điều hành' })
    fireEvent.click(screen.getByRole('tab', { name: 'Đơn hàng & báo giá' }))
    expect(
      await screen.findByRole('link', { name: 'ORD-2026-00124' }),
    ).toHaveAttribute('href', '#portal/manager/orders/order-1')
    expect(screen.getByText('Đang duyệt')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Tiến trình báo giá' }),
    ).toBeInTheDocument()
  })

  it('opens recorded activity in the activity tab', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue(sampleData)
    render(<DashboardPage />)
    await screen.findByRole('heading', { name: 'Tổng quan điều hành' })
    fireEvent.click(screen.getByRole('tab', { name: 'Hoạt động gần đây' }))
    expect(
      await screen.findByText('Đặt cọc cho ORD-2026-00124 đã thành công'),
    ).toBeInTheDocument()
  })

  it('shows zero workload instead of inventing active missions', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue({
      ...sampleData,
      activeMissions: [],
      actionItems: [],
    })
    render(<DashboardPage />)
    expect(
      await screen.findByText('Đã xử lý hết công việc.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Chưa có nhiệm vụ đang chạy'),
    ).toBeInTheDocument()
  })

  it('makes priority previews expandable without changing the backend counts', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue({
      ...sampleData,
      actionItems: Array.from({ length: 8 }, (_, i) => ({
        ...sampleData.actionItems[0],
        id: `a-${i}`,
        title: `Việc ${i}`,
      })),
    })
    render(<DashboardPage />)
    await screen.findByText('Việc 0')
    expect(
      document.querySelectorAll('.mgr-action-card .mgr-dash-row'),
    ).toHaveLength(6)
    fireEvent.click(
      screen.getByRole('button', { name: 'Xem tất cả 2 việc còn lại' }),
    )
    expect(
      document.querySelectorAll('.mgr-action-card .mgr-dash-row'),
    ).toHaveLength(8)
  })

  it('shows true active mission totals when the preview is limited', async () => {
    vi.spyOn(managerApi, 'getDashboard').mockResolvedValue(sampleData)
    render(<DashboardPage />)
    expect(
      await screen.findByText('Hiển thị 1/8 nhiệm vụ đang xử lý.'),
    ).toBeInTheDocument()
  })

  it('supports retry after an API failure', async () => {
    const api = vi
      .spyOn(managerApi, 'getDashboard')
      .mockRejectedValueOnce(
        new ApiError('Lỗi', {
          status: 500,
          method: 'GET',
          path: '/api/manager/dashboard',
        }),
      )
      .mockResolvedValueOnce(sampleData)
    render(<DashboardPage />)
    await screen.findByText('Không thể tải dữ liệu bảng điều khiển.')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await screen.findByRole('heading', { name: 'Tổng quan điều hành' })
    expect(api).toHaveBeenCalledTimes(2)
  })
})

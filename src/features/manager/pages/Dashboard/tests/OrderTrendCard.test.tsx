import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { OrderTrendCard } from '../components/AnalyticsCharts'
import { normalizeDashboard } from '../dashboardHelpers'

vi.mock('../components/charts/StackedBarChart', () => ({
  StackedBarChart: (props: unknown) => (
    <div data-testid="order-chart">{JSON.stringify(props)}</div>
  ),
}))

describe('OrderTrendCard', () => {
  it('shows three completed and two incomplete orders even when five missions are completed', () => {
    const data = normalizeDashboard({
      missionTrend: [
        { periodStart: '2026-12-04', completed: 5, failed: 0, incomplete: 0 },
      ],
      orderTrend: [
        {
          periodStart: '2026-12-04',
          completed: 3,
          incomplete: 2,
          rejected: 0,
          cancelled: 0,
        },
      ],
    })
    render(<OrderTrendCard data={data} available />)
    expect(
      screen.getByText(/5 đơn hàng\. Trạng thái hiện tại theo ngày tạo/),
    ).toBeInTheDocument()
    const chart = JSON.parse(
      screen.getByTestId('order-chart').textContent ?? '{}',
    )
    expect(chart.data).toEqual([
      {
        label: '04-12',
        completed: 3,
        incomplete: 2,
        rejected: 0,
        cancelled: 0,
        failed: 0,
      },
    ])
    expect(
      chart.dataKeys.map((series: { label: string }) => series.label),
    ).toEqual(['Hoàn thành', 'Chưa hoàn thành', 'Từ chối', 'Đã hủy'])
  })

  it('retains pending orders in weekly aggregation', () => {
    const data = normalizeDashboard({
      orderTrend: [
        {
          periodStart: '2026-11-30',
          completed: 0,
          incomplete: 4,
          rejected: 0,
          cancelled: 0,
        },
      ],
    })
    render(<OrderTrendCard data={data} available range="90D" />)
    expect(
      screen.getByRole('heading', { name: 'Trạng thái đơn hàng theo tuần' }),
    ).toBeInTheDocument()
    expect(
      JSON.parse(screen.getByTestId('order-chart').textContent ?? '{}').data[0]
        .incomplete,
    ).toBe(4)
  })
})

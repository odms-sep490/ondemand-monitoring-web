import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { KpiRow } from '../components/KpiRow'
import { normalizeDashboard } from '../dashboardHelpers'

const availability = {
  pendingReview: true,
  waitingDeposit: true,
  activeMissions: true,
  completed: true,
}

describe('manager dashboard KPI units', () => {
  it('counts completed orders without counting missions or checklist items', () => {
    const data = normalizeDashboard({
      summary: { pendingOrderCount: 2 },
      orderStatusDistribution: [
        { key: 'COMPLETED', count: 3 },
        { key: 'UNDER_REVIEW', count: 2 },
      ],
      missionTrend: [
        { periodStart: '2026-12-04', completed: 5, failed: 0, incomplete: 0 },
      ],
      pricingPipeline: { pricingReviewCount: 2, quoteReadyCount: 0 },
    })
    render(<KpiRow data={data} availability={availability} />)
    expect(
      screen.getByRole('link', { name: 'Chờ duyệt: 2' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByText('Sẵn sàng báo giá')).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Đơn đã hoàn thành: 3' }),
    ).toHaveAttribute('href', '#portal/manager/orders')
    expect(
      screen.queryByRole('link', { name: 'Đơn đã hoàn thành: 5' }),
    ).not.toBeInTheDocument()
  })

  it('keeps quotation readiness out of the KPI row even when orders are ready', () => {
    const data = normalizeDashboard({
      pricingPipeline: { pricingReviewCount: 7, quoteReadyCount: 1 },
    })
    render(<KpiRow data={data} availability={availability} />)
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByText('Sẵn sàng báo giá')).not.toBeInTheDocument()
  })
})

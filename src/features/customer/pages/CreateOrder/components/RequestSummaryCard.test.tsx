import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { RequestSummaryCard } from './RequestSummaryCard'

describe('RequestSummaryCard', () => {
  it('presents the request title as labelled content and only links to earlier steps', () => {
    const onEdit = vi.fn()
    render(
      <RequestSummaryCard
        form={{
          ...createDefaultForm(),
          address: 'Cần Đước, Tây Ninh',
          serviceId: 'service-1',
        }}
        service={{
          id: 'service-1',
          name: 'Giám sát công trình',
          defaultPrice: 3_500_000,
        }}
        mediaTotals={{ images: 70, videos: 5 }}
        checklistCounts={{
          total: 6,
          packageSelected: 6,
          packageTotal: 6,
          additional: 0,
        }}
        onEdit={onEdit}
      />,
    )

    expect(
      screen.getByRole('button', { name: 'Sửa: Dịch vụ' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Sửa: Kết quả' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Sửa: Nhận kết quả' }),
    ).not.toBeInTheDocument()

    const labels = screen.getAllByRole('term').map((node) => node.textContent)
    expect(labels.indexOf('Khu vực')).toBeLessThan(labels.indexOf('Ngày bay mong muốn'))
  })

  it('keeps delivery choices out of the read-only review summary', () => {
    render(
      <RequestSummaryCard
        variant="review"
        form={{
          ...createDefaultForm(),
          address: 'Cần Đước, Tây Ninh',
          dataRetentionDays: 30,
        }}
        service={{
          id: 'service-1',
          name: 'Giám sát công trình',
          defaultPrice: 3_500_000,
        }}
        deliverable={{
          id: 'deliverable-1',
          serviceId: 'service-1',
          deliverableTypeId: 'photo-video',
          deliverableTypeName: 'Ảnh và video',
        }}
        mediaTotals={{ images: 70, videos: 5 }}
        checklistCounts={{
          total: 6,
          packageSelected: 6,
          packageTotal: 6,
          additional: 0,
        }}
      />,
    )

    expect(screen.queryByText('Nhận kết quả')).not.toBeInTheDocument()
    expect(screen.queryByText('Báo cáo PDF')).not.toBeInTheDocument()
    expect(screen.queryByText('Tải về')).not.toBeInTheDocument()
    expect(
      screen.queryByText('70 ảnh · Theo checklist'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Sửa: Bàn giao' }),
    ).not.toBeInTheDocument()
  })

  it('shows dates and time as separate labelled values in the review', () => {
    render(
      <RequestSummaryCard
        variant="review"
        form={{
          ...createDefaultForm(),
          preferredDateFrom: '2026-12-15',
          preferredDateTo: '2026-12-18',
          preferredTimeId: 'CUSTOM:11:10-19:10',
        }}
        time={{ id: 'CUSTOM:11:10-19:10', name: '11:10–19:10', startTime: '11:10', endTime: '19:10' }}
      />,
    )
    expect(screen.getByLabelText(/Ngày bay mong muốn: 15\/12\/2026 → 18\/12\/2026\. Khung giờ: 11:10–19:10/)).toBeInTheDocument()
  })
})

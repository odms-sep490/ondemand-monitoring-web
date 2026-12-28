import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '../../../../shared/i18n'
import { QuoteSection } from '../components/QuoteSection'
import type { CustomerQuote } from '../../types'
const quote: CustomerQuote = {
  id: 'q',
  orderId: 'o',
  version: 1,
  status: 'APPROVED',
  estimatedBaseAmount: 0,
  approvedAdditionalServiceAmount: 0,
  finalOrderAmount: 0,
  pricingFinalized: true,
  approvedAt: null,
  acceptedAt: null,
  items: [],
}
describe('quote acceptance guidance', () => {
  beforeEach(() => setLanguage('vi'))
  it('does not warn for valid empty catalog snapshots or infer custom work from absent snapshots', () => {
    const view = render(
      <QuoteSection
        quote={{
          ...quote,
          checklistGuidanceSnapshot: { schemaVersion: 1, items: [] },
        }}
        legalReady
        invoice={null}
        busy={false}
        legalStatus="APPROVED"
        accept={async () => {}}
      />,
    )
    expect(screen.queryByText('Hướng dẫn thực hiện hạng mục')).toBeNull()
    expect(screen.queryByText(/Báo giá chưa có hướng dẫn/)).toBeNull()
    view.rerender(
      <QuoteSection
        quote={quote}
        legalReady
        invoice={null}
        busy={false}
        legalStatus="APPROVED"
        accept={async () => {}}
      />,
    )
    expect(screen.queryByText('Hướng dẫn thực hiện hạng mục')).toBeNull()
  })

  it('shows every section of the quote snapshot alongside acceptance', () => {
    render(
      <QuoteSection
        quote={{
          ...quote,
          checklistGuidanceSnapshot: {
            schemaVersion: 1,
            items: [
              {
                itemId: 'i',
                checklistRevision: 2,
                guidanceVersion: 3,
                description: 'Frozen scope',
                executionSteps: ['Frozen steps'],
                inputRequirements: ['Frozen inputs'],
                expectedOutputs: ['Frozen outputs'],
              },
            ],
          },
        }}
        legalReady
        invoice={null}
        busy={false}
        legalStatus="APPROVED"
        accept={async () => {}}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Hướng dẫn thực hiện hạng mục' })).toBeInTheDocument()
    // Collapsed by default so the quote summary stays compact until expanded
    expect(screen.queryByRole('heading', { name: 'Nội dung sẽ thực hiện' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Xem hướng dẫn/i }))
    for (const label of ['Nội dung sẽ thực hiện', 'Cách thực hiện', 'Thông tin cần cung cấp', 'Kết quả bạn sẽ nhận']) {
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByText('Hướng dẫn thuộc báo giá này')).toBeNull()
    expect(screen.queryByText('Chi tiết thực hiện')).toBeNull()
    act(() => setLanguage('en'))
    expect(screen.getByRole('heading', { name: 'Task execution guidance' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What you will receive' })).toBeInTheDocument()
    for (const text of [
      'Frozen scope',
      'Frozen steps',
      'Frozen inputs',
      'Frozen outputs',
    ])
      expect(screen.getByText(text)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Accept quote' }),
    ).toBeInTheDocument()
  })
  it('shows frozen duplicate targets and rejection reasons even without custom guidance', () => {
    render(<QuoteSection quote={{ ...quote, checklistGuidanceSnapshot: { schemaVersion: 1, items: [], reviews: [
      { itemId: 'dup', content: 'Yêu cầu trùng', status: 'DUPLICATE', managerNote: 'Đã bao gồm', duplicateOfItemId: 'base', duplicateOfItemContent: 'Chụp mặt ngoài' },
      { itemId: 'reject', content: 'Yêu cầu từ chối', status: 'REJECTED', managerNote: 'Ngoài phạm vi hỗ trợ', duplicateOfItemId: null, duplicateOfItemContent: null },
    ] } }} legalReady invoice={null} busy={false} legalStatus="APPROVED" accept={async () => {}} />)
    expect(screen.getByText('Chụp mặt ngoài')).toBeInTheDocument()
    expect(screen.getByText(/Ngoài phạm vi hỗ trợ/)).toBeInTheDocument()
    expect(screen.getAllByText('Không tính phí')).toHaveLength(2)
    act(() => setLanguage('en'))
    expect(screen.getByText('Duplicate of')).toBeInTheDocument()
    expect(screen.getAllByText('No separate assignment')).toHaveLength(2)
  })
  it('renders accepted legacy quotes with a missing-guidance notice in both languages', () => {
    render(
      <QuoteSection
        quote={{ ...quote, status: 'ACCEPTED_BY_CUSTOMER' }}
        legalReady
        invoice={null}
        busy={false}
        legalStatus="APPROVED"
        accept={async () => {}}
      />,
    )
    expect(screen.getByText('Chưa có hướng dẫn chi tiết')).toBeInTheDocument()
    act(() => setLanguage('en'))
    expect(
      screen.getByText('No detailed guidance available'),
    ).toBeInTheDocument()
  })

  it('groups item guidance under its monitoring object and strips legacy suffixes', () => {
    render(
      <QuoteSection
        quote={{
          ...quote,
          items: [
            {
              id: 'l1',
              orderChecklistItemId: 'i1',
              type: 'CHECKLIST',
              description: 'Chụp tổng quan · Checklist ngoài danh mục',
              quantity: 1,
              unitPrice: 280000,
              amount: 280000,
              displayOrder: 0,
              objectId: 'obj-1',
              objectName: 'Sân thể thao',
            },
            {
              id: 'l2',
              orderChecklistItemId: 'i2',
              type: 'CHECKLIST',
              description: 'Ghi nhận toàn cảnh · Checklist ngoài danh mục',
              quantity: 1,
              unitPrice: 200000,
              amount: 200000,
              displayOrder: 1,
              objectId: 'obj-2',
              objectName: 'Khu văn phòng',
            },
          ],
          checklistGuidanceSnapshot: {
            schemaVersion: 1,
            items: [
              {
                itemId: 'i1',
                checklistRevision: 1,
                guidanceVersion: 1,
                description: 'Chụp 4 góc sân',
                executionSteps: ['Bay 30m'],
                inputRequirements: [],
                expectedOutputs: [],
              },
              {
                itemId: 'i2',
                checklistRevision: 1,
                guidanceVersion: 1,
                description: 'Bao quát mái',
                executionSteps: ['Bay 40m'],
                inputRequirements: [],
                expectedOutputs: [],
              },
            ],
          },
        }}
        legalReady
        invoice={null}
        busy={false}
        legalStatus="APPROVED"
        accept={async () => {}}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Xem hướng dẫn/i }))
    expect(screen.getByText('Chi tiết báo giá')).toBeInTheDocument()
    expect(screen.queryByText('v1')).toBeNull()
    expect(screen.getByRole('region', { name: 'Sân thể thao' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Khu văn phòng' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Chụp tổng quan' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ghi nhận toàn cảnh' })).toBeInTheDocument()
    expect(screen.queryByText(/Checklist ngoài danh mục/)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QuoteBreakdown } from './QuoteBreakdown'

describe('QuoteBreakdown', () => {
  it('shows the Base Checklist formula alongside the Manager system amount', () => {
    render(
      <QuoteBreakdown
        checklistItems={[]}
        items={[
          {
            category: 'CHECKLIST',
            description: 'Roof inspection · 200000 × (150 / 100) = 300000 VNĐ',
            amount: 300_000,
            orderChecklistItemId: 'item-1',
          },
        ]}
      />,
    )

    expect(screen.getByText(/200000 × \(150 \/ 100\) = 300000 VNĐ/)).toBeInTheDocument()
    expect(screen.getAllByText(/300\.000\s*₫/).length).toBeGreaterThan(0)
  })
})

describe('QuoteBreakdown item-based lines', () => {
  it('groups lines with a null checklist id by item and labels the new types without crashing', () => {
    render(
      <QuoteBreakdown
        checklistItems={[]}
        items={[
          { category: 'DEPLOYMENT', description: 'Phí triển khai', amount: 500_000, orderChecklistItemId: null },
          { category: 'ITEM_BASE', description: 'Hạng mục #1 · Giá cơ bản: Mái nhà', amount: 200_000, orderChecklistItemId: null },
          { category: 'DIFFICULTY', description: 'Hạng mục #1 · Phụ phí độ khó: Khó', amount: 100_000 },
          { category: 'MEDIA', description: 'Hạng mục #2 · Ảnh chụp — 5 ảnh', amount: 50_000, orderChecklistItemId: null },
        ]}
      />,
    )
    const groups = screen.getAllByTestId('breakdown-item-group')
    expect(groups).toHaveLength(2)
    expect(screen.getByText('Hạng mục #1')).toBeInTheDocument()
    expect(screen.getByText('Hạng mục #2')).toBeInTheDocument()
    expect(screen.getByText('Giá cơ bản hạng mục')).toBeInTheDocument()
    expect(screen.getByText('Phụ phí độ khó')).toBeInTheDocument()
    expect(screen.getByText('Phí triển khai', { selector: 'em' })).toBeInTheDocument()
    expect(screen.getAllByText(/300\.000\s*₫/).length).toBeGreaterThan(0)
  })
})

import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QuoteLines } from './QuoteLines'
import type { CustomerQuote } from '../../types'

const line = (over: Partial<CustomerQuote['items'][number]>) =>
  ({
    id: 'l',
    orderChecklistItemId: null,
    type: 'DEPLOYMENT',
    description: 'Phí triển khai',
    quantity: 1,
    unitPrice: 0,
    amount: 0,
    displayOrder: 0,
    ...over,
  }) as CustomerQuote['items'][number]

describe('QuoteLines item-based quotes', () => {
  it('renders null-checklist item lines grouped per item with type labels', () => {
    render(
      <QuoteLines
        items={[
          line({ id: '1', amount: 500_000 }),
          line({ id: '2', type: 'ITEM_BASE', description: 'Hạng mục #1 · Giá cơ bản: Mái nhà', amount: 200_000 }),
          line({ id: '3', type: 'DIFFICULTY', description: 'Hạng mục #1 · Phụ phí độ khó: Khó', amount: 100_000 }),
        ]}
      />,
    )
    expect(screen.getByText('Hạng mục #1')).toBeInTheDocument()
    expect(screen.getByText('Giá cơ bản hạng mục')).toBeInTheDocument()
    expect(screen.getByText('Phụ phí độ khó')).toBeInTheDocument()
    expect(screen.getByText('Phí triển khai')).toBeInTheDocument()
  })
})

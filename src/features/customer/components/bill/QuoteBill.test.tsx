import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../shared/i18n'
import type { ItemPricingBreakdown } from '../../api/itemPricingApi'
import { QuoteBill } from './QuoteBill'

beforeEach(() => setLanguage('vi'))
afterEach(() => act(() => setLanguage('vi')))

// Fixture figures only.
const breakdown: ItemPricingBreakdown = {
  configVersion: 4,
  currency: 'VND',
  lines: [
    { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', spec: 'Một lần mỗi đơn', quantity: 1, unit: 'lần', unitPrice: 111000, amount: 111000, level: 'ORDER', itemIndex: null },
    { code: 'PHOTOS', labelVi: 'Ảnh chụp', labelEn: 'Photos', spec: '2 ảnh', quantity: 2, unit: 'ảnh', unitPrice: 7000, amount: 14000, level: 'ITEM', itemIndex: 1 },
  ],
  orderLevelSubtotal: 111000,
  itemSubtotals: [{ itemIndex: 1, subtotal: 14000 }],
  subtotalBeforeVat: 125000,
  vatConfirmed: false,
  vatNoteVi: 'VAT chưa xác nhận.',
  vatNoteEn: 'VAT not confirmed.',
}

const items = [
  { id: 'i1', name: 'Mái kho', photoCount: 2, clips: [{ seconds: 30, description: 'Quay toàn cảnh mái' }] },
]

describe('QuoteBill', () => {
  it('renders header facts, grouped lines, the total, deliverables and the no-hidden-cost notes', () => {
    render(
      <QuoteBill
        breakdown={breakdown}
        itemIds={['i1']}
        items={items}
        meta={[{ label: 'Địa điểm', value: 'Kho A' }]}
        reference="REQ-1"
      />,
    )
    expect(screen.getByRole('heading', { name: 'Hoá đơn tạm tính' })).toBeTruthy()
    expect(screen.getByText('Phiên bản 4')).toBeTruthy()
    expect(screen.getByText('REQ-1')).toBeTruthy()
    expect(screen.getByText('Kho A')).toBeTruthy()
    expect(screen.getByText('Chi phí chung của đơn (tính 1 lần)')).toBeTruthy()
    expect(screen.getByText('Phí triển khai')).toBeTruthy()
    expect(screen.getByText(/1\. Mái kho/)).toBeTruthy()
    expect(screen.getByText(/125\.000/)).toBeTruthy()
    expect(screen.getByText(/Quay toàn cảnh mái/)).toBeTruthy()
    expect(screen.getByText(/Không có chi phí ẩn/)).toBeTruthy()
    expect(screen.getByText('Chưa xác nhận')).toBeTruthy()
  })

  it('hides the total and warns when the figures are stale', () => {
    render(<QuoteBill breakdown={breakdown} itemIds={['i1']} items={items} meta={[]} stale />)
    expect(screen.getByRole('status').textContent).toMatch(/đang được tính lại/)
    expect(screen.queryByText(/125\.000/)).toBeNull()
  })

  it('prints from both the print and PDF buttons', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(<QuoteBill breakdown={breakdown} itemIds={['i1']} items={items} meta={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /In hoá đơn/ }))
    fireEvent.click(screen.getByRole('button', { name: /Tải PDF/ }))
    expect(print).toHaveBeenCalledTimes(2)
    print.mockRestore()
  })

  it('switches to English', () => {
    act(() => setLanguage('en'))
    render(<QuoteBill breakdown={breakdown} itemIds={['i1']} items={items} meta={[]} />)
    expect(screen.getByRole('heading', { name: 'Estimated invoice' })).toBeTruthy()
    expect(screen.getByText('Deployment fee')).toBeTruthy()
  })
})

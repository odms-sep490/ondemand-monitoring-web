import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { setLanguage } from '../../shared/i18n'
import { QuoteCard } from './QuoteCard'
import type { SupplementaryQuote } from './types'

const quote = {
  id: 'q', orderId: 'o', number: 1, status: 'SENT', changeCategory: 'CUSTOMER_REQUEST', billable: true,
  reason: 'Thêm clip', rejectReason: null, createdByRole: 'MANAGER', total: 1, currency: 'VND',
  lines: [
    { code: 'CLIPS_EXTRA', labelVi: 'Clip thêm', labelEn: 'Extra clips', spec: '30 giây', specEn: '30 seconds', quantity: 1, unit: 'clip', unitPrice: 1, amount: 1, level: 'ITEM', itemIndex: 1 },
  ],
  items: [
    { position: 1, kind: 'ITEM_INCREMENT', newItem: null, difficultyCode: null, difficultyReason: null, targetItemId: 'a', addPhotoCount: 0, addClipSeconds: [30], addClips: [{ seconds: 30, description: 'quay toàn cảnh mái' }], amount: 1 },
  ],
  paymentStatus: null, awaitingPayment: false, applied: false, createdAt: '2026-12-01T00:00:00Z', sentAt: null,
} as SupplementaryQuote

beforeEach(() => setLanguage('vi'))

describe('QuoteCard', () => {
  it('shows what the added clips should film', () => {
    render(<QuoteCard quote={quote} itemNames={{ a: 'Mái kho' }} viewer="customer" />)
    expect(screen.getByText('Clip 1 (30 giây): quay toàn cảnh mái')).toBeInTheDocument()
    expect(screen.getByText('30 giây')).toBeInTheDocument()
  })

  it('uses the English spec in English', () => {
    setLanguage('en')
    render(<QuoteCard quote={quote} itemNames={{ a: 'Mái kho' }} viewer="customer" />)
    expect(screen.getByText('30 seconds')).toBeInTheDocument()
    expect(screen.getByText('Clip 1 (30 s): quay toàn cảnh mái')).toBeInTheDocument()
  })
})

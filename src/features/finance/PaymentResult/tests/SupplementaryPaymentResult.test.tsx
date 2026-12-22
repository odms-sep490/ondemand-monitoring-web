import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Payment } from '../../types'
import { PaymentResultCard } from '../components/PaymentResultCard'

const payment = (status: Payment['status']) =>
  ({ type: 'SUPPLEMENTARY', status, amount: 90_000, transactionReference: '123', paidAt: null }) as Payment

const show = (status: Payment['status']) =>
  render(
    <PaymentResultCard
      success={status === 'SUCCESS'}
      cancelled={false}
      checking={false}
      payment={payment(status)}
      error={null}
      check={vi.fn()}
      retryPayment={vi.fn()}
    />,
  )

describe('supplementary payment result', () => {
  it('describes a successful supplementary payment', () => {
    show('SUCCESS')
    expect(screen.getByText(/báo giá bổ sung đã được ghi nhận/)).toBeInTheDocument()
  })

  it('sends a failed one back to the order instead of the invoice retry', () => {
    show('FAILED')
    expect(screen.getByText(/ở báo giá bổ sung/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thử thanh toán lại' })).not.toBeInTheDocument()
  })
})

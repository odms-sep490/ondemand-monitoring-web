import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Payment } from '../../types'
import { supplementaryApi } from '../../../supplementary/api'
import { financeApi } from '../../api'
import { PaymentResultCard } from '../components/PaymentResultCard'
import { PaymentResultPage } from '../PaymentResultPage'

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

describe('payment result page for a supplementary quote', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const open = (status: Payment['status']) => {
    const assign = vi.fn()
    vi.stubGlobal('location', {
      ...window.location,
      hash: '#payment/result?transactionReference=123&orderId=o-1&paymentType=SUPPLEMENTARY&supplementaryQuoteId=q-1',
      assign,
    })
    vi.spyOn(financeApi, 'refreshPaymentByReference').mockResolvedValue(payment(status))
    render(<PaymentResultPage />)
    return assign
  }

  it('links back to the order', async () => {
    open('SUCCESS')
    const link = await screen.findByRole('link', { name: /Về đơn hàng/ })
    expect(link.getAttribute('href')).toContain('orders/o-1?tab=monitoring')
    expect(screen.queryByRole('button', { name: /Thanh toán lại/ })).not.toBeInTheDocument()
  })

  it.each(['FAILED', 'CANCELLED'] as const)('pays the quote again after %s', async (status) => {
    const pay = vi.spyOn(supplementaryApi, 'pay').mockResolvedValue({
      quote: {} as never,
      payment: { paymentUrl: 'https://pay.example/2' } as never,
    })
    const assign = open(status)
    fireEvent.click(await screen.findByRole('button', { name: /Thanh toán lại/ }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.example/2'))
    expect(pay).toHaveBeenCalledWith('o-1', 'q-1')
  })
})

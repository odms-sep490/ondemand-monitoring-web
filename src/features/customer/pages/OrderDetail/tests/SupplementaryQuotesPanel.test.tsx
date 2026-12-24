import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../shared/i18n'
import { financeApi } from '../../../../finance/api'
import { resetTestPaymentsCache } from '../../../../finance/useTestPayments'
import { supplementaryApi } from '../../../../supplementary/api'
import type { SupplementaryQuote } from '../../../../supplementary/types'
import { itemPricingApi, type ItemPricingCatalog } from '../../../api/itemPricingApi'
import type { OrderDetailView } from '../../../lib/orders/types'
import { SupplementaryQuotesPanel } from '../components/SupplementaryQuotesPanel'

const catalog = {
  configVersion: 2,
  currency: 'VND',
  parameters: { heightMaxM: 120, photoMin: 1, clipBlockSeconds: 30 },
  observationTypes: [{ code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 1000 }],
  difficultyLevels: [],
} as unknown as ItemPricingCatalog

const order = {
  id: 'o-1',
  status: 'APPROVED',
  supplementaryTotal: 50_000,
  monitoringArea: null,
  monitoringItems: [
    { id: 'srv-1', index: 1, name: 'Mái kho', observationTypeCode: 'ROOF', photoCount: 2, clipSeconds: [], lines: [] },
  ],
} as unknown as OrderDetailView

const quote = (over: Partial<SupplementaryQuote> = {}): SupplementaryQuote => ({
  id: 'q-1',
  orderId: 'o-1',
  number: 1,
  status: 'SENT',
  changeCategory: 'CUSTOMER_REQUEST',
  billable: true,
  reason: 'Cần thêm ảnh',
  rejectReason: null,
  createdByRole: 'CUSTOMER',
  total: 120_000,
  currency: 'VND',
  lines: [{ code: 'PHOTO', labelVi: 'Ảnh bổ sung', labelEn: 'Extra photos', spec: '3 ảnh', quantity: 3, unit: 'ảnh', unitPrice: 40_000, amount: 120_000, level: 'ITEM', itemIndex: 1 }],
  items: [{ position: 1, kind: 'ITEM_INCREMENT', newItem: null, difficultyCode: null, difficultyReason: null, targetItemId: 'srv-1', addPhotoCount: 3, addClipSeconds: [], addClips: [], amount: 120_000 }],
  paymentStatus: null,
  awaitingPayment: false,
  applied: false,
  createdAt: '2026-12-01T00:00:00Z',
  sentAt: '2026-12-02T00:00:00Z',
  ...over,
})

const assign = vi.fn()

beforeEach(() => {
  setLanguage('vi')
  vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  assign.mockReset()
})

const show = (list: SupplementaryQuote[]) => {
  vi.spyOn(supplementaryApi, 'list').mockResolvedValue(list)
  const onChanged = vi.fn()
  render(<SupplementaryQuotesPanel order={order} onChanged={onChanged} />)
  return onChanged
}

describe('SupplementaryQuotesPanel', () => {
  it('lists the quote with status, itemised lines, totals and the pricing rule', async () => {
    show([quote()])
    const card = await screen.findByRole('article', { name: 'Báo giá bổ sung #1' })
    expect(within(card).getByText('Chờ khách phản hồi')).toBeInTheDocument()
    expect(within(card).getByText('Ảnh bổ sung')).toBeInTheDocument()
    expect(within(card).getByText(/Bổ sung cho: Mái kho · \+3 ảnh/)).toBeInTheDocument()
    expect(within(card).getAllByText(/120\.000/).length).toBeGreaterThan(0)
    expect(screen.getByText(/không thu lại phí triển khai/)).toBeInTheDocument()
    expect(screen.getByText(/50\.000/)).toBeInTheDocument()
  })

  it('redirects to the payment link after accepting', async () => {
    const accept = vi.spyOn(supplementaryApi, 'accept').mockResolvedValue({
      quote: quote({ status: 'ACCEPTED', awaitingPayment: true }),
      payment: { paymentUrl: 'https://pay.example/1' } as never,
    })
    show([quote()])
    fireEvent.click(await screen.findByRole('button', { name: 'Chấp nhận' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://pay.example/1'))
    expect(accept).toHaveBeenCalledWith('o-1', 'q-1')
  })

  it('refreshes the order when a free quote is accepted', async () => {
    vi.spyOn(supplementaryApi, 'accept').mockResolvedValue({ quote: quote(), payment: null })
    const onChanged = show([quote({ billable: false, total: 0 })])
    fireEvent.click(await screen.findByRole('button', { name: 'Chấp nhận' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(assign).not.toHaveBeenCalled()
  })

  it('offers to pay again while payment is pending', async () => {
    show([quote({ status: 'ACCEPTED', awaitingPayment: true })])
    expect(await screen.findByRole('button', { name: 'Thanh toán lại' })).toBeInTheDocument()
    expect(screen.getAllByText('Đang chờ thanh toán').length).toBeGreaterThan(0)
  })

  it.each([true, false])('shows the sandbox payment only when the server allows it (%s)', async (enabled) => {
    resetTestPaymentsCache()
    const capabilities = vi
      .spyOn(financeApi, 'getPaymentCapabilities')
      .mockResolvedValue({ testPaymentsEnabled: enabled })
    show([quote({ status: 'ACCEPTED', awaitingPayment: true })])
    await screen.findByRole('button', { name: 'Thanh toán lại' })
    await waitFor(() => expect(capabilities).toHaveBeenCalled())
    await capabilities.mock.results[0].value
    await waitFor(() =>
      expect(Boolean(screen.queryByRole('button', { name: 'Thanh toán thử (sandbox)' }))).toBe(enabled),
    )
  })

  it('withdraws an accepted unpaid quote after confirmation', async () => {
    const withdraw = vi.spyOn(supplementaryApi, 'withdraw').mockResolvedValue(quote({ status: 'CANCELLED' }))
    const onChanged = show([quote({ status: 'ACCEPTED', awaitingPayment: true })])
    fireEvent.click(await screen.findByRole('button', { name: 'Rút lại' }))
    expect(withdraw).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xác nhận rút lại' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(withdraw).toHaveBeenCalledWith('o-1', 'q-1')
  })

  it('tells the customer a late payment will be refunded', async () => {
    show([quote({ status: 'CANCELLED', refundRequired: true })])
    expect(await screen.findByText('Đã ghi nhận thanh toán sau khi huỷ — công ty sẽ hoàn tiền')).toBeInTheDocument()
  })

  it('rejects with the typed reason', async () => {
    const reject = vi.spyOn(supplementaryApi, 'reject').mockResolvedValue(quote({ status: 'REJECTED' }))
    show([quote()])
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
    fireEvent.change(screen.getByLabelText('Lý do từ chối (không bắt buộc)'), { target: { value: ' Đắt quá ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }))
    await waitFor(() => expect(reject).toHaveBeenCalledWith('o-1', 'q-1', 'Đắt quá'))
  })

  it('sends a request with photo increments and no prices', async () => {
    const request = vi.spyOn(supplementaryApi, 'request').mockResolvedValue(quote({ status: 'DRAFT' }))
    show([])
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu báo giá bổ sung' }))
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu' })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Bạn cần bổ sung gì và vì sao?'), { target: { value: 'Thêm ảnh mái' } })
    fireEvent.change(screen.getByLabelText('Số ảnh thêm cho Mái kho'), { target: { value: '2' } })
    // Saving needs a description for every extra photo.
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Mô tả ảnh thêm 1 của Mái kho'), { target: { value: 'Góc Đông' } })
    fireEvent.change(screen.getByLabelText('Mô tả ảnh thêm 2 của Mái kho'), { target: { value: 'Góc Tây' } })
    fireEvent.click(submit)
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith('o-1', {
        reason: 'Thêm ảnh mái',
        changeCategory: 'CUSTOMER_REQUEST',
        items: [
          {
            kind: 'ITEM_INCREMENT',
            targetItemId: 'srv-1',
            addPhotoCount: 2,
            addPhotos: [{ description: 'Góc Đông' }, { description: 'Góc Tây' }],
            addClips: [],
          },
        ],
      }),
    )
    expect(await screen.findByText(/Đã gửi yêu cầu/)).toBeInTheDocument()
  })

  it('previews the price from the server and hides it while outdated', async () => {
    const preview = vi.spyOn(supplementaryApi, 'preview').mockResolvedValue({
      total: 160_000, currency: 'VND', lines: [], items: [{ position: 1, amount: 160_000 }],
      areaExpansion: null, billable: true, pricedWith: 'ORDER_LOCKED_PRICES', configVersion: 2,
    })
    show([])
    fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu báo giá bổ sung' }))
    const photos = screen.getByLabelText('Số ảnh thêm cho Mái kho')
    fireEvent.change(photos, { target: { value: '4' } })
    await waitFor(() => expect(screen.getByTestId('preview-total')).toHaveTextContent('160.000'))
    expect(screen.getByText('Ước tính theo bảng giá đã chốt của đơn')).toBeInTheDocument()
    expect(screen.getByText('Bổ sung cho: Mái kho')).toBeInTheDocument()
    expect(preview).toHaveBeenCalledWith(
      'o-1',
      {
        changeCategory: 'CUSTOMER_REQUEST',
        items: [
          {
            kind: 'ITEM_INCREMENT',
            targetItemId: 'srv-1',
            addPhotoCount: 4,
            // The price is shown before the descriptions are typed; they are only required to send.
            addPhotos: Array(4).fill({ description: '' }),
            addClips: [],
          },
        ],
      },
      expect.any(AbortSignal),
    )

    fireEvent.change(photos, { target: { value: '5' } })
    expect(screen.getByTestId('preview-total')).toHaveTextContent('—')
    fireEvent.change(photos, { target: { value: '0' } })
    expect(screen.queryByTestId('preview-total')).not.toBeInTheDocument()
  })

  it('shows a 409 conflict and reloads the list', async () => {
    vi.spyOn(supplementaryApi, 'accept').mockRejectedValue(
      new ApiError('Giá không còn đúng.', { status: 409, code: 'SUPPLEMENTARY_QUOTE_STATE_CONFLICT', method: 'POST', path: '/x' }),
    )
    show([quote()])
    fireEvent.click(await screen.findByRole('button', { name: 'Chấp nhận' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Giá không còn đúng.')
    await waitFor(() => expect(supplementaryApi.list).toHaveBeenCalledTimes(2))
  })
})

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../../shared/i18n'
import { itemPricingApi, type ItemPricingCatalog } from '../../../../../customer/api/itemPricingApi'
import { managerSupplementaryApi } from '../../../../../supplementary/api'
import type { SupplementaryQuote } from '../../../../../supplementary/types'
import type { OrderDetail } from '../../../../types/orders'
import { SupplementaryQuotesManager } from './SupplementaryQuotesManager'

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
  monitoringArea: null,
  monitoringItems: [
    { id: 'srv-1', index: 1, name: 'Mái kho', observationTypeCode: 'ROOF', photoCount: 2, clipSeconds: [], lines: [] },
  ],
} as unknown as OrderDetail

const draft = (over: Partial<SupplementaryQuote> = {}): SupplementaryQuote => ({
  id: 'q-1',
  orderId: 'o-1',
  number: 1,
  status: 'DRAFT',
  changeCategory: 'CUSTOMER_REQUEST',
  billable: true,
  reason: 'Khách cần thêm ảnh',
  rejectReason: null,
  createdByRole: 'CUSTOMER',
  total: 0,
  currency: 'VND',
  lines: [],
  items: [],
  paymentStatus: null,
  awaitingPayment: false,
  applied: false,
  createdAt: '2026-12-01T00:00:00Z',
  sentAt: null,
  ...over,
})

const withItem = draft({
  items: [{ position: 1, kind: 'ITEM_INCREMENT', newItem: null, difficultyCode: null, difficultyReason: null, targetItemId: 'srv-1', addPhotoCount: 2, addClipSeconds: [], addClips: [], amount: 80_000 }],
  total: 80_000,
})

beforeEach(() => {
  setLanguage('vi')
  vi.spyOn(itemPricingApi, 'catalog').mockResolvedValue(catalog)
})
afterEach(() => vi.restoreAllMocks())

const show = (list: SupplementaryQuote[]) => {
  vi.spyOn(managerSupplementaryApi, 'list').mockResolvedValue(list)
  render(<SupplementaryQuotesManager order={order} />)
}

describe('SupplementaryQuotesManager', () => {
  it('flags a customer request and blocks sending until it has items', async () => {
    show([draft()])
    expect(await screen.findByText('Khách hàng yêu cầu — cần hoàn thiện và gửi')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gửi khách' })).toBeDisabled()
  })

  it('completes a draft with a free category and saves it without prices', async () => {
    const update = vi.spyOn(managerSupplementaryApi, 'update').mockResolvedValue(withItem)
    show([draft()])
    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn thiện / chỉnh sửa' }))
    expect(screen.getByText(/Chỉ “Khách hàng yêu cầu thêm”/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Loại phát sinh'), { target: { value: 'COMPANY_FAULT' } })
    fireEvent.change(screen.getByLabelText('Số ảnh thêm cho Mái kho'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Mô tả ảnh thêm 1 của Mái kho'), { target: { value: 'Mái Bắc' } })
    fireEvent.change(screen.getByLabelText('Mô tả ảnh thêm 2 của Mái kho'), { target: { value: 'Mái Nam' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith('o-1', 'q-1', {
        reason: 'Khách cần thêm ảnh',
        changeCategory: 'COMPANY_FAULT',
        items: [
          {
            kind: 'ITEM_INCREMENT',
            targetItemId: 'srv-1',
            addPhotoCount: 2,
            addPhotos: [{ description: 'Mái Bắc' }, { description: 'Mái Nam' }],
            addClips: [],
          },
        ],
      }),
    )
  })

  it('previews with the chosen category and reports a rejected request', async () => {
    const preview = vi.spyOn(managerSupplementaryApi, 'preview').mockRejectedValue(
      new ApiError('Lỗi', { status: 400, errors: { 'items[0]': 'Hạng mục #1: tối đa 1000 ảnh' }, method: 'POST', path: '/x' }),
    )
    show([])
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo báo giá bổ sung' }))
    fireEvent.change(screen.getByLabelText('Loại phát sinh'), { target: { value: 'COMPANY_FAULT' } })
    fireEvent.change(screen.getByLabelText('Số ảnh thêm cho Mái kho'), { target: { value: '3' } })
    expect(await screen.findByText('Hạng mục #1: tối đa 1000 ảnh')).toBeInTheDocument()
    expect(preview.mock.calls[0][1]).toMatchObject({ changeCategory: 'COMPANY_FAULT' })
  })

  it('flags a payment that has to be refunded', async () => {
    show([draft({ status: 'CANCELLED', refundRequired: true })])
    expect(await screen.findByText('Chờ hoàn tiền')).toBeInTheDocument()
    expect(screen.getByText('Đã ghi nhận thanh toán sau khi huỷ — công ty sẽ hoàn tiền')).toBeInTheDocument()
  })

  it('creates a new quote', async () => {
    const create = vi.spyOn(managerSupplementaryApi, 'create').mockResolvedValue(withItem)
    show([])
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo báo giá bổ sung' }))
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Thêm góc chụp' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith('o-1', { reason: 'Thêm góc chụp', changeCategory: 'CUSTOMER_REQUEST', items: [] }),
    )
  })

  it('sends a draft', async () => {
    const send = vi.spyOn(managerSupplementaryApi, 'send').mockResolvedValue(withItem)
    show([withItem])
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi khách' }))
    await waitFor(() => expect(send).toHaveBeenCalledWith('o-1', 'q-1'))
  })

  it('cancels only after confirmation and shows a conflict', async () => {
    const cancel = vi.spyOn(managerSupplementaryApi, 'cancel').mockRejectedValue(
      new ApiError('Không thể hủy.', { status: 409, code: 'SUPPLEMENTARY_QUOTE_STATE_CONFLICT', method: 'POST', path: '/x' }),
    )
    show([{ ...withItem, status: 'SENT' }])
    const card = await screen.findByRole('article', { name: 'Báo giá bổ sung #1' })
    fireEvent.click(within(card).getByRole('button', { name: 'Hủy báo giá' }))
    expect(cancel).not.toHaveBeenCalled()
    fireEvent.click(within(card).getByRole('button', { name: 'Xác nhận hủy' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể hủy.')
    await waitFor(() => expect(managerSupplementaryApi.list).toHaveBeenCalledTimes(2))
  })
})

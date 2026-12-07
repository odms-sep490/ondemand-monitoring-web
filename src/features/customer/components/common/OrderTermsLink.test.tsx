import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLanguage } from '../../../../shared/i18n'
import {
  orderPolicyApi,
  type OrderPolicyReceipt,
} from '../../api/orderPolicyApi'
import { orderPolicyFixture } from '../../pages/CreateOrder/testFixtures/orderPolicyFixture'
import { OrderTermsLink } from './OrderTermsLink'

const receipt: OrderPolicyReceipt = {
  version: orderPolicyFixture.version,
  contentHash: orderPolicyFixture.contentHash,
  locale: 'vi',
  acceptedAt: '2026-12-06T09:42:00Z',
  acceptedBy: 'customer',
}
beforeEach(() => {
  setLanguage('vi')
  vi.spyOn(orderPolicyApi, 'version').mockResolvedValue(orderPolicyFixture)
})
afterEach(() => vi.restoreAllMocks())

it('opens the incoming monitoring authorization without replacing the versioned policy receipt', async () => {
  render(<OrderTermsLink authorization receipt={receipt} />)
  fireEvent.click(screen.getByRole('button', { name: 'Xem nội dung xác nhận' }))
  expect(await screen.findByRole('dialog')).toHaveTextContent('Xác nhận quyền giám sát')
  expect(orderPolicyApi.version).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Tải PDF' })).not.toBeInTheDocument()
})

it('opens both complete documents from the recorded version instead of the current policy', async () => {
  render(<OrderTermsLink receipt={receipt} />)
  expect(orderPolicyApi.version).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Xem nội dung' }))
  expect(
    await screen.findByRole('heading', {
      name: orderPolicyFixture.translations.vi.terms.title,
    }),
  ).toBeInTheDocument()
  expect(orderPolicyApi.version).toHaveBeenCalledWith(
    receipt.version,
    expect.any(AbortSignal),
  )
  fireEvent.click(screen.getByRole('tab', { name: 'Chính sách xử lý dữ liệu' }))
  expect(
    await screen.findByRole('heading', {
      name: orderPolicyFixture.translations.vi.privacy.title,
    }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tải PDF' })).toBeInTheDocument()
})

it('does not present the current policy as historical consent for a legacy order', async () => {
  render(<OrderTermsLink acceptedAt={receipt.acceptedAt} />)
  fireEvent.click(screen.getByRole('button', { name: 'Xem nội dung' }))
  expect(
    await screen.findByText('Đơn hàng chưa lưu phiên bản điều khoản'),
  ).toBeInTheDocument()
  expect(orderPolicyApi.version).not.toHaveBeenCalled()
  expect(
    screen.queryByRole('button', { name: 'Tải PDF' }),
  ).not.toBeInTheDocument()
})

it('does not display unverifiable text when the receipt hash differs', async () => {
  render(<OrderTermsLink receipt={{ ...receipt, contentHash: 'different' }} />)
  fireEvent.click(screen.getByRole('button', { name: 'Xem nội dung' }))
  expect(
    await screen.findByText('Chưa tải được đúng bản đã chấp nhận'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Tải PDF' }),
  ).not.toBeInTheDocument()
})

it('retries a failed document request', async () => {
  vi.mocked(orderPolicyApi.version).mockRejectedValueOnce(new Error('offline'))
  render(<OrderTermsLink receipt={receipt} />)
  fireEvent.click(screen.getByRole('button', { name: 'Xem nội dung' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  await waitFor(() =>
    expect(
      screen.getByRole('heading', {
        name: orderPolicyFixture.translations.vi.terms.title,
      }),
    ).toBeInTheDocument(),
  )
})

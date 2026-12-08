import { fireEvent, render, screen } from '@testing-library/react'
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

it('shows the acceptance record and retention notice without a document viewer', () => {
  render(<OrderTermsLink receipt={receipt} />)
  expect(screen.getByText(/Đã chấp nhận lúc/)).toBeInTheDocument()
  expect(screen.getByText(/thời hạn truy cập 30 ngày/)).toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('does not show the retention notice when no acceptance was recorded', () => {
  render(<OrderTermsLink />)
  expect(screen.getByText('Chưa ghi nhận xác nhận')).toBeInTheDocument()
  expect(screen.queryByText(/30 ngày/)).not.toBeInTheDocument()
})

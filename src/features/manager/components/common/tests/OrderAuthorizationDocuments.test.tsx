import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { OrderCustomerRequestDetails } from '../OrderCustomerRequestDetails'
import { orderReviewPageMessages } from '../../../pages/OrderReview/OrderReviewPage.messages'
import type { OrderDetail } from '../../../types/orders'

const order = {
  id: 'order-authorization',
  monitoringAuthorizationConfirmed: true,
  monitoringAuthorizationDocuments: [{
    id: 'document-1', documentType: 'OWNER_CONSENT', documentName: 'Chấp thuận khu A',
    fileName: 'owner-consent.pdf', contentType: 'application/pdf', sizeBytes: 1024,
    dataUrl: 'data:application/pdf;base64,JVBERi0=', notes: 'Chỉ áp dụng khu A',
    verificationStatus: 'PENDING',
  }],
} as OrderDetail

it('shows authorization documents with their type, notes and downloadable file in manager order details', () => {
  render(<OrderCustomerRequestDetails order={order} t={orderReviewPageMessages.vi} />)
  const section = screen.getByRole('region', { name: 'Tài liệu xác nhận quyền giám sát' })
  expect(within(section).getByText('Chấp thuận khu A')).toBeInTheDocument()
  expect(within(section).getByText('Văn bản chấp thuận của chủ sở hữu')).toBeInTheDocument()
  expect(within(section).getByText('Chỉ áp dụng khu A')).toBeInTheDocument()
  expect(within(section).queryByText('Chờ xác minh')).not.toBeInTheDocument()
  expect(within(section).getByRole('link', { name: /owner-consent.pdf/ })).toHaveAttribute('download', 'owner-consent.pdf')
})

it('explicitly shows when no optional authorization documents were provided', () => {
  render(<OrderCustomerRequestDetails order={{ ...order, monitoringAuthorizationDocuments: [] }} t={orderReviewPageMessages.vi} />)
  expect(screen.getByText('Khách hàng chưa cung cấp tài liệu xác nhận quyền giám sát.')).toBeInTheDocument()
})

it('keeps document metadata visible when its file is missing or has an unsafe URL', () => {
  const document = order.monitoringAuthorizationDocuments![0]
  render(<OrderCustomerRequestDetails order={{ ...order, monitoringAuthorizationDocuments: [
    { ...document, dataUrl: 'javascript:alert(1)' },
  ] }} t={orderReviewPageMessages.vi} />)
  const section = screen.getByRole('region', { name: 'Tài liệu xác nhận quyền giám sát' })
  expect(within(section).getByText(document.documentName)).toBeInTheDocument()
  expect(within(section).queryByRole('link')).not.toBeInTheDocument()
  expect(within(section).getByText('Chưa có tệp để tải. Cần khách hàng bổ sung.')).toBeInTheDocument()
})

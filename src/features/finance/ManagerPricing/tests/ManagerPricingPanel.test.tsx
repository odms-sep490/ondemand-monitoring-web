import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../../shared/api/httpClient'
import { contractApi } from '../../../contract/contractApi'
import { financeApi } from '../../api'
import { ManagerPricingPanel } from '../ManagerPricingPanel'

beforeEach(() => {
  vi.spyOn(contractApi, 'get').mockResolvedValue({
    required: true,
    id: 'contract',
    version: 0,
    invoiceId: null,
    quoteId: 'quote-1',
    quoteVersion: 1,
    contractNumber: 'CTR-01',
    status: 'AWAITING_SIGNATURE',
    issuedAt: null,
    issuedBy: null,
    confirmedAt: null,
    confirmedBy: null,
    document: {
      fileName: 'official.pdf',
      byteSize: 100,
      sha256: 'a'.repeat(64),
    },
    submissions: [],
  })
})
afterEach(() => vi.restoreAllMocks())
async function sendPreparedQuote() {
  const send = await screen.findByRole('button', {
    name: 'Gửi báo giá kèm hợp đồng',
  })
  await waitFor(() => expect(send).toBeEnabled())
  fireEvent.click(send)
}

function reviewWith(amount: number) {
  return {
    orderId: 'order-1',
    orderCode: 'ORD-1',
    customerName: 'Customer',
    serviceName: 'Site monitoring',
    basePackagePrice: 0,
    systemCalculation: {
      policyId: 'policy-1',
      policyVersion: 3,
      currency: 'VND',
      systemCalculatedAmount: amount,
      customWork: true,
      assessmentComplete: true,
      items: [
        {
          category: 'RESOURCE' as const,
          description: 'Extra requirement',
          quantity: 1,
          unitPrice: amount,
          amount,
          orderChecklistItemId: 'additional-1',
        },
      ],
    },
    checklistItems: [
      {
        id: 'additional-1',
        sourceChecklistId: null,
        content: 'Extra requirement',
        displayOrder: 1,
        guidanceReady: true,
        sourceType: 'CUSTOMER_CUSTOM' as const,
        reviewStatus: 'ADDITIONAL' as const,
        managerNote: null,
        managerQuoteRequired: false,
        managerQuotedPrice: null,
      },
    ],
    currentQuote: null,
    quoteHistory: [],
  }
}

describe('ManagerPricingPanel', () => {
  it('keeps rejected items excluded and allows updating the quote for the remaining scope', async () => {
    const data = reviewWith(400_000)
    const rejected = {
      ...data.checklistItems[0], id: 'rejected-1', content: 'Unsupported requirement',
      reviewStatus: 'REJECTED' as const, managerNote: 'Outside supported scope',
    }
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      ...data, checklistItems: [...data.checklistItems, rejected],
    })
    const save = vi.spyOn(financeApi, 'saveDraft').mockRejectedValue(new Error('Test save rejected'))
    const review = vi.spyOn(financeApi, 'reviewChecklist')
    render(<ManagerPricingPanel orderId="order-1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật báo giá' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith('order-1', expect.objectContaining({
      additionalUnitPrices: { 'additional-1': 400_000 },
    })))
    expect(review).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu khách chỉnh sửa' })).toBeNull()
  })
  it('shows analysis before a quote exists, saves explicitly and opens the saved quote without approving it', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(reviewWith(400_000))
    const save = vi.spyOn(financeApi, 'saveDraft').mockResolvedValue({
      id: 'quote-1', orderId: 'order-1', version: 1, status: 'DRAFT',
      packagePrice: 400_000, additionalAmount: 0, discountAmount: 0,
      adjustmentAmount: 0, totalAmount: 400_000, managerNote: null,
      approvedByName: null, approvedAt: null, acceptedAt: null, items: [],
    })
    const approve = vi.spyOn(financeApi, 'approveQuote')
    const onApproved = vi.fn()
    const onPreparationChange = vi.fn()
    render(<ManagerPricingPanel orderId="order-1" onApproved={onApproved} onPreparationChange={onPreparationChange} />)

    const prepare = await screen.findByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' })
    expect(prepare).toBeEnabled()
    expect(save).not.toHaveBeenCalled()
    expect(approve).not.toHaveBeenCalled()
    fireEvent.click(prepare)

    await screen.findByText('official.pdf')
    expect(save).toHaveBeenCalledExactlyOnceWith('order-1', expect.objectContaining({
      packagePrice: 400_000,
      additionalUnitPrices: { 'additional-1': 400_000 },
      expectedPolicyVersion: 3,
    }))
    await waitFor(() => expect(onPreparationChange).toHaveBeenLastCalledWith(true))
    expect(approve).not.toHaveBeenCalled()
    expect(onApproved).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Gửi báo giá kèm hợp đồng' })).toBeInTheDocument()
  })

  it('blocks contract preparation and saving when approval prerequisites are incomplete', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(reviewWith(400_000))
    const save = vi.spyOn(financeApi, 'saveDraft')
    const approve = vi.spyOn(financeApi, 'approveQuote')
    render(<ManagerPricingPanel orderId="order-1" approveBlockedReason="Cần kiểm tra pháp lý" />)
    const prepare = await screen.findByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' })
    expect(prepare).toBeDisabled()
    expect(prepare).toHaveAttribute('title', 'Cần kiểm tra pháp lý')
    fireEvent.click(prepare)
    expect(save).not.toHaveBeenCalled()
    expect(approve).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Gửi báo giá kèm hợp đồng' })).toBeNull()
  })

  it('blocks approval for unconfirmed custom guidance and links directly to its editor', async () => {
    const review = reviewWith(400_000)
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      ...review,
      checklistRevision: 2,
      checklistItems: [
        {
          ...review.checklistItems[0],
          guidanceReady: false,
          canEditGuidance: true,
          guidanceVersion: 1,
          executionSteps: ['Draft step'],
        },
      ],
    })
    const save = vi.spyOn(financeApi, 'saveDraft')
    render(<ManagerPricingPanel orderId="order-1" />)
    expect(
      await screen.findByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    ).toBeDisabled()
    expect(screen.getByText('Bản nháp')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Extra requirement' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Các bước thực hiện 1')).toHaveValue(
      'Draft step',
    )
    expect(save).not.toHaveBeenCalled()
  })
  it('does not expose the guidance editor without permission and exempts rejected work', async () => {
    const review = reviewWith(400_000)
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      ...review,
      checklistItems: [
        {
          ...review.checklistItems[0],
          reviewStatus: 'REJECTED',
          guidanceReady: false,
          canEditGuidance: false,
        },
      ],
    })
    render(<ManagerPricingPanel orderId="order-1" />)
    expect(
      await screen.findByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    ).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Soạn hướng dẫn' })).toBeNull()
  })

  it('shows manager-required pricing without a draft button', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      checklistItems: [
        {
          id: 'custom-1',
          sourceChecklistId: null,
          content: 'Inspect custom structure',
          displayOrder: 1,
          guidanceReady: true,
          sourceType: 'CUSTOMER_CUSTOM',
          reviewStatus: 'INCLUDED',
          managerNote: null,
          managerQuoteRequired: true,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    })
    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findByText('Inspect custom structure')
    expect(screen.getByLabelText('Giá duyệt (VND)')).toHaveValue('0')
    // Draft saving was removed: the manager only approves, and the backend reports missing prices there.
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).toBeNull()
  })

  it('does not overwrite an edited item price when another checklist mutation refetches the review', async () => {
    const review = {
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      systemCalculation: {
        policyId: 'policy-1',
        policyVersion: 3,
        currency: 'VND',
        systemCalculatedAmount: 5_030_000,
        customWork: true,
        assessmentComplete: true,
        items: [
          {
            category: 'RESOURCE' as const,
            description: 'Custom work',
            quantity: 1,
            unitPrice: 30_000,
            amount: 30_000,
            orderChecklistItemId: 'additional-1',
          },
        ],
      },
      checklistItems: [
        {
          id: 'additional-1',
          sourceChecklistId: null,
          content: 'Extra requirement',
          displayOrder: 1,
          guidanceReady: true,
          sourceType: 'CUSTOMER_CUSTOM' as const,
          reviewStatus: 'ADDITIONAL' as const,
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
        {
          id: 'pending-1',
          sourceChecklistId: null,
          content: 'Another requirement',
          displayOrder: 2,
          guidanceReady: true,
          sourceType: 'CUSTOMER_CUSTOM' as const,
          reviewStatus: 'PENDING' as const,
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    }
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(review)
    vi.spyOn(financeApi, 'reviewChecklist').mockResolvedValue({
      ...review.checklistItems[1],
      reviewStatus: 'DUPLICATE',
    })

    render(<ManagerPricingPanel orderId="order-1" />)
    const input = await screen.findByLabelText('Giá duyệt (VND)')
    fireEvent.change(input, { target: { value: '30001' } })
    fireEvent.change(screen.getAllByLabelText('Phân loại')[1], {
      target: { value: 'DUPLICATE' },
    })
    const dialog = await screen.findByRole('dialog')
    fireEvent.mouseDown(within(dialog).getByRole('combobox'))
    fireEvent.click(document.querySelector('.ant-select-item-option[title="Extra requirement"]')!)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu phân loại' }))

    await waitFor(() =>
      expect(financeApi.getPricingReview).toHaveBeenCalledTimes(2),
    )
    expect(screen.getByLabelText('Giá duyệt (VND)')).toHaveValue('30001')
    expect(screen.getAllByText(/\+1/).length).toBeGreaterThan(0)
  })

  it('initializes prices from the newly selected order', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockImplementation(async (id) => ({
      orderId: id,
      orderCode: id,
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      checklistItems: [
        {
          id: `${id}-item`,
          sourceChecklistId: null,
          content: `${id} requirement`,
          displayOrder: 1,
          guidanceReady: true,
          sourceType: 'CUSTOMER_CUSTOM',
          reviewStatus: 'ADDITIONAL',
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: id === 'order-1' ? 30_000 : 45_000,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    }))

    const view = render(<ManagerPricingPanel orderId="order-1" />)
    expect(await screen.findByLabelText('Giá duyệt (VND)')).toHaveValue('30000')
    view.rerender(<ManagerPricingPanel orderId="order-2" />)
    await screen.findByText('order-2 requirement')
    expect(screen.getByLabelText('Giá duyệt (VND)')).toHaveValue('45000')
  })

  it('shows package checklist as auto-priced without a review control', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      checklistItems: [
        {
          id: 'pending-1',
          sourceChecklistId: 'template-1',
          content: 'Requirement awaiting review',
          displayOrder: 1,
          sourceType: 'SERVICE_TEMPLATE',
          reviewStatus: 'PENDING',
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    })
    vi.spyOn(financeApi, 'reviewChecklist').mockResolvedValue({
      id: 'pending-1',
      sourceChecklistId: 'template-1',
      content: 'Requirement awaiting review',
      displayOrder: 1,
      sourceType: 'SERVICE_TEMPLATE',
      reviewStatus: 'INCLUDED',
      managerNote: null,
      managerQuoteRequired: false,
      managerQuotedPrice: null,
    })
    const onChecklistReviewChanged = vi.fn()

    render(
      <ManagerPricingPanel
        orderId="order-1"
        onChecklistReviewChanged={onChecklistReviewChanged}
      />,
    )
    await screen.findByText('Requirement awaiting review')
    expect(
      screen.queryByRole('combobox', { name: 'Phân loại' }),
    ).not.toBeInTheDocument()
    expect(
      screen
        .getByText('Requirement awaiting review')
        .closest('.finance-requirement'),
    ).toHaveTextContent('Trong gói')
    expect(onChecklistReviewChanged).not.toHaveBeenCalled()
  })

  it('shows the system price and lets the manager approve a customer-added item unchanged', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      systemCalculation: {
        policyId: 'policy-1',
        policyVersion: 3,
        currency: 'VND',
        systemCalculatedAmount: 6_300_000,
        customWork: true,
        assessmentComplete: true,
        items: [
          {
            category: 'PACKAGE',
            description: 'Site monitoring',
            quantity: 1,
            unitPrice: 5_000_000,
            amount: 5_000_000,
          },
          {
            category: 'RESOURCE',
            description: 'Custom work assessment',
            quantity: 1,
            unitPrice: 1_300_000,
            amount: 1_300_000,
            orderChecklistItemId: 'additional-1',
          },
        ],
      },
      checklistItems: [
        {
          id: 'included-1',
          sourceChecklistId: 'template-1',
          content: 'Default requirement',
          displayOrder: 1,
          sourceType: 'SERVICE_TEMPLATE',
          reviewStatus: 'INCLUDED',
          managerNote: null,
          managerQuoteRequired: true,
          managerQuotedPrice: null,
        },
        {
          id: 'additional-1',
          sourceChecklistId: null,
          content: 'Extra requirement',
          displayOrder: 2,
          guidanceReady: true,
          sourceType: 'CUSTOMER_CUSTOM',
          reviewStatus: 'ADDITIONAL',
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    })
    const save = vi.spyOn(financeApi, 'saveDraft').mockResolvedValue({
      id: 'quote-1',
      orderId: 'order-1',
      version: 1,
      status: 'DRAFT',
      packagePrice: 5_000_000,
      additionalAmount: 1_300_000,
      discountAmount: 0,
      adjustmentAmount: 0,
      totalAmount: 6_300_000,
      managerNote: null,
      approvedByName: null,
      approvedAt: null,
      acceptedAt: null,
      items: [],
    })

    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findAllByText('Extra requirement')
    expect(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    ).toBeEnabled()
    expect(screen.queryByLabelText('Giá gói (VND)')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Đánh giá công việc tùy chỉnh' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Giá duyệt (VND)')).toHaveValue('1300000')
    // Draft saving was removed from the manager flow.
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })

  it('reloads the prices and does not approve when the pricing policy changed under the manager', async () => {
    const load = vi
      .spyOn(financeApi, 'getPricingReview')
      .mockResolvedValueOnce(reviewWith(427_570))
      .mockResolvedValue(reviewWith(327_570))
    const save = vi.spyOn(financeApi, 'saveDraft').mockRejectedValue(
      new ApiError('stale', {
        status: 409,
        code: 'STALE_PRICING_POLICY',
        method: 'PUT',
        path: '/quotes/draft',
      }),
    )
    const approve = vi.spyOn(financeApi, 'approveQuote')

    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findAllByText('Extra requirement')
    expect(screen.getByLabelText('Giá duyệt (VND)')).toHaveValue('427570')
    fireEvent.click(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    )

    expect(
      await screen.findByText(
        /Chính sách giá vừa được cập nhật/,
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument()
    expect(save.mock.calls[0][1].expectedPolicyVersion).toBe(3)
    expect(approve).not.toHaveBeenCalled()
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2), {
      timeout: 4000,
    })
    await waitFor(
      () =>
        expect(screen.getByLabelText('Giá duyệt (VND)')).toHaveValue('327570'),
      { timeout: 4000 },
    )
  })

  it('shows the reason the server gives when approval is refused', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(
      reviewWith(327_570),
    )
    vi.spyOn(financeApi, 'saveDraft').mockRejectedValue(
      new ApiError('Missing: Legal check', {
        status: 409,
        code: 'ORDER_REVIEW_INCOMPLETE',
        method: 'PUT',
        path: '/quotes/draft',
      }),
    )
    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findAllByText('Extra requirement')
    fireEvent.click(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    )
    expect(
      await screen.findByText(
        /Đơn chưa đủ điều kiện duyệt: Missing: Legal check/,
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument()
  })

  it('shows the suggested range, rounds entered prices, and requires a reason for an out-of-range price', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      ...reviewWith(400_000),
      managerMaxDiscountPercent: 25,
      managerMaxMarkupPercent: 25,
    })
    const save = vi.spyOn(financeApi, 'saveDraft')
    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findAllByText('Extra requirement')
    expect(
      screen.getByText(/Khoảng đề nghị: .*300\.000.*500\.000/),
    ).toBeInTheDocument()

    const priceInput = screen.getByLabelText('Giá duyệt (VND)')
    fireEvent.change(priceInput, { target: { value: '200499' } })
    fireEvent.blur(priceInput)
    expect(priceInput).toHaveValue('200000')
    expect(
      await screen.findByText(/Ngoài khoảng đề nghị: .*300\.000.*500\.000/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    ).toBeDisabled()
    expect(save).not.toHaveBeenCalled()

    const itemReason = screen
      .getAllByRole('textbox')
      .find(
        (element) =>
          element.tagName === 'TEXTAREA' &&
          element.getAttribute('maxlength') === '1000',
      )
    expect(itemReason).toBeDefined()
    fireEvent.change(itemReason!, {
      target: { value: 'Customer needs a wider inspection scope' },
    })
    expect(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    ).toBeEnabled()

    fireEvent.change(priceInput, { target: { value: '350000' } })
    expect(screen.queryByText(/Ngoài khoảng đề nghị/)).not.toBeInTheDocument()
  })

  it('removes draft saving and blocks approval while a custom item is pending', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      checklistItems: [
        {
          id: 'pending-1',
          sourceChecklistId: 'template-1',
          content: 'Requirement awaiting review',
          displayOrder: 1,
          guidanceReady: true,
          sourceType: 'CUSTOMER_CUSTOM',
          reviewStatus: 'PENDING',
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    })
    vi.spyOn(financeApi, 'saveDraft').mockResolvedValue({
      id: 'quote-1',
      orderId: 'order-1',
      version: 1,
      status: 'DRAFT',
      packagePrice: 5_000_000,
      additionalAmount: 0,
      discountAmount: 0,
      adjustmentAmount: 0,
      totalAmount: 5_000_000,
      managerNote: null,
      approvedByName: null,
      approvedAt: null,
      acceptedAt: null,
      items: [],
    })
    const approve = vi.spyOn(financeApi, 'approveQuote')

    render(<ManagerPricingPanel orderId="order-1" />)

    await screen.findByText('Requirement awaiting review')
    expect(screen.getByText('0/1 nội dung đã xem xét')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    ).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).toBeNull()
    expect(approve).not.toHaveBeenCalled()
  })

  it('approves pending legacy package requirements without sending a review mutation', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      checklistItems: [
        {
          id: 'package-1',
          sourceChecklistId: 'template-1',
          content: 'Package requirement',
          displayOrder: 1,
          sourceType: 'SERVICE_TEMPLATE',
          reviewStatus: 'PENDING',
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    })
    const reviewItem = vi
      .spyOn(financeApi, 'reviewChecklist')
      .mockResolvedValue({
        id: 'package-1',
        sourceChecklistId: 'template-1',
        content: 'Package requirement',
        displayOrder: 1,
        sourceType: 'SERVICE_TEMPLATE',
        reviewStatus: 'INCLUDED',
        managerNote: null,
        managerQuoteRequired: false,
        managerQuotedPrice: null,
      })
    const draft = {
      id: 'quote-1',
      orderId: 'order-1',
      version: 1,
      status: 'DRAFT' as const,
      packagePrice: 5_000_000,
      additionalAmount: 0,
      discountAmount: 0,
      adjustmentAmount: 0,
      totalAmount: 5_000_000,
      managerNote: null,
      approvedByName: null,
      approvedAt: null,
      acceptedAt: null,
      items: [],
    }
    vi.spyOn(financeApi, 'saveDraft').mockResolvedValue(draft)
    const approve = vi.spyOn(financeApi, 'approveQuote').mockResolvedValue({
      ...draft,
      status: 'APPROVED',
    })

    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findByText('Package requirement')
    const button = screen.getByRole('button', {
      name: 'Tiếp tục chuẩn bị hợp đồng',
    })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(approve).not.toHaveBeenCalled()
    await sendPreparedQuote()
    await screen.findByText('Báo giá và hợp đồng đã được gửi.')
    expect(reviewItem).not.toHaveBeenCalled()
    expect(approve).toHaveBeenCalledExactlyOnceWith('order-1', 'quote-1')
  })

  it('shows success and locks the approval button immediately after approval', async () => {
    const review = {
      orderId: 'order-1',
      orderCode: 'ORD-1',
      customerName: 'Customer',
      serviceName: 'Site monitoring',
      basePackagePrice: 5_000_000,
      checklistItems: [
        {
          id: 'included-1',
          sourceChecklistId: 'template-1',
          content: 'Default requirement',
          displayOrder: 1,
          sourceType: 'SERVICE_TEMPLATE' as const,
          reviewStatus: 'INCLUDED' as const,
          managerNote: null,
          managerQuoteRequired: false,
          managerQuotedPrice: null,
        },
      ],
      currentQuote: null,
      quoteHistory: [],
    }
    const draft = {
      id: 'quote-1',
      orderId: 'order-1',
      version: 1,
      status: 'DRAFT' as const,
      packagePrice: 5_000_000,
      additionalAmount: 0,
      discountAmount: 0,
      adjustmentAmount: 0,
      totalAmount: 5_000_000,
      managerNote: null,
      approvedByName: null,
      approvedAt: null,
      acceptedAt: null,
      items: [],
    }
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(review)
    vi.spyOn(financeApi, 'saveDraft').mockResolvedValue(draft)
    const approve = vi.spyOn(financeApi, 'approveQuote').mockResolvedValue({
      ...draft,
      status: 'APPROVED',
    })

    render(<ManagerPricingPanel orderId="order-1" />)
    await screen.findByText('Default requirement')
    fireEvent.click(
      screen.getByRole('button', { name: 'Tiếp tục chuẩn bị hợp đồng' }),
    )
    expect(approve).not.toHaveBeenCalled()
    await sendPreparedQuote()
    expect(
      await screen.findByText('Báo giá và hợp đồng đã được gửi.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Gửi báo giá kèm hợp đồng' }),
    ).toBeNull()
    expect(approve).toHaveBeenCalledExactlyOnceWith('order-1', 'quote-1')
  })
})

describe('checklist manager note autosave', () => {
  it('waits for a rejection reason and then saves the selected rejected status with that reason', async () => {
    const base = reviewWith(400_000)
    const data = {
      ...base,
      checklistItems: [
        { ...base.checklistItems[0], reviewStatus: 'PENDING' as const },
      ],
    }
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(data)
    const review = vi.spyOn(financeApi, 'reviewChecklist').mockResolvedValue({
      ...data.checklistItems[0],
      reviewStatus: 'REJECTED',
      managerNote: 'Outside the supported service scope',
    })
    render(<ManagerPricingPanel orderId="order-1" />)

    fireEvent.change(await screen.findByRole('combobox', { name: 'Phân loại' }), {
      target: { value: 'REJECTED' },
    })
    expect(review).not.toHaveBeenCalled()
    const dialog = await screen.findByRole('dialog')
    const reason = within(dialog).getByRole('textbox')
    fireEvent.change(reason, {
      target: { value: 'Outside the supported service scope' },
    })
    fireEvent.blur(reason)
    expect(review).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu phân loại' }))

    await waitFor(() => expect(review).toHaveBeenCalledWith('order-1', 'additional-1', {
      status: 'REJECTED', managerNote: 'Outside the supported service scope', expectedChecklistRevision: null,
    }))
  })

  it('edits package notes without submitting unchanged values', async () => {
    const data = reviewWith(400_000)
    const item = { ...data.checklistItems[0], sourceType: 'SERVICE_TEMPLATE' as const, reviewStatus: 'INCLUDED' as const }
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({ ...data, checklistItems: [item] })
    const review = vi.spyOn(financeApi, 'reviewChecklist').mockResolvedValue(item)
    render(<ManagerPricingPanel orderId="order-1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi chú: Extra requirement' }))
    const input = screen.getByLabelText('Ghi chú của quản lý')
    expect(input).toBeEnabled()
    fireEvent.focus(input)
    fireEvent.blur(input)
    expect(review).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '  Cover all sides  ' } })
    fireEvent.blur(input)
    await waitFor(() => expect(review).toHaveBeenCalledWith('order-1', 'additional-1', {
      status: 'INCLUDED', managerNote: 'Cover all sides', expectedChecklistRevision: null,
    }))
  })

  it('clears an existing package note', async () => {
    const data = reviewWith(400_000)
    const item = { ...data.checklistItems[0], sourceType: 'SERVICE_TEMPLATE' as const, reviewStatus: 'INCLUDED' as const, managerNote: 'Existing note' }
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({ ...data, checklistItems: [item] })
    const review = vi.spyOn(financeApi, 'reviewChecklist').mockResolvedValue(item)
    render(<ManagerPricingPanel orderId="order-1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi chú: Extra requirement' }))
    const input = screen.getByLabelText('Ghi chú của quản lý')
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.blur(input)
    await waitFor(() => expect(review).toHaveBeenCalledWith('order-1', 'additional-1', {
      status: 'INCLUDED', managerNote: null, expectedChecklistRevision: null,
    }))
  })

  it.each([null, 'Existing note'])(
    'does not save an unchanged note: %s',
    async (note) => {
      const data = reviewWith(400_000)
      vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
        ...data,
        checklistItems: [{ ...data.checklistItems[0], managerNote: note }],
      })
      const review = vi.spyOn(financeApi, 'reviewChecklist')
      render(<ManagerPricingPanel orderId="order-1" />)
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Ghi chú: Extra requirement',
        }),
      )
      const input = screen.getByLabelText('Ghi chú của quản lý')
      fireEvent.focus(input)
      fireEvent.blur(input)
      fireEvent.change(input, { target: { value: `  ${note ?? ''}  ` } })
      fireEvent.blur(input)
      expect(review).not.toHaveBeenCalled()
    },
  )

  it('saves changed notes and allows clearing an existing optional note', async () => {
    const data = reviewWith(400_000)
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue({
      ...data,
      checklistItems: [
        { ...data.checklistItems[0], managerNote: 'Existing note' },
      ],
    })
    const review = vi
      .spyOn(financeApi, 'reviewChecklist')
      .mockResolvedValue(data.checklistItems[0])
    render(<ManagerPricingPanel orderId="order-1" />)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Ghi chú: Extra requirement' }),
    )
    fireEvent.change(screen.getByLabelText('Ghi chú của quản lý'), {
      target: { value: '  Updated note  ' },
    })
    fireEvent.blur(screen.getByLabelText('Ghi chú của quản lý'))
    await waitFor(() =>
      expect(review).toHaveBeenCalledWith('order-1', 'additional-1', {
        status: 'ADDITIONAL',
        managerNote: 'Updated note',
        expectedChecklistRevision: null,
      }),
    )
    await waitFor(() =>
      expect(financeApi.getPricingReview).toHaveBeenCalledTimes(2),
    )
    fireEvent.change(screen.getByLabelText('Ghi chú của quản lý'), {
      target: { value: '' },
    })
    fireEvent.blur(screen.getByLabelText('Ghi chú của quản lý'))
    await waitFor(() =>
      expect(review).toHaveBeenLastCalledWith('order-1', 'additional-1', {
        status: 'ADDITIONAL',
        managerNote: null,
        expectedChecklistRevision: null,
      }),
    )
  })
  it('hides the legacy checklist review for item-priced orders but keeps the quote summary', async () => {
    vi.spyOn(financeApi, 'getPricingReview').mockResolvedValue(reviewWith(400_000))
    const { rerender } = render(<ManagerPricingPanel orderId="order-1" itemBased />)
    await screen.findByRole('button', { name: /Cập nhật|Lưu|Chuẩn bị|báo giá/i })
    expect(document.getElementById('manager-pricing-title')).toBeNull()
    rerender(<ManagerPricingPanel orderId="order-1" />)
    await waitFor(() => expect(document.getElementById('manager-pricing-title')).not.toBeNull())
  })
})

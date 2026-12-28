import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '../../shared/i18n'
import { deliveryApi } from './api'
import { CustomerResultReview } from './CustomerResultReview'

const result = {
  reviewRoundId: 'round-1',
  roundNumber: 2,
  roundVersion: 7,
  publishedAt: '2026-10-30T03:00:00Z',
  checklistRevision: 1,
  canSubmitRevision: true,
  canAcceptResult: true,
  blockedReason: null,
  existingRequest: null,
  page: 0,
  size: 50,
  totalItems: 1,
  items: [
    {
      roundItemId: 'round-item-1',
      orderChecklistItemId: 'check-1',
      title: 'Roof inspection',
      description: 'Inspect the roof',
      executionSteps: ['Capture north side'],
      inputRequirements: [],
      expectedOutputs: ['Clear image'],
      missionId: 'mission-1',
      missionCode: 'M-001',
      evidence: [
        {
          roundEvidenceId: 'ev-1',
          mediaAssetId: 'asset-1',
          type: 'IMAGE',
          fileName: 'roof.jpg',
          size: 2048,
          capturedAt: '2026-10-29T00:00:00Z',
          url: 'https://example.test/signed',
          thumbnailUrl: 'https://example.test/thumb.jpg',
          previewUrl: 'https://example.test/preview.jpg',
          urlExpiresAt: '2026-11-01T00:00:00Z',
          downloadable: true,
          accessReason: null,
        },
      ],
    },
  ],
}

afterEach(() => {
  vi.restoreAllMocks()
  setLanguage('vi')
})

describe('CustomerResultReview', () => {
  it('accepts only the round belonging to the selected Mission', async () => {
    setLanguage('en')
    vi.spyOn(deliveryApi, 'getResultReview').mockResolvedValue(result)
    const accept = vi
      .spyOn(deliveryApi, 'accept')
      .mockResolvedValue(undefined as never)
    const onComplete = vi.fn()
    render(
      <CustomerResultReview
        orderId="order-1"
        missionId="mission-1"
        onComplete={onComplete}
        onSubmitted={() => undefined}
      />,
    )
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Accept this mission’s results',
      }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Confirm and send' }),
    )
    await waitFor(() =>
      expect(accept).toHaveBeenCalledWith('order-1', 'round-1', 7),
    )
    expect(deliveryApi.getResultReview).toHaveBeenCalledWith(
      'order-1',
      undefined,
      'mission-1',
    )
    await waitFor(() => expect(onComplete).toHaveBeenCalled())
  })

  it('opens evidence for inspection without selecting it as complaint evidence', async () => {
    setLanguage('en')
    vi.spyOn(deliveryApi, 'getResultReview').mockResolvedValue(result)
    render(
      <CustomerResultReview
        orderId="order-1"
        onComplete={() => undefined}
        onSubmitted={() => undefined}
      />,
    )
    fireEvent.click(await screen.findByRole('tab', { name: /Roof inspection/ }))
    const evidence = await screen.findByRole('checkbox', { name: /roof.jpg/ })
    fireEvent.click(
      screen.getByRole('button', { name: 'Enlarge image roof.jpg' }),
    )
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(evidence).not.toBeChecked()
  })

  it('keeps the same round-versioned payload and idempotency key after an uncertain retry', async () => {
    setLanguage('en')
    vi.spyOn(deliveryApi, 'getResultReview').mockResolvedValue(result)
    const send = vi
      .spyOn(deliveryApi, 'requestRevision')
      .mockRejectedValueOnce(new Error('network interrupted'))
      .mockResolvedValue({
        revisionRequestId: 'request-1',
        ticketId: 'ticket-1',
        ticketCode: 'SUP-1',
        reviewRoundId: 'round-1',
        submittedAt: '2026-10-30T04:00:00Z',
        deliveryStatus: 'REVISION_REQUESTED',
      })
    render(
      <CustomerResultReview
        orderId="order-1"
        onComplete={() => undefined}
        onSubmitted={() => undefined}
      />,
    )

    fireEvent.click(await screen.findByRole('tab', { name: /Roof inspection/ }))
    fireEvent.click(
      await screen.findByRole('checkbox', {
        name: 'Request a revision for this checklist item',
      }),
    )
    fireEvent.click(await screen.findByRole('checkbox', { name: /roof.jpg/ }))
    fireEvent.change(
      screen.getByLabelText('Requested changes'),
      { target: { value: 'Please capture the north edge again.' } },
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Send revision request' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Confirm and send' }),
    )
    await screen.findByText('network interrupted')
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Retry sending request' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Confirm and send' }),
    )
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    const first = send.mock.calls[0][1]
    const second = send.mock.calls[1][1]
    expect(first).toEqual({
      reviewRoundId: 'round-1',
      expectedRoundVersion: 7,
      clientRequestId: expect.any(String),
      generalNote: '',
      items: [
        {
          roundItemId: 'round-item-1',
          reasonCode: 'OTHER',
          note: 'Please capture the north edge again.',
          roundEvidenceIds: ['ev-1'],
        },
      ],
    })
    expect(second).toEqual(first)
  })

  it('starts compact and preserves feedback when switching between checklist panels', async () => {
    setLanguage('en')
    vi.spyOn(deliveryApi, 'getResultReview').mockResolvedValue({
      ...result,
      totalItems: 2,
      items: [
        ...result.items,
        {
          ...result.items[0],
          roundItemId: 'round-item-2',
          title: 'Facade inspection',
          evidence: [],
        },
      ],
    })
    render(
      <CustomerResultReview
        orderId="order-1"
        onComplete={() => undefined}
        onSubmitted={() => undefined}
      />,
    )
    const roof = await screen.findByRole('tab', { name: /Roof inspection/ })
    expect(roof).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByRole('textbox', { name: /Requested changes/ }),
    ).not.toBeInTheDocument()
    fireEvent.click(roof)
    fireEvent.click(
      await screen.findByRole('checkbox', {
        name: 'Request a revision for this checklist item',
      }),
    )
    fireEvent.change(
      screen.getByLabelText('Requested changes'),
      { target: { value: 'Please capture again.' } },
    )
    fireEvent.click(screen.getByRole('tab', { name: /Facade inspection/ }))
    expect(roof).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(roof)
    expect(
      screen.getByLabelText('Requested changes'),
    ).toHaveValue('Please capture again.')
  })

  it('translates history status and replaces uuid filenames with friendly Vietnamese labels', async () => {
    setLanguage('vi')
    const uuidFilename = 'efe7631b-f53c-4545-bb0f-4123456789ab.jpg'
    vi.spyOn(deliveryApi, 'getResultReview').mockResolvedValue({
      ...result,
      items: [
        {
          ...result.items[0],
          title: 'Chụp ảnh tổng quan công trình',
          evidence: [
            {
              ...result.items[0].evidence[0],
              fileName: uuidFilename,
            },
          ],
        },
      ],
    })
    vi.spyOn(deliveryApi, 'getResultReviewHistory').mockResolvedValue({
      page: 0,
      size: 50,
      totalItems: 1,
      rounds: [
        {
          reviewRoundId: 'round-history-1',
          roundNumber: 1,
          roundVersion: 3,
          publishedAt: '2026-10-28T03:00:00Z',
          status: 'REVISION_REQUESTED',
          items: result.items,
        },
      ],
    })
    render(
      <CustomerResultReview
        orderId="order-1"
        onComplete={() => undefined}
        onSubmitted={() => undefined}
      />,
    )

    fireEvent.click(
      await screen.findByRole('tab', { name: /Chụp ảnh tổng quan công trình/ }),
    )
    expect(await screen.findByText('Ảnh kết quả #1')).toBeInTheDocument()
    expect(screen.queryByText(uuidFilename)).not.toBeInTheDocument()

    const historyTab = await screen.findByRole('tab', {
      name: /Lịch sử các đợt \(1\)/,
    })
    expect(
      screen.queryByText('Trạng thái: Đã yêu cầu chỉnh sửa'),
    ).not.toBeInTheDocument()
    fireEvent.click(historyTab)
    expect(
      await screen.findByText('Trạng thái: Đã yêu cầu chỉnh sửa'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/REVISION_REQUESTED/)).not.toBeInTheDocument()
  })

  it('groups items by monitoring object and hides round delta tags on round 1', async () => {
    setLanguage('vi')
    vi.spyOn(deliveryApi, 'getResultReview').mockResolvedValue({
      ...result,
      roundNumber: 1,
      totalItems: 2,
      items: [
        {
          ...result.items[0],
          roundItemId: 'ri-1',
          objectId: 'obj-1',
          objectName: 'Sân thể thao',
          title: 'Chụp tổng quan đối tượng',
          description: 'Thấy trọn đối tượng và mốc nhận diện xung quanh.',
          changedInRound: true,
        },
        {
          ...result.items[0],
          roundItemId: 'ri-2',
          objectId: 'obj-2',
          objectName: 'Nhà và công trình',
          title: 'Chụp tổng quan đối tượng',
          description: 'Kiểm tra toàn bộ công trình.',
          changedInRound: false,
        },
      ],
    })
    render(
      <CustomerResultReview
        orderId="order-1"
        onComplete={() => undefined}
        onSubmitted={() => undefined}
      />,
    )

    expect(await screen.findByText('Sân thể thao')).toBeInTheDocument()
    expect(screen.getByText('Nhà và công trình')).toBeInTheDocument()
    expect(screen.getAllByText('1 hạng mục · 1 tệp')).toHaveLength(2)
    expect(screen.queryByText('Nội dung được cập nhật trong đợt này')).not.toBeInTheDocument()
    expect(screen.queryByText('Kết quả đã gửi ở đợt trước')).not.toBeInTheDocument()
  })
})

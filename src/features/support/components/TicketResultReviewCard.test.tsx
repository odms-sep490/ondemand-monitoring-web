import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '../../../shared/i18n'
import { supportApi } from '../api/supportApi'
import { TicketResultReviewCard } from './TicketResultReviewCard'

const response = {
  ticketId: 'ticket-1',
  ticketCode: 'TKT-2026-000000000001',
  orderId: 'order-1',
  reviewRoundId: 'round-1',
  roundNumber: 3,
  roundVersion: 5,
  publishedAt: '2026-10-31T05:00:00Z',
  generalNote: 'Please focus on the north wing.',
  submittedAt: '2026-10-31T06:00:00Z',
  items: [
    {
      roundItemId: 'round-item-1',
      orderChecklistItemId: 'check-1',
      title: 'Roof inspection',
      description: 'Inspect the roof',
      executionSteps: [],
      inputRequirements: [],
      expectedOutputs: [],
      missionId: 'mission-1',
      missionCode: 'M-001',
      reasonCode: 'POOR_QUALITY' as const,
      note: 'The image is too blurry to review.',
      roundEvidenceIds: ['evidence-1'],
      evidence: [
        {
          roundEvidenceId: 'evidence-1',
          mediaAssetId: 'asset-1',
          type: 'IMAGE',
          fileName: 'roof.jpg',
          size: 1024,
          capturedAt: '2026-10-30T05:00:00Z',
          url: 'https://example.test/evidence',
          thumbnailUrl: 'https://example.test/thumbnail.jpg',
          previewUrl: 'https://example.test/preview.jpg',
          urlExpiresAt: '2026-11-01T05:00:00Z',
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

describe('TicketResultReviewCard', () => {
  it('switches interface labels with the language and opens the evidence image', async () => {
    setLanguage('vi')
    vi.spyOn(supportApi, 'getResultReview').mockResolvedValue(response)
    render(<TicketResultReviewCard ticketId="ticket-1" />)
    expect(await screen.findByText('Chất lượng kém')).toBeInTheDocument()
    expect(
      screen.getByText('The image is too blurry to review.'),
    ).toBeInTheDocument()
    act(() => setLanguage('en'))
    expect(screen.getByText('Poor quality')).toBeInTheDocument()
    expect(screen.queryByText('Chất lượng kém')).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'Enlarge image roof.jpg' }),
    )
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows submitted general and per-checklist feedback with selected evidence', async () => {
    setLanguage('en')
    vi.spyOn(supportApi, 'getResultReview').mockResolvedValue(response)
    render(<TicketResultReviewCard ticketId="ticket-1" />)

    expect(
      await screen.findByText('The image is too blurry to review.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Please focus on the north wing.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Poor quality')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'roof.jpg' })).toHaveAttribute(
      'href',
      'https://example.test/evidence',
    )
  })

  it('renders an explicit empty state when the ticket has no selected feedback', async () => {
    vi.spyOn(supportApi, 'getResultReview').mockResolvedValue({
      ...response,
      generalNote: null,
      items: [],
    })
    render(<TicketResultReviewCard ticketId="ticket-2" />)

    expect(
      await screen.findByText('Phiếu này chưa có nội dung đánh giá kết quả.'),
    ).toBeInTheDocument()
  })

  it('groups reported items by monitoring object and hides raw uuid filenames', async () => {
    setLanguage('vi')
    const uuidFilename = 'efe7631b-f53c-4545-bb0f-4123456789ab.jpg'
    vi.spyOn(supportApi, 'getResultReview').mockResolvedValue({
      ...response,
      items: [
        {
          ...response.items[0],
          objectId: 'obj-2',
          objectName: 'Nhà và công trình',
          title: 'Ghi nhận toàn cảnh khu vực',
          evidence: [
            {
              ...response.items[0].evidence[0],
              fileName: uuidFilename,
            },
          ],
        },
      ],
    })
    render(<TicketResultReviewCard ticketId="ticket-obj" />)

    expect(await screen.findByText('Nhà và công trình')).toBeInTheDocument()
    expect(screen.getByText('Ảnh kết quả #1')).toBeInTheDocument()
    expect(screen.queryByText(uuidFilename)).not.toBeInTheDocument()
  })
})

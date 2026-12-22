import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../../../shared/api/httpClient'
import { setLanguage } from '../../../../../shared/i18n'
import { isAreaReviewFocus } from '../../../../../shared/lib/expandedArea'
import { managerSupplementaryApi } from '../../../../supplementary/api'
import type { SupplementaryQuote } from '../../../../supplementary/types'
import { ordersApi } from '../../../api/ordersApi'
import { ExpandedAreaReviewLink } from '../../../components/common/ExpandedAreaReviewLink'
import { finalizeError, planningError } from '../../../lib/planningErrors'
import type { OrderDetail } from '../../../types/orders'
import { ExpandedAreaReviewSection } from './ExpandedAreaReviewSection'

const order: OrderDetail = {
  id: 'ord-1',
  code: 'ORD-1',
  status: 'IN_PROGRESS',
  customer: { fullName: 'A', companyName: '', email: null, phone: null },
  serviceName: 'S',
  preferredDate: '25/09',
  preferredTimeName: 'Chiều',
  preferredWindow: null,
  submittedAt: '2026-09-18T08:15:00+07:00',
  addressText: null,
  center: null,
  radiusM: null,
  mediaRequirements: null,
  purpose: null,
  attachments: null,
  legalReviewStatus: 'NOT_REQUIRED',
  expansionReviewPending: true,
}

afterEach(() => {
  vi.restoreAllMocks()
  setLanguage('vi')
})

describe('ExpandedAreaReviewSection', () => {
  it('shows the banner, old and new area, and saves a permit-needed verdict', async () => {
    vi.spyOn(managerSupplementaryApi, 'list').mockResolvedValue([
      { number: 1, applied: true, areaExpansion: { previousAreaHa: 10, areaHa: 12.5 } } as SupplementaryQuote,
    ])
    vi.spyOn(ordersApi, 'getOrder').mockResolvedValue(order)
    const save = vi.spyOn(ordersApi, 'saveFlightAreaReview').mockResolvedValue({
      legalReviewStatus: 'PENDING_PERMIT',
    } as Awaited<ReturnType<typeof ordersApi.saveFlightAreaReview>>)
    const reviewed = vi.fn()
    render(<ExpandedAreaReviewSection order={order} onReviewed={reviewed} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Vùng giám sát đã mở rộng qua báo giá bổ sung')
    expect(await screen.findByText('Diện tích cũ: 10 ha → Diện tích mới: 12,5 ha')).toBeVisible()
    // The verdict given for the old area is not presented as the current one.
    fireEvent.click(screen.getByRole('button', { name: 'Đánh giá khu vực' }))
    fireEvent.click(screen.getByRole('radio', { name: /Cần xin phép bay cho vùng mở rộng/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Xác nhận/ }))

    await waitFor(() => expect(reviewed).toHaveBeenCalledWith('PENDING_PERMIT'))
    expect(save).toHaveBeenCalledWith('ord-1', expect.objectContaining({ status: 'PENDING_PERMIT' }))
  })

  it('records the permit result for an in-progress order waiting for a permit', async () => {
    const resolve = vi.spyOn(ordersApi, 'resolveLegalReview').mockResolvedValue(
      {} as Awaited<ReturnType<typeof ordersApi.resolveLegalReview>>,
    )
    const reviewed = vi.fn()
    render(
      <ExpandedAreaReviewSection
        order={{ ...order, expansionReviewPending: null, expansionPermitPending: true, legalReviewStatus: 'PENDING_PERMIT' }}
        onReviewed={reviewed}
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Vùng mở rộng đang chờ giấy phép bay')

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã được cấp phép' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xác nhận đã được cấp phép' }))

    await waitFor(() => expect(reviewed).toHaveBeenCalled())
    expect(resolve).toHaveBeenCalledWith('ord-1', 'APPROVED', undefined)
  })
})

describe('ExpandedAreaReviewSection after a rejection', () => {
  it('shows the rejection and offers no permit result', () => {
    render(
      <ExpandedAreaReviewSection
        order={{ ...order, expansionReviewPending: null, expansionRejected: true, legalReviewStatus: 'REJECTED' }}
        onReviewed={vi.fn()}
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Vùng mở rộng bị từ chối')
    expect(screen.queryByRole('button', { name: 'Xác nhận đã được cấp phép' })).toBeNull()
  })
})

describe('expanded area gate message', () => {
  const blocked = new ApiError('Vùng mở rộng chưa được duyệt pháp lý', {
    status: 409,
    code: 'EXPANDED_AREA_NOT_REVIEWED',
    method: 'POST',
    path: '/api/missions',
  })

  it.each(['vi', 'en'] as const)('explains the block and links to the review (%s)', (lang) => {
    setLanguage(lang)
    const message = planningError(blocked)
    expect(finalizeError(blocked)).toBe(message)
    render(<ExpandedAreaReviewLink message={message} orderId="ord-1" />)
    const href = screen.getByRole('link').getAttribute('href')!
    expect(href).toBe('#portal/manager/orders/ord-1?focus=area-review')
    expect(isAreaReviewFocus(href)).toBe(true)
  })

  it.each([
    ['Vùng mở rộng đang chờ giấy phép bay', /waiting for a flight permit/],
    ['Vùng mở rộng bị từ chối — không thể lập mission cho vùng này', /was rejected/],
  ])('keeps the server variant "%s" and links to the review', (server, expected) => {
    setLanguage('en')
    const message = planningError(
      new ApiError(server, { status: 409, code: 'EXPANDED_AREA_NOT_REVIEWED', method: 'POST', path: '/api/missions' }),
    )
    expect(message).toMatch(expected)
    render(<ExpandedAreaReviewLink message={message} orderId="ord-1" />)
    expect(screen.getByRole('link')).toBeVisible()
  })

  it('adds no link to other messages', () => {
    render(<ExpandedAreaReviewLink message="Lỗi khác" orderId="ord-1" />)
    expect(screen.queryByRole('link')).toBeNull()
  })
})

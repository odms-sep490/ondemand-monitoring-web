import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { setLanguage } from '../../shared/i18n'
import { NotificationItem } from './NotificationItems'
import { notificationHref } from './routes'
import type { AppNotification, NotificationType } from './types'

const base = (type: string): AppNotification => ({
  id: `n:${type}`,
  type: type as NotificationType,
  entityId: 'order-1',
  relatedEntityId: 'quote-1',
  reference: 'ORD-9',
  amount: 150_000,
  createdAt: new Date().toISOString(),
})

beforeEach(() => setLanguage('vi'))

describe('supplementary quote notifications', () => {
  it.each(['REQUESTED', 'SENT', 'ACCEPTED', 'REJECTED', 'PAID'])('renders %s with its own copy', (suffix) => {
    render(<NotificationItem notification={base(`ORDER_SUPPLEMENTARY_QUOTE_${suffix}`)} role="CUSTOMER" unread />)
    const link = screen.getByRole('link')
    expect(link).toHaveTextContent(/báo giá bổ sung/i)
    expect(link).toHaveTextContent('ORD-9')
  })

  it('shows the amount and opens the monitoring tab for the customer', () => {
    render(<NotificationItem notification={base('ORDER_SUPPLEMENTARY_QUOTE_SENT')} role="CUSTOMER" unread={false} />)
    expect(screen.getByRole('link')).toHaveTextContent('150.000')
    expect(screen.getByRole('link').getAttribute('href')).toContain('?tab=monitoring')
  })

  it('has English copy', () => {
    setLanguage('en')
    render(<NotificationItem notification={base('ORDER_SUPPLEMENTARY_QUOTE_PAID')} role="MANAGER" unread={false} />)
    expect(screen.getByRole('link')).toHaveTextContent('Supplementary quote paid')
  })
})

describe('unknown notification types', () => {
  it.each(['ORDER_SOMETHING_NEW', 'BRAND_NEW_TYPE'])('renders %s generically instead of crashing', (type) => {
    render(<NotificationItem notification={base(type)} role="CUSTOMER" unread />)
    expect(screen.getByRole('link')).toHaveTextContent('Thông báo mới')
  })

  it('does not send an unrelated unknown type to a mission page', () => {
    expect(notificationHref(base('BRAND_NEW_TYPE'), 'MANAGER')).not.toContain('mission')
  })
})

describe('supplementary follow-up notifications', () => {
  it.each([
    ['ORDER_SUPPLEMENTARY_PAYMENT_NEEDS_REFUND', 'Cần hoàn tiền báo giá bổ sung', 'Supplementary quote refund needed'],
    ['ORDER_SUPPLEMENTARY_AREA_REVIEW_REQUIRED', 'Cần rà soát vùng mở rộng', 'Review the expanded area'],
  ])('renders %s in both languages for the manager', (type, vi, en) => {
    const view = render(<NotificationItem notification={base(type)} role="MANAGER" unread />)
    expect(screen.getByRole('link')).toHaveTextContent(vi)
    expect(screen.getByRole('link')).toHaveTextContent('ORD-9')
    view.unmount()
    setLanguage('en')
    render(<NotificationItem notification={base(type)} role="MANAGER" unread />)
    expect(screen.getByRole('link')).toHaveTextContent(en)
  })
})

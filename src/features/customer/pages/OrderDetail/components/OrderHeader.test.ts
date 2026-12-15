import { describe, expect, it } from 'vitest'

import type { OrderDetailView } from '../../../lib/orders/types'
import { getDisplayTitle } from './OrderHeader'

describe('getDisplayTitle', () => {
  it('builds a concise title from service and location without duplicating the order code', () => {
    const order = {
      serviceName: 'Giám sát công trình',
      address: 'Khu công nghiệp',
      code: 'ORD-123',
    } as OrderDetailView

    expect(getDisplayTitle(order, 'Chi tiết đơn hàng')).toBe(
      'Giám sát công trình · Khu công nghiệp',
    )
  })

  it('falls back to localized copy when context is absent', () => {
    expect(
      getDisplayTitle({ code: 'ORD-1' } as OrderDetailView, 'Order details'),
    ).toBe('Order details')
  })
})

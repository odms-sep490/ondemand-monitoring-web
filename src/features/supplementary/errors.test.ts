import { describe, expect, it } from 'vitest'

import { ApiError } from '../../shared/api/httpClient'
import { supplementaryError } from './errors'

const t = { conflict: 'conflict', actionError: 'error' }
const cause = new ApiError('x', { status: 409, code: 'ITEM_PRICING_NOT_CONFIGURED', method: 'POST', path: '/preview' })

describe('supplementaryError without a price list', () => {
  it('says so in the UI language', () => {
    expect(supplementaryError(cause, 'vi', t)).toBe('Chưa có bảng giá. Vui lòng liên hệ quản trị viên.')
    expect(supplementaryError(cause, 'en', t)).toBe('No price list is available yet. Please contact the administrator.')
  })
})

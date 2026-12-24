import { describe, expect, it } from 'vitest'

import { ApiError } from '../../../../shared/api/httpClient'
import {
  describeServerField,
  issuesFromFormErrors,
  issuesFromServerError,
  mergeIssues,
  stepOfField,
} from './submitIssues'

const labels = {
  item: (name: string) => `Hạng mục "${name}"`,
  photo: (n: number) => `Ảnh ${n}`,
  clip: (n: number) => `Clip ${n}`,
}

describe('submitIssues', () => {
  it('maps form fields and server paths to the step that owns them', () => {
    expect(stepOfField('flightPurpose')).toBe(1)
    expect(stepOfField('monitoringItems[2].photos[0].description')).toBe(2)
    expect(stepOfField('siteContactPhone')).toBe(4)
    expect(stepOfField('startTime')).toBe(5)
    expect(stepOfField('termsAccepted')).toBe(6)
  })

  it('names the item, photo and clip a server error is about', () => {
    expect(describeServerField('monitoringItems[1].photos[0].description', ['Cột', 'Mái nhà'], labels)).toBe(
      'Hạng mục "Mái nhà" · Ảnh 1',
    )
    expect(describeServerField('monitoringItems[0].clips[2].description', [''], labels)).toBe('Hạng mục "#1" · Clip 3')
    expect(describeServerField('siteContactPhone', [], labels)).toBeNull()
  })

  it('marks system-filled fields as not fixable by the customer', () => {
    const issues = issuesFromFormErrors({ deliverableTypeId: 'x', siteContactName: 'Nhập tên' })
    expect(issues).toEqual([
      { key: 'deliverableTypeId', step: 6, message: 'x', fixable: false },
      { key: 'siteContactName', step: 4, message: 'Nhập tên', fixable: true },
    ])
  })

  it('turns every server field error into an issue on its step', () => {
    const error = new ApiError('Mỗi ảnh và clip phải có mô tả', {
      method: 'POST',
      path: '/api/orders',
      status: 400,
      code: 'VALIDATION_ERROR',
      errors: { 'monitoringItems[0].photos[1].description': 'Cần mô tả', endTime: 'must not be null' },
    })
    expect(issuesFromServerError(error, ['Mái nhà'], labels)).toEqual([
      { key: 'server:monitoringItems[0].photos[1].description', step: 2, message: 'Hạng mục "Mái nhà" · Ảnh 2: Cần mô tả', fixable: true },
      { key: 'server:endTime', step: 5, message: 'must not be null', fixable: true },
    ])
  })

  it("keeps the server's own message when it gives no field map, and never invents one for outages", () => {
    const conflict = new ApiError('Chưa có dịch vụ đang hoạt động', { status: 409, code: 'ITEM_ORDER_SERVICE_UNAVAILABLE', method: 'POST', path: '/api/orders' })
    expect(issuesFromServerError(conflict, [], labels)).toEqual([
      { key: 'server:ITEM_ORDER_SERVICE_UNAVAILABLE', step: 6, message: 'Chưa có dịch vụ đang hoạt động', fixable: false },
    ])
    expect(issuesFromServerError(new ApiError('boom', { status: 500, method: 'POST', path: '/api/orders' }), [], labels)).toEqual([])
    expect(issuesFromServerError(new Error('x'), [], labels)).toEqual([])
  })

  it('merges duplicates and orders issues like the wizard', () => {
    const a = { key: 'termsAccepted', step: 6 as const, message: 'Đồng ý điều khoản', fixable: true }
    const b = { key: 'flightPurpose', step: 1 as const, message: 'Chọn mục đích', fixable: true }
    expect(mergeIssues([a], [b, a]).map((i) => i.key)).toEqual(['flightPurpose', 'termsAccepted'])
  })
})

describe('submitIssues recovery flows', () => {
  it('leaves conflicts that have their own recovery flow alone', () => {
    const stale = new ApiError('internal detail', { status: 409, code: 'ORDER_CHECKLIST_TEMPLATE_CHANGED', method: 'POST', path: '/api/orders' })
    expect(issuesFromServerError(stale, [], labels)).toEqual([])
  })
})

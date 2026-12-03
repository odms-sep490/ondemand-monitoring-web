import { describe, expect, it } from 'vitest'
import { tryHybridFastPath } from './hybridFastPathRouter'
import type { FormState } from '../types'

const baseForm = {
  serviceId: 'svc-area',
  address: 'Trường Đại học FPT TP.HCM',
  coverageAreaShape: 'CIRCLE',
  description: 'Khảo sát tổng thể khuôn viên',
  preferredDateFrom: '2026-12-09',
  preferredTimeId: 'slot-morning',
  siteContactPhone: '0903111222',
  accessNotes: 'Cổng 1',
} as unknown as FormState

const ctx = {
  form: baseForm,
  step: 2 as const,
  services: [{ id: 'svc-area', name: 'Giám sát khu vực' }],
  preferredTimes: [
    { id: 'slot-morning', name: 'Buổi sáng 07:00-11:00', startTime: '07:00', endTime: '11:00' },
    { id: 'slot-afternoon', name: 'Buổi chiều 13:00-17:00', startTime: '13:00', endTime: '17:00' },
  ],
}

describe('Hybrid Fast-Path Router (Ultra-Low-Latency Safety & Accuracy)', () => {
  it('fast-paths simple unambiguous commands deterministically', () => {
    expect(tryHybridFastPath('Mở bản đồ lên nha.', ctx)?.kind).toBe('OPEN_MAP')
    expect(tryHybridFastPath('Chọn hình tròn đi.', ctx)?.kind).toBe('DRAW_SHAPE')
    expect(tryHybridFastPath('Thôi đổi sang đa giác giúp mình.', ctx)).toMatchObject({ kind: 'DRAW_SHAPE', shape: 'POLYGON' })
    expect(tryHybridFastPath('Quay lại bước trước đi', ctx)).toMatchObject({ kind: 'GO_BACK', targetStep: 1 })
    expect(tryHybridFastPath('Hoàn tác thao tác vừa rồi', ctx)?.kind).toBe('UNDO')
    expect(tryHybridFastPath('Mình muốn giám sát vào buổi sáng.', ctx)).toMatchObject({
      kind: 'SELECT_TIME_SLOT',
      preferredTimeId: 'slot-morning',
    })
    expect(tryHybridFastPath('Đọc lại toàn bộ đơn cho mình nghe.', ctx)?.kind).toBe('REVIEW_ORDER')
    expect(tryHybridFastPath('Xóa phần mô tả đi', ctx)).toMatchObject({ kind: 'CLEAR_FIELD', field: 'description' })
    expect(tryHybridFastPath('Chưa gửi đơn nha, mình muốn kiểm tra thêm.', ctx)?.kind).toBe('NEGATE_SUBMIT')
  })

  it('rejects ambiguous, multi-intent, contextual, and general negation utterances to DeepSeek', () => {
    // Ambiguous / consultation
    expect(tryHybridFastPath('Giá gói giám sát khu vực bao nhiêu?', ctx)).toBeNull()
    expect(tryHybridFastPath('Chọn lại cái khung giờ lúc nãy.', ctx)).toBeNull()
    // Multi-intent
    expect(tryHybridFastPath('Mở bản đồ và chọn buổi sáng luôn', ctx)).toBeNull()
    expect(tryHybridFastPath('Tìm trường FPT rồi vẽ hình tròn 200 mét', ctx)).toBeNull()
    // General negation (not submit negation)
    expect(tryHybridFastPath('Không chọn buổi sáng đâu', ctx)).toBeNull()
    expect(tryHybridFastPath('Đừng đổi sang đa giác', ctx)).toBeNull()
    // Stale context: cannot go back from step 1
    expect(tryHybridFastPath('Quay lại bước trước', { ...ctx, step: 1 })).toBeNull()
    // Ambiguous time slots (2 morning slots -> must delegate to DeepSeek)
    expect(
      tryHybridFastPath('Chọn buổi sáng', {
        ...ctx,
        preferredTimes: [
          { id: 'm1', name: 'Buổi sáng sớm', startTime: '06:00', endTime: '08:00' },
          { id: 'm2', name: 'Buổi sáng muộn', startTime: '09:00', endTime: '11:00' },
        ],
      }),
    ).toBeNull()
    // Submit confirmation must NEVER be fast-pathed
    expect(tryHybridFastPath('Đúng rồi xác nhận tạo đơn', ctx)).toBeNull()
  })
})

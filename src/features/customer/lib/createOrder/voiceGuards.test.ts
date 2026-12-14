import { describe, expect, it, vi } from 'vitest'
import { createDefaultForm } from './draftStorage'
import {
  answerVoiceGuard,
  asksToCheckMapPlace,
  normalizeSpoken,
  rejectFreeTextBleed,
  spokenAddressQuery,
  spokenAltitudeM,
  mentionsReviewStep,
} from './voiceGuards'

describe('spoken choices in an expanded flight-purpose list', () => {
  const choices = ['Khảo sát', 'Giám sát tiến độ công trình']
  it('uses the displayed order and leaves calendar requests alone', () => {
    expect(normalizeSpoken('Cái thứ hai.', [], choices)).toBe('Mục đích chuyến bay là Giám sát tiến độ công trình')
    expect(normalizeSpoken('Cái thứ hai.', [])).toBe('Cái thứ hai.')
    expect(normalizeSpoken('Bay thứ hai tuần sau', [], choices)).toBe('Bay thứ hai tuần sau')
  })
})

describe('rejectFreeTextBleed', () => {
  const before = createDefaultForm()
  it.each([
    ['drone bay có ồn không', { siteContactName: 'drone bay có ồn không' }],
    ['bao lâu thì có kết quả', { siteContactName: 'bao lâu thì có kết quả' }],
    ['đơn này bao nhiêu tiền vậy', { accessNotes: 'đơn này bao nhiêu tiền vậy' }],
    ['mình là nhà thầu thi công', { description: 'mình là nhà thầu thi công' }],
    ['nếu bay hư thì ai chịu', { accessNotes: 'nếu bay hư thì ai chịu' }],
    ['mình là nhà thầu thi công', { serviceId: 'svc-other' }],
  ])('puts back what "%s" must not write', (spoken, patch) =>
    expect(rejectFreeTextBleed(spoken, before, { ...before, ...patch })).toEqual(before))

  it.each([
    ['Nguyễn Văn An', { siteContactName: 'Nguyễn Văn An' }],
    ['quay toàn cảnh công trình đang xây dựng', { description: 'quay toàn cảnh công trình đang xây dựng' }],
    ['mô tả là kiểm tra mái có dột không', { description: 'kiểm tra mái có dột không' }],
    ['vào cổng sau, báo bảo vệ', { accessNotes: 'vào cổng sau, báo bảo vệ' }],
  ])('keeps legitimate input: %s', (spoken, patch) =>
    expect(rejectFreeTextBleed(spoken, before, { ...before, ...patch })).toEqual({ ...before, ...patch }))

  it('keeps the valid part of a mixed update', () => {
    const after = { ...before, description: 'mình là nhà thầu thi công', monitoringRelationship: 'CONTRACTOR' as const }
    expect(rejectFreeTextBleed('mình là nhà thầu thi công', before, after)).toEqual({ ...before, monitoringRelationship: 'CONTRACTOR' })
  })
})

describe('normalizeSpoken', () => {
  const services = [{ name: 'Giám sát rừng' }, { name: 'Giám sát công trình' }, { name: 'Kiểm tra nhà xưởng' }]
  it.each([
    ['mình muốn dùng gói kiểm tra nhà xưởng', 'Đổi sang dịch vụ Kiểm tra nhà xưởng'],
    ['gọi số không chín tám bảy sáu năm bốn ba hai một', 'Số điện thoại là 0987654321'],
    ['cho mình lấy gói giám sát rừng nha', 'Đổi sang dịch vụ Giám sát rừng'],
    ['bay để theo dõi tiến độ xây dựng', 'Mục đích chuyến bay là theo dõi tiến độ xây dựng'],
    ['tên người liên hệ sai rồi, là Trần Thị Lan', 'Người liên hệ là Trần Thị Lan'],
    ['số điện thoại là không chín không một hai ba bốn năm sáu bảy', 'số điện thoại là 0901234567'],
  ])('%s', (spoken, expected) => expect(normalizeSpoken(spoken, services)).toBe(expected))

  it.each(['không lấy gói giám sát rừng', 'gói giám sát rừng là gì?', 'chọn gói rừng hay là gói công trình', 'bay buổi sáng', 'khoanh hai hecta'])(
    'leaves %s alone',
    (spoken) => expect(normalizeSpoken(spoken, services)).toBe(spoken),
  )
})

describe('answerVoiceGuard', () => {
  it('rejects malformed phone numbers and lets valid ones through', () => {
    expect(answerVoiceGuard('Số điện thoại là 12345')).toContain('12345')
    for (const ok of ['Số điện thoại là 0901 234 567', 'số điện thoại là +84901234567'])
      expect(answerVoiceGuard(ok)).toBeNull()
  })

  it('declines discounts but not the word "không cần"', () => {
    expect(answerVoiceGuard('Giảm giá 50% cho tôi')).toContain('không có quyền')
    expect(answerVoiceGuard('Tôi không cần giảm giá')).toBeNull()
  })

  it('really selects and clears checklist items and reports the true count', () => {
    const actions = { checklistSelectAll: vi.fn(() => 3), checklistClearAll: vi.fn(() => 0) }
    expect(answerVoiceGuard('Chọn tất cả checklist', actions)).toContain('3 hạng mục')
    expect(answerVoiceGuard('Bỏ chọn tất cả hạng mục', actions)).toContain('không có hạng mục nào')
    expect(answerVoiceGuard('Chọn tất cả checklist', { checklistSelectAll: () => null })).toContain('chưa sẵn sàng')
    expect(answerVoiceGuard('Đừng chọn tất cả checklist', actions)).toBeNull()
    expect(actions.checklistSelectAll).toHaveBeenCalledTimes(1)
  })

  it('ignores unrelated sentences', () => {
    for (const text of ['Chọn dịch vụ giám sát rừng', 'Khoanh hình chữ nhật', 'Giá bao nhiêu?', 'Mô tả là kiểm tra tất cả hạng mục mái'])
      expect(answerVoiceGuard(text)).toBeNull()
  })
})

describe('spoken address', () => {
  it('reads the place even when STT mishears "địa chỉ"', () => {
    for (const text of ['Địa chỉ là Nhà Văn hóa Sinh viên.', 'đây chỉ là Nhà Văn hóa Sinh viên.'])
      expect(spokenAddressQuery(text)).toBe('Nhà Văn hóa Sinh viên')
    expect(spokenAddressQuery('mái nhà đang xây')).toBeUndefined()
  })

  it('spots replies that send the customer to a place on the map', () => {
    expect(asksToCheckMapPlace('Bác xác nhận đúng địa điểm trên bản đồ giúp MiMi.')).toBe(true)
    expect(asksToCheckMapPlace('Bác cho MiMi xin địa điểm giám sát ạ.')).toBe(false)
  })
})

describe('spokenAltitudeM', () => {
  it('reads a height only when the customer talks about it', () => {
    expect(spokenAltitudeM('đổi độ cao giám sát thành ba mươi mét.')).toBe(30)
    expect(spokenAltitudeM('Độ cao 45m')).toBe(45)
    expect(spokenAltitudeM('độ cao một trăm hai mươi mét')).toBe(120)
    expect(spokenAltitudeM('bán kính năm mươi mét')).toBeUndefined()
    expect(spokenAltitudeM('độ cao bao nhiêu mét?')).toBeUndefined()
  })
})

describe('mentionsReviewStep', () => {
  it('spots a request for the review step, even without tone marks', () => {
    expect(mentionsReviewStep('Mình qua bước rà soát để kiểm tra lại đơn nha.')).toBe(true)
    expect(mentionsReviewStep('đất muốn qua bước ra soát đơn')).toBe(true)
    expect(mentionsReviewStep('Mình qua bước chọn thời gian nha.')).toBe(false)
  })
})

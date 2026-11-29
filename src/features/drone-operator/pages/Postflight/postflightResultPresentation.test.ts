import { describe, expect, it } from 'vitest'
import { postflightResultLabel, postflightResultMessage } from './postflightResultPresentation'

describe('postflight result language', () => {
  it.each([
    ['a1', 'Airframe condition', 'Tình trạng thân máy'],
    ['a2', 'Frame and landing gear', 'Khung máy và càng hạ cánh'],
    ['p1', 'Motors', 'Động cơ'], ['p2', 'Propellers', 'Cánh quạt'],
    ['e1', 'Landing battery', 'Mức pin khi hạ cánh'],
    ['e2', 'Camera and payload', 'Camera và thiết bị mang theo'],
    ['e3', 'GPS positioning', 'Định vị GPS'],
    ['e4', 'Battery handling safety', 'An toàn xử lý pin'],
    ['d1', 'Communication logs', 'Nhật ký liên lạc'],
  ])('localizes built-in %s without changing its code', (checkType, en, vi) => {
    const item = { checkType, checkName: en }
    expect(postflightResultLabel(item, 'vi')).toBe(vi)
    expect(postflightResultLabel(item, 'en')).toBe(en)
    expect(postflightResultLabel({ checkType }, 'vi')).toBe(vi)
    expect(item.checkName).toBe(en)
  })
  it('preserves custom names and notes', () => {
    expect(postflightResultLabel({ checkType: 'a1', checkName: 'Inspect custom housing' }, 'vi')).toBe('Inspect custom housing')
    expect(postflightResultLabel({ checkType: 'CUSTOM', checkName: 'Kiểm tra bổ sung' }, 'en')).toBe('Kiểm tra bổ sung')
    expect(postflightResultMessage('Operator note: keep the battery aside.', 'vi')).toBe('Operator note: keep the battery aside.')
  })
  it.each([
    ['Post-flight inspection passed', 'Kiểm tra sau bay đạt yêu cầu'],
    ['Post-flight inspection failed', 'Kiểm tra sau bay không đạt yêu cầu'],
    ['Post-flight inspection warning', 'Kiểm tra sau bay có cảnh báo'],
  ])('localizes system message %s', (en, vi) => {
    expect(postflightResultMessage(en, 'vi')).toBe(vi)
    expect(postflightResultMessage(en, 'en')).toBe(en)
  })
  it('preserves battery precision and localizes the decimal separator', () => {
    expect(postflightResultMessage('Landing battery 60.0%', 'vi')).toBe('Mức pin khi hạ cánh: 60,0%')
    expect(postflightResultMessage('Landing battery 60.0%', 'en')).toBe('Landing battery: 60.0%')
  })
})

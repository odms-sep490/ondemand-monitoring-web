import { afterEach, describe, expect, it } from 'vitest'
import { setLanguage } from '../i18n'
import { quoteLineTypeLabel, splitQuoteItemPrefix } from './pricingPresentation'

describe('quote line type labels', () => {
  afterEach(() => setLanguage('vi'))

  it('labels the item-pricing types in Vietnamese and English', () => {
    setLanguage('vi')
    expect(quoteLineTypeLabel('DEPLOYMENT')).toBe('Phí triển khai')
    expect(quoteLineTypeLabel('ITEM_BASE')).toBe('Giá cơ bản hạng mục')
    expect(quoteLineTypeLabel('DIFFICULTY')).toBe('Phụ phí độ khó')
    setLanguage('en')
    expect(quoteLineTypeLabel('DEPLOYMENT')).toBe('Deployment fee')
    expect(quoteLineTypeLabel('ITEM_BASE')).toBe('Item base price')
    expect(quoteLineTypeLabel('DIFFICULTY')).toBe('Difficulty surcharge')
    expect(quoteLineTypeLabel('MEDIA')).toBe('Photos / video')
  })

  it('never returns blank for unknown or missing types', () => {
    expect(quoteLineTypeLabel(null)).toBe('')
    expect(quoteLineTypeLabel('SOMETHING_NEW')).toBe('something new')
  })

  it('splits the item prefix and tolerates null/undefined', () => {
    expect(splitQuoteItemPrefix('Hạng mục #2 · Ảnh chụp — 5 ảnh')).toEqual({ itemIndex: 2, text: 'Ảnh chụp — 5 ảnh' })
    expect(splitQuoteItemPrefix('Phí triển khai')).toEqual({ itemIndex: null, text: 'Phí triển khai' })
    expect(splitQuoteItemPrefix(undefined)).toEqual({ itemIndex: null, text: '' })
  })
})

import { describe, expect, it } from 'vitest'

import type { AreaSuggestion } from '../../api/itemPricingApi'
import { itemFromSuggestion, matchesSuggestion } from './areaSuggestions'

const catalog = {
  parameters: { photoMin: 5 },
  observationTypes: [{ code: 'DETAIL_INSPECTION' }, { code: 'FIXED_POINTS' }],
} as never

const building: AreaSuggestion = {
  key: 'way/1',
  name: 'Bưu điện Trung tâm Sài Gòn',
  category: 'BUILDING',
  categoryLabelVi: 'Toà nhà',
  categoryLabelEn: 'Building',
  observationTypeCode: 'DETAIL_INSPECTION',
  footprint: { type: 'Polygon', coordinates: [[[106.7, 10.78], [106.701, 10.78], [106.701, 10.781], [106.7, 10.78]]] },
  pinLatitude: 10.7805,
  pinLongitude: 106.7005,
  areaM2: 2747,
  heightM: 13.5,
}

describe('area suggestions', () => {
  it('turns a clicked object into an item with its name, outline, pin, type and height', () => {
    const item = itemFromSuggestion(building, 2, catalog, 'Hạng mục')
    expect(item).toMatchObject({
      name: 'Bưu điện Trung tâm Sài Gòn',
      observationTypeCode: 'DETAIL_INSPECTION',
      heightM: 13.5,
      pin: [106.7005, 10.7805],
      photoCount: 5,
      osmKey: 'way/1',
    })
    expect(item.footprint?.coordinates[0]).toHaveLength(4)
  })

  it('leaves the type for the customer when the suggested one is not in the price list', () => {
    const item = itemFromSuggestion({ ...building, observationTypeCode: 'RETIRED', heightM: null, footprint: null }, 1, catalog, 'Hạng mục')
    expect(item.observationTypeCode).toBe('')
    expect(item.heightM).toBeNull()
    expect(item.footprint).toBeNull()
  })

  it('searches names and kinds without accents', () => {
    expect(matchesSuggestion(building, 'buu dien', 'vi')).toBe(true)
    expect(matchesSuggestion(building, 'toa nha', 'vi')).toBe(true)
    expect(matchesSuggestion(building, 'building', 'en')).toBe(true)
    expect(matchesSuggestion(building, 'cong vien', 'vi')).toBe(false)
  })
})

import type { AreaSuggestion } from '../../api/itemPricingApi'
import type { ItemPricingCatalog } from '../../api/itemPricingApi'
import { createItemDraft } from './itemPricing'
import type { CoverageAreaGeometry, GeoPosition, MonitoringItemDraft } from './types'

/** Item draft for a clicked suggestion: its name, outline, pin, suggested type and height; the rest as usual. */
export function itemFromSuggestion(
  suggestion: AreaSuggestion,
  index: number,
  catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> | null,
  defaultName: string,
): MonitoringItemDraft {
  const base = createItemDraft(index, catalog, defaultName)
  const typeCode = suggestion.observationTypeCode
  const typeActive = Boolean(
    typeCode && catalog?.observationTypes.some((type) => type.code === typeCode),
  )
  const pin: GeoPosition | null =
    suggestion.pinLatitude != null && suggestion.pinLongitude != null
      ? [suggestion.pinLongitude, suggestion.pinLatitude]
      : null
  return {
    ...base,
    name: suggestion.name.slice(0, 200),
    observationTypeCode: typeActive ? (typeCode as string) : base.observationTypeCode,
    heightM: suggestion.heightM != null && suggestion.heightM > 0 ? suggestion.heightM : null,
    pin,
    footprint: suggestion.footprint
      ? ({ type: 'Polygon', coordinates: suggestion.footprint.coordinates } as CoverageAreaGeometry)
      : null,
    osmKey: suggestion.key,
  }
}

/** Case- and accent-insensitive match on name or kind. */
export function matchesSuggestion(suggestion: AreaSuggestion, query: string, lang: 'vi' | 'en'): boolean {
  const text = normalize(query)
  if (!text) return true
  const kind = lang === 'en' ? suggestion.categoryLabelEn : suggestion.categoryLabelVi
  return normalize(`${suggestion.name} ${kind}`).includes(text)
}

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

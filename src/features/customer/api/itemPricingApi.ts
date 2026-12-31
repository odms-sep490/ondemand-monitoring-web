import type { Clip } from '../lib/createOrder/clips'
import { apiRequest } from '../../../shared/api/httpClient'

/** Customer item-based pricing contract (BE `ItemPricingCatalogDto`). Amounts are whole VND. */
export type ItemPricingParameters = {
  deployFee: number
  areaFreeHa: number
  areaStepHa: number
  areaStepPrice: number
  heightFreeM: number
  heightPricePerM: number
  heightMaxM: number
  photoPrice: number
  photoMin: number
  clipPrice: number
  clipBlockSeconds: number
  clipBlockPrice: number
}

export type ObservationTypeInfo = {
  code: string
  nameVi: string
  nameEn: string
  description?: string | null
  basePrice: number
}

export type DifficultyInfo = {
  code: string
  nameVi: string
  nameEn: string
  coefficient: number
}

export type ItemPricingCatalog = {
  /** False until an administrator saves a price list; lists are then empty and `parameters` null. */
  configured?: boolean
  configVersion: number
  currency: string
  parameters: ItemPricingParameters
  observationTypes: ObservationTypeInfo[]
  difficultyLevels: DifficultyInfo[]
  defaultDifficultyCode?: string | null
}

export type FootprintPolygon = { type: 'Polygon'; coordinates: number[][][] }

export type PreviewItem = {
  observationTypeCode: string
  /** Null = the object has no height (no height surcharge). */
  heightM: number | null
  photoCount: number
  photos?: Array<{ description: string }>
  clips: Clip[]
  /** Optional outline inside the area; informational, never changes the price. */
  footprint?: FootprintPolygon
}

/**
 * `areaPolygon` is the same GeoJSON Polygon as order creation's monitoringArea.polygon; the server measures it
 * itself and ignores `areaHa`. `areaHa` is only a fallback when no polygon is sent.
 */
export type PreviewRequest = {
  areaPolygon?: FootprintPolygon
  areaHa?: number
  items: PreviewItem[]
}

export type BreakdownLine = {
  code: string
  labelVi: string
  labelEn: string
  spec?: string | null
  quantity: number
  unit?: string | null
  /** English spec/unit; absent or null on older lines. */
  specEn?: string | null
  unitEn?: string | null
  unitPrice: number
  amount: number
  level: 'ORDER' | 'ITEM'
  /** 1-based for ITEM lines; null for ORDER lines. */
  itemIndex?: number | null
}

export type ItemSubtotal = {
  itemIndex: number
  observationTypeCode?: string
  subtotal: number
}

export type ItemPricingBreakdown = {
  configVersion: number
  currency: string
  areaHa?: number
  lines: BreakdownLine[]
  orderLevelSubtotal: number
  itemSubtotals: ItemSubtotal[]
  subtotalBeforeVat: number
  vatConfirmed: boolean
  vatNoteVi?: string | null
  vatNoteEn?: string | null
}

export type ItemFootprintArea = {
  /** 1-based, same order as the request items. */
  itemIndex: number
  footprintAreaM2: number | null
}

export type PreviewResponse = {
  configVersion: number
  /** Hectares actually priced (computed by the server from `areaPolygon` when one was sent). */
  areaHa?: number
  breakdown: ItemPricingBreakdown
  itemFootprints?: ItemFootprintArea[]
}

/** A named OpenStreetMap object inside the drawn area, offered as a ready-made item. */
export type AreaSuggestion = {
  key: string
  name: string
  category: string
  categoryLabelVi: string
  categoryLabelEn: string
  /** Suggested by the Admin mapping; null when the Admin left this kind unmapped. */
  observationTypeCode: string | null
  /** GeoJSON Polygon cut to the drawn area; null for point objects (towers, masts...). */
  footprint: { type: 'Polygon'; coordinates: [number, number][][] } | null
  pinLatitude: number | null
  pinLongitude: number | null
  areaM2: number | null
  heightM: number | null
}

export type AreaSuggestionStatus = 'OK' | 'DISABLED' | 'AREA_TOO_LARGE' | 'UNAVAILABLE'

export type AreaSuggestionResult = { status: AreaSuggestionStatus; items: AreaSuggestion[] }

export const itemPricingApi = {
  areaSuggestions: (areaPolygon: unknown, signal?: AbortSignal) =>
    apiRequest<AreaSuggestionResult>('/api/item-pricing/area-suggestions', {
      method: 'POST',
      body: { areaPolygon },
      signal,
    }),
  catalog: (signal?: AbortSignal) =>
    apiRequest<ItemPricingCatalog>('/api/item-pricing/catalog', { signal }),
  preview: (body: PreviewRequest, signal?: AbortSignal) =>
    apiRequest<PreviewResponse>('/api/item-pricing/preview', {
      method: 'POST',
      body,
      signal,
    }),
}

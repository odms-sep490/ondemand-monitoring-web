// Item-based pricing of an order, as returned by the backend order DTO
// (`monitoringArea`, `monitoringItems`, `itemPricing`) and by
// `PUT /api/manager/orders/{orderId}/monitoring-items/{itemId}/difficulty`.

export type MonitoringAreaInfo = {
  name: string | null
  polygon: Record<string, unknown> | null
  areaHa: number | null
}

export type ItemPricingLine = {
  code: string
  labelVi: string
  labelEn: string
  spec: string | null
  quantity: number
  unit: string
  /** English spec/unit; absent or null on older lines. */
  specEn?: string | null
  unitEn?: string | null
  unitPrice: number
  amount: number
  level: 'ORDER' | 'ITEM'
  /** 1-based for ITEM lines, null for ORDER lines. */
  itemIndex: number | null
}

export type MonitoringItemInfo = {
  id: string
  index: number
  name: string | null
  observationTypeCode: string
  heightM: number | null
  pinLatitude: number | null
  pinLongitude: number | null
  footprint: Record<string, unknown> | null
  footprintAreaM2: number | null
  monitoringDescription: string | null
  referenceImageUrl: string | null
  photoCount: number
  /** Absent on responses from before photo descriptions. */
  photos?: Array<{ id?: string; description?: string | null }>
  clipSeconds: number[]
  /** Absent on responses from before clip descriptions. */
  clips?: import('../../customer/lib/createOrder/clips').Clip[]
  difficultyCode: string
  difficultyReason: string | null
  lines: ItemPricingLine[]
  subtotal: number
  /** Added by an applied supplementary quote. */
  supplementary?: boolean
  supplementaryQuoteId?: string | null
}

export type ItemPricingBreakdown = {
  configVersion: number
  currency: string
  areaHa: number | null
  lines: ItemPricingLine[]
  orderLevelSubtotal: number
  itemSubtotals: Array<{
    itemIndex: number
    observationTypeCode: string
    subtotal: number
  }>
  subtotalBeforeVat: number
  vatConfirmed: boolean
  vatNoteVi: string | null
  vatNoteEn: string | null
}

export type ItemPricingInfo = {
  configVersion: number
  currency: string
  total: number
  breakdown: ItemPricingBreakdown
}

export type ItemDifficultyRequest = {
  difficultyCode: string
  reason?: string | null
}

export type ItemDifficultyUpdate = {
  items: MonitoringItemInfo[]
  pricing: ItemPricingInfo
}

/** One selectable difficulty level (`GET /api/item-pricing/catalog`). */
export type DifficultyLevelOption = {
  code: string
  nameVi: string
  nameEn: string
  coefficient: number
}

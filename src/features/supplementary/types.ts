// Supplementary quotes of item-based orders (BE `SupplementaryQuoteRequest` / `SupplementaryQuoteResponse`).
import type { Clip } from '../customer/lib/createOrder/clips'
import type { MonitoringItemPayload } from '../customer/api/customerApi'
import type { CoverageAreaGeometry } from '../customer/lib/createOrder/types'
import type { ItemPricingLine } from '../manager/types/itemPricing'

export const CHANGE_CATEGORIES = [
  'CUSTOMER_REQUEST',
  'SCOPE_EXTENSION',
  'COMPANY_FAULT',
  'WEATHER_RESCHEDULE',
  'EXTRA_SHOTS_BY_STAFF',
] as const
export type ChangeCategory = (typeof CHANGE_CATEGORIES)[number]
export const BILLABLE_CATEGORIES: ReadonlySet<ChangeCategory> = new Set(['CUSTOMER_REQUEST', 'SCOPE_EXTENSION'])

export type SupplementaryQuoteStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'

export type SupplementaryItemRequest = {
  kind: 'NEW_ITEM' | 'ITEM_INCREMENT'
  newItem?: MonitoringItemPayload
  difficultyCode?: string
  difficultyReason?: string
  targetItemId?: string
  addPhotoCount?: number
  /** One entry per extra photo with what to shoot; required by the server when saving. */
  addPhotos?: Array<{ description: string }>
  addClips?: Clip[]
}

export type SupplementaryQuoteRequest = {
  reason: string
  changeCategory: ChangeCategory
  items: SupplementaryItemRequest[]
  /** The whole new monitoring area; it must cover the current one. */
  areaExpansion?: { polygon: CoverageAreaGeometry }
}

export type SupplementaryAreaExpansion = {
  polygon: CoverageAreaGeometry
  previousPolygon: CoverageAreaGeometry
  previousAreaHa: number
  areaHa: number
  amount: number
}

/** Stored item as returned by the server: unused fields are null. */
export type SupplementaryQuoteItem = {
  position: number
  kind: 'NEW_ITEM' | 'ITEM_INCREMENT'
  newItem: MonitoringItemPayload | null
  difficultyCode: string | null
  difficultyReason: string | null
  targetItemId: string | null
  addPhotoCount: number | null
  addPhotos?: Array<{ id?: string; description?: string | null }> | null
  addClipSeconds: number[] | null
  addClips?: Clip[] | null
  amount: number
}

export type SupplementaryQuote = {
  id: string
  orderId: string
  number: number
  status: SupplementaryQuoteStatus
  changeCategory: ChangeCategory
  billable: boolean
  reason: string
  rejectReason: string | null
  createdByRole: string
  total: number
  currency: string
  lines: ItemPricingLine[]
  items: SupplementaryQuoteItem[]
  paymentStatus: string | null
  awaitingPayment: boolean
  applied: boolean
  createdAt: string
  sentAt: string | null
  areaExpansion?: SupplementaryAreaExpansion | null
  /** Money arrived after the quote was cancelled; the company has to give it back. */
  refundRequired?: boolean
}

/** Price of an unsaved request (BE `SupplementaryQuotePreviewResponse`). */
export type SupplementaryPreview = {
  total: number
  currency: string
  lines: ItemPricingLine[]
  items: { position: number; amount: number }[]
  areaExpansion: { previousAreaHa: number; areaHa: number; amount: number } | null
  billable: boolean
  pricedWith: 'ORDER_LOCKED_PRICES'
  configVersion: number
}

/** A preview needs no reason yet. */
export type SupplementaryPreviewRequest = Omit<SupplementaryQuoteRequest, 'reason'>

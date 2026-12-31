import type { UpdateMonitoringPayload } from '../../api/customerApi'
import type { ItemPricingCatalog } from '../../api/itemPricingApi'
import { fromStoredPhotos } from '../createOrder/photos'
import { toClips } from '../createOrder/clips'
import { isValidCoverageArea } from '../createOrder/coverageGeometry'
import {
  ITEM_LIMITS,
  toAreaPolygon,
  toOrderItems,
  validateItem,
} from '../createOrder/itemPricing'
import type {
  CoverageAreaGeometry,
  MonitoringItemDraft,
} from '../createOrder/types'
import type { OrderDetailView } from './types'

const EDITABLE_STATUSES = ['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO']
const ISSUED_QUOTES = ['APPROVED', 'ACCEPTED_BY_CUSTOMER']

/** Mirrors the server rule: items change only while the order is under review and no quote has been issued. */
export function isMonitoringLocked(
  status: string,
  quoteStatus: string | null | undefined,
  hasInvoice: boolean,
): boolean {
  return (
    !EDITABLE_STATUSES.includes(status) ||
    hasInvoice ||
    ISSUED_QUOTES.includes(quoteStatus ?? '')
  )
}

function asPolygon(value: unknown): CoverageAreaGeometry | null {
  const geometry = value as CoverageAreaGeometry | null | undefined
  return geometry && isValidCoverageArea(geometry) ? geometry : null
}

export function orderMonitoringArea(order: OrderDetailView) {
  return asPolygon(order.monitoringArea?.polygon ?? order.coverageArea)
}

/** Stored items as editor drafts; each draft keeps the server id. */
export function toItemDrafts(order: OrderDetailView): MonitoringItemDraft[] {
  return [...(order.monitoringItems ?? [])]
    .sort((a, b) => a.index - b.index)
    .map((item) => ({
      id: item.id,
      name: item.name ?? '',
      observationTypeCode: item.observationTypeCode,
      heightM: item.heightM,
      noHeight: item.heightM == null,
      pin:
        item.pinLatitude != null && item.pinLongitude != null
          ? [item.pinLongitude, item.pinLatitude]
          : null,
      footprint: asPolygon(item.footprint),
      monitoringDescription: item.monitoringDescription ?? '',
      referenceImageUrl: item.referenceImageUrl ?? '',
      photoCount: item.photoCount,
      photoDescriptions: fromStoredPhotos(item.photos, item.photoCount),
      clips: toClips(item.clips, item.clipSeconds),
    }))
}

/**
 * The current catalog plus any observation type the order still uses but that is no longer offered: the server
 * prices it from the order's locked price list, so the editor must keep showing it.
 */
export function catalogForOrder(
  catalog: ItemPricingCatalog | null,
  order: Pick<OrderDetailView, 'monitoringItems'>,
): ItemPricingCatalog | null {
  if (!catalog) return null
  const known = new Set(catalog.observationTypes.map((type) => type.code))
  const extra = new Map<string, ItemPricingCatalog['observationTypes'][number]>()
  for (const item of order.monitoringItems ?? []) {
    const code = item.observationTypeCode
    if (known.has(code)) continue
    const base = item.lines.find((line) => line.code === 'ITEM_BASE')
    extra.set(code, {
      code,
      nameVi: base?.labelVi.replace(/^Giá cơ bản: /, '') ?? code,
      nameEn: base?.labelEn.replace(/^Base price: /, '') ?? code,
      basePrice: base?.unitPrice ?? 0,
    })
  }
  return extra.size
    ? { ...catalog, observationTypes: [...catalog.observationTypes, ...extra.values()] }
    : catalog
}

/**
 * Whether the edit can be sent. Limits of the *current* price list are not applied to values the order already
 * has, since the server checks against the order's locked list.
 */
export function canSaveMonitoring(
  items: MonitoringItemDraft[],
  area: CoverageAreaGeometry | null,
  catalog: ItemPricingCatalog | null,
  original: MonitoringItemDraft[],
): boolean {
  if (!catalog || !area || !isValidCoverageArea(area)) return false
  if (items.length === 0 || items.length > ITEM_LIMITS.maxItems) return false
  const before = new Map(original.map((item) => [item.id, item]))
  return items.every((item) => {
    const old = before.get(item.id)
    return validateItem(item, area, catalog).every(
      (issue) =>
        (issue === 'heightMax' && old?.heightM === item.heightM) ||
        (issue === 'photoMin' && old?.photoCount === item.photoCount),
    )
  })
}

/** PUT body: existing items carry their id, new ones do not. No prices are ever sent. */
export function toMonitoringUpdate(
  areaName: string | null | undefined,
  area: CoverageAreaGeometry,
  items: MonitoringItemDraft[],
  existingIds: ReadonlySet<string>,
): UpdateMonitoringPayload {
  return {
    monitoringArea: {
      ...(areaName ? { name: areaName } : {}),
      polygon: toAreaPolygon(area)!,
    },
    monitoringItems: toOrderItems(items).map((payload, index) => {
      const { id } = items[index]
      return existingIds.has(id) ? { id, ...payload } : payload
    }),
  }
}

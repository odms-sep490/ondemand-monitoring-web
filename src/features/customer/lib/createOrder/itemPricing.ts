import type {
  BreakdownLine,
  ItemPricingBreakdown,
  ItemPricingCatalog,
  ItemPricingParameters,
  PreviewRequest,
} from '../../api/itemPricingApi'
import { coverageAreaMetrics } from './coverageGeometry'
import {
  footprintToGeoJson,
  isFootprintInsideArea,
  isValidFootprint,
} from './footprint'
import type {
  CoverageAreaGeometry,
  GeoPosition,
  MonitoringItemDraft,
} from './types'

/** Debounce between the last edit and the live quotation request. */
export const QUOTE_DEBOUNCE_MS = 300

const BOUNDARY_TOLERANCE = 1e-9

function onSegment(point: GeoPosition, a: GeoPosition, b: GeoPosition) {
  const cross =
    (point[1] - a[1]) * (b[0] - a[0]) - (point[0] - a[0]) * (b[1] - a[1])
  if (Math.abs(cross) > BOUNDARY_TOLERANCE) return false
  return (
    point[0] >= Math.min(a[0], b[0]) - BOUNDARY_TOLERANCE &&
    point[0] <= Math.max(a[0], b[0]) + BOUNDARY_TOLERANCE &&
    point[1] >= Math.min(a[1], b[1]) - BOUNDARY_TOLERANCE &&
    point[1] <= Math.max(a[1], b[1]) + BOUNDARY_TOLERANCE
  )
}

/** Ray-casting point-in-polygon on the exterior ring ([lng, lat]); the boundary counts as inside. */
export function isPinInsideArea(
  pin: GeoPosition | null | undefined,
  area: CoverageAreaGeometry | null | undefined,
): boolean {
  const ring = area?.coordinates?.[0]
  if (!pin || !ring || ring.length < 4) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]
    const b = ring[j]
    if (onSegment(pin, a, b)) return true
    const crosses =
      a[1] > pin[1] !== b[1] > pin[1] &&
      pin[0] < ((b[0] - a[0]) * (pin[1] - a[1])) / (b[1] - a[1]) + a[0]
    if (crosses) inside = !inside
  }
  return inside
}

/** Monitoring area in hectares (4 decimals, the precision the server stores), or null when no valid area. */
export function areaToHectares(
  area: CoverageAreaGeometry | null | undefined,
): number | null {
  const metrics = coverageAreaMetrics(area)
  if (!metrics || metrics.areaM2 <= 0) return null
  return Number((metrics.areaM2 / 10_000).toFixed(4))
}

/** An item is priceable once it has a type, a positive height and non-negative quantities. */
export function isItemPriceable(item: MonitoringItemDraft): boolean {
  return (
    Boolean(item.observationTypeCode) &&
    item.heightM !== null &&
    Number.isFinite(item.heightM) &&
    item.heightM > 0 &&
    Number.isInteger(item.photoCount) &&
    item.photoCount >= 0 &&
    item.clipSeconds.every((s) => Number.isInteger(s) && s >= 1)
  )
}

export type PreviewPlan = {
  request: PreviewRequest
  /** Item id per request item, so server `itemIndex` (1-based) maps back to a draft. */
  itemIds: string[]
}

/** Request body for POST /api/item-pricing/preview, or null while there is nothing to price. */
export function buildPreviewPlan(
  area: CoverageAreaGeometry | null | undefined,
  items: MonitoringItemDraft[],
): PreviewPlan | null {
  const areaHa = areaToHectares(area)
  const priceable = items.filter(isItemPriceable)
  if (areaHa === null || priceable.length === 0) return null
  return {
    request: {
      areaHa,
      items: priceable.map((item) => ({
        observationTypeCode: item.observationTypeCode,
        heightM: item.heightM as number,
        photoCount: item.photoCount,
        clipSeconds: [...item.clipSeconds],
        // Only a well-formed footprint inside the area is sent; an invalid one is shown as an error instead.
        ...(item.footprint &&
        isValidFootprint(item.footprint) &&
        isFootprintInsideArea(item.footprint, area)
          ? { footprint: footprintToGeoJson(item.footprint) }
          : {}),
      })),
    },
    itemIds: priceable.map((item) => item.id),
  }
}

export type ItemIssue =
  | 'name'
  | 'type'
  | 'height'
  | 'heightMax'
  | 'geometry'
  | 'pinOutside'
  | 'footprintInvalid'
  | 'footprintOutside'
  | 'photoMin'
  | 'clip'
  | 'description'

/** Per-item validation against the area and the catalog parameters (no numbers hardcoded). */
export function validateItem(
  item: MonitoringItemDraft,
  area: CoverageAreaGeometry | null | undefined,
  catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> | null,
): ItemIssue[] {
  const issues: ItemIssue[] = []
  if (!item.name.trim()) issues.push('name')
  if (
    !item.observationTypeCode ||
    (catalog &&
      !catalog.observationTypes.some((t) => t.code === item.observationTypeCode))
  )
    issues.push('type')
  if (item.heightM === null || !Number.isFinite(item.heightM) || item.heightM <= 0)
    issues.push('height')
  else if (catalog && item.heightM > catalog.parameters.heightMaxM)
    issues.push('heightMax')
  if (!item.pin && !item.footprint) issues.push('geometry')
  if (item.pin && !isPinInsideArea(item.pin, area)) issues.push('pinOutside')
  if (item.footprint) {
    if (!isValidFootprint(item.footprint)) issues.push('footprintInvalid')
    else if (!isFootprintInsideArea(item.footprint, area))
      issues.push('footprintOutside')
  }
  if (catalog && item.photoCount < catalog.parameters.photoMin)
    issues.push('photoMin')
  if (item.clipSeconds.some((s) => !Number.isInteger(s) || s < 1))
    issues.push('clip')
  if (!item.monitoringDescription.trim()) issues.push('description')
  return issues
}

export function areItemsValid(
  items: MonitoringItemDraft[],
  area: CoverageAreaGeometry | null | undefined,
  catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> | null,
): boolean {
  return (
    items.length > 0 &&
    catalog !== null &&
    items.every((item) => validateItem(item, area, catalog).length === 0)
  )
}

/** Media the items ask for, used for the deliverable requirement. */
export function itemMediaTotals(items: MonitoringItemDraft[]) {
  return {
    images: items.reduce((sum, item) => sum + item.photoCount, 0),
    videos: items.reduce((sum, item) => sum + item.clipSeconds.length, 0),
  }
}

export function newItemId(): string {
  return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function createItemDraft(
  index: number,
  catalog: Pick<ItemPricingCatalog, 'parameters'> | null,
  name: string,
): MonitoringItemDraft {
  return {
    id: newItemId(),
    name: `${name} ${index}`,
    observationTypeCode: '',
    heightM: null,
    pin: null,
    footprint: null,
    monitoringDescription: '',
    referenceImageUrl: '',
    photoCount: catalog?.parameters.photoMin ?? 0,
    clipSeconds: [],
  }
}

/** `POST /api/orders` monitoringItems; quantities, geometry and notes only (the server prices). */
export function toOrderItems(items: MonitoringItemDraft[]) {
  return items.map((item) => ({
    name: item.name.trim(),
    observationTypeCode: item.observationTypeCode,
    heightM: item.heightM as number,
    pinLatitude: item.pin ? item.pin[1] : undefined,
    pinLongitude: item.pin ? item.pin[0] : undefined,
    footprint: footprintToGeoJson(item.footprint),
    monitoringDescription: item.monitoringDescription.trim() || undefined,
    referenceImageUrl: item.referenceImageUrl.trim() || undefined,
    photoCount: item.photoCount,
    clipSeconds: [...item.clipSeconds],
  }))
}

export type QuoteRowKind = 'order' | 'itemHeader' | 'line' | 'subtotal'

export type QuoteRow = {
  key: string
  kind: QuoteRowKind
  label: string
  spec: string
  quantity: number | null
  unit: string
  unitPrice: number | null
  amount: number | null
  itemId?: string
  itemIndex?: number
}

/**
 * Flattens a server breakdown into table rows: order-level lines first, then for every item a header,
 * its lines and its subtotal. Amounts are copied as received; nothing is recomputed on the client.
 */
export function mapBreakdownToRows(
  breakdown: ItemPricingBreakdown,
  itemIds: string[],
  itemNames: Record<string, string>,
  lang: 'vi' | 'en',
  labels: { itemSubtotal: string; itemFallback: (index: number) => string },
): QuoteRow[] {
  const label = (line: BreakdownLine) =>
    (lang === 'vi' ? line.labelVi : line.labelEn) || line.labelVi || line.code
  const toRow = (line: BreakdownLine, kind: QuoteRowKind, i: number): QuoteRow => ({
    key: `${line.level}-${line.itemIndex ?? 0}-${line.code}-${i}`,
    kind,
    label: label(line),
    spec: line.spec ?? '',
    quantity: line.quantity,
    unit: line.unit ?? '',
    unitPrice: line.unitPrice,
    amount: line.amount,
    itemIndex: line.itemIndex ?? undefined,
  })
  const rows: QuoteRow[] = []
  breakdown.lines
    .filter((line) => line.level === 'ORDER')
    .forEach((line, i) => rows.push(toRow(line, 'order', i)))
  const indexes = [
    ...new Set([
      ...breakdown.itemSubtotals.map((s) => s.itemIndex),
      ...breakdown.lines
        .filter((l) => l.level === 'ITEM' && l.itemIndex != null)
        .map((l) => l.itemIndex as number),
    ]),
  ].sort((a, b) => a - b)
  for (const index of indexes) {
    const itemId = itemIds[index - 1]
    const name = (itemId && itemNames[itemId]?.trim()) || labels.itemFallback(index)
    rows.push({
      key: `header-${index}`,
      kind: 'itemHeader',
      label: name,
      spec: '',
      quantity: null,
      unit: '',
      unitPrice: null,
      amount: null,
      itemId,
      itemIndex: index,
    })
    breakdown.lines
      .filter((l) => l.level === 'ITEM' && l.itemIndex === index)
      .forEach((line, i) => rows.push({ ...toRow(line, 'line', i), itemId }))
    const subtotal = breakdown.itemSubtotals.find((s) => s.itemIndex === index)
    rows.push({
      key: `subtotal-${index}`,
      kind: 'subtotal',
      label: labels.itemSubtotal,
      spec: '',
      quantity: null,
      unit: '',
      unitPrice: null,
      amount: subtotal?.subtotal ?? null,
      itemId,
      itemIndex: index,
    })
  }
  return rows
}

const VND = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
})

/** VND with the vi-VN locale in both languages, as the quotation is a Vietnamese commercial document. */
export function formatVnd(value: number | null | undefined): string {
  return VND.format(Number(value ?? 0))
}

export function formatQuantity(value: number | null | undefined): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(
    Number(value ?? 0),
  )
}

/** Parameters surfaced to the "how costs are computed" copy, formatted for display only. */
export type ExplanationFigures = {
  deployFee: string
  areaFreeHa: string
  areaStepHa: string
  areaStepPrice: string
  heightFreeM: string
  heightPricePerM: string
  heightMaxM: string
  photoPrice: string
  photoMin: string
  clipPrice: string
  clipBlockSeconds: string
  clipBlockPrice: string
}

export function explanationFigures(p: ItemPricingParameters): ExplanationFigures {
  return {
    deployFee: formatVnd(p.deployFee),
    areaFreeHa: formatQuantity(p.areaFreeHa),
    areaStepHa: formatQuantity(p.areaStepHa),
    areaStepPrice: formatVnd(p.areaStepPrice),
    heightFreeM: formatQuantity(p.heightFreeM),
    heightPricePerM: formatVnd(p.heightPricePerM),
    heightMaxM: formatQuantity(p.heightMaxM),
    photoPrice: formatVnd(p.photoPrice),
    photoMin: formatQuantity(p.photoMin),
    clipPrice: formatVnd(p.clipPrice),
    clipBlockSeconds: formatQuantity(p.clipBlockSeconds),
    clipBlockPrice: formatVnd(p.clipBlockPrice),
  }
}

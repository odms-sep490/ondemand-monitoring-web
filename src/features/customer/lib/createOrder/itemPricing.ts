import type {
  BreakdownLine,
  ItemPricingBreakdown,
  ItemPricingCatalog,
  ItemPricingParameters,
  FootprintPolygon,
  PreviewRequest,
} from '../../api/itemPricingApi'
import { CLIP_DESCRIPTION_MAX, toClipPayload } from './clips'
import { PHOTO_DESCRIPTION_MAX, photoDescriptionsOf, toPhotoPayload } from './photos'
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

/** Limits the server enforces on an order's items; the form mirrors them so problems show before submitting. */
export const ITEM_LIMITS = {
  maxItems: 100,
  nameMax: 200,
  descriptionMax: 2000,
  photoMax: 1000,
  clipsMax: 20,
  clipSecondsMax: 3600,
} as const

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

/** Height as sent to the server: null when the customer ticked "no height". */
export function itemHeight(item: MonitoringItemDraft): number | null {
  return item.noHeight ? null : item.heightM
}

function hasValidHeight(item: MonitoringItemDraft): boolean {
  return Boolean(item.noHeight) || (item.heightM !== null && Number.isFinite(item.heightM) && item.heightM > 0)
}

/** An item is priceable once it has a type, a positive height (or "no height") and non-negative quantities. */
export function isItemPriceable(item: MonitoringItemDraft): boolean {
  return (
    Boolean(item.observationTypeCode) &&
    hasValidHeight(item) &&
    Number.isInteger(item.photoCount) &&
    item.photoCount >= 0 &&
    item.photoCount <= ITEM_LIMITS.photoMax &&
    item.clips.length <= ITEM_LIMITS.clipsMax &&
    item.clips.every(
      ({ seconds, description }) =>
        Number.isInteger(seconds) &&
        seconds >= 1 &&
        seconds <= ITEM_LIMITS.clipSecondsMax &&
        description.trim().length <= CLIP_DESCRIPTION_MAX,
    )
  )
}

/** The polygon exactly as order creation sends it (monitoringArea.polygon), or null when there is no ring. */
export function toAreaPolygon(
  area: CoverageAreaGeometry | null | undefined,
): FootprintPolygon | null {
  if (!area?.coordinates?.[0]?.length) return null
  return { type: 'Polygon', coordinates: area.coordinates }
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
  const areaPolygon = toAreaPolygon(area)
  const priceable = items.filter(isItemPriceable)
  if (areaHa === null || priceable.length === 0 || items.length > ITEM_LIMITS.maxItems)
    return null
  return {
    request: {
      // The server measures the polygon itself (same as order creation); areaHa is a fallback only.
      ...(areaPolygon ? { areaPolygon } : { areaHa }),
      items: priceable.map((item) => ({
        observationTypeCode: item.observationTypeCode,
        heightM: itemHeight(item),
        photoCount: item.photoCount,
        photos: toPhotoPayload(item),
        clips: toClipPayload(item.clips),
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
  | 'nameTooLong'
  | 'type'
  | 'height'
  | 'heightMax'
  | 'geometry'
  | 'pinOutside'
  | 'footprintInvalid'
  | 'footprintOutside'
  | 'photoMin'
  | 'photoMax'
  | 'clip'
  | 'clipMax'
  | 'clipCount'
  | 'clipDescriptionTooLong'
  | 'clipDescription'
  | 'photoDescription'
  | 'photoDescriptionTooLong'
  | 'description'
  | 'descriptionTooLong'

/** Per-item validation against the area and the catalog parameters (no numbers hardcoded). */
export function validateItem(
  item: MonitoringItemDraft,
  area: CoverageAreaGeometry | null | undefined,
  catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> | null,
): ItemIssue[] {
  const issues: ItemIssue[] = []
  if (!item.name.trim()) issues.push('name')
  else if (item.name.trim().length > ITEM_LIMITS.nameMax) issues.push('nameTooLong')
  if (
    !item.observationTypeCode ||
    (catalog &&
      !catalog.observationTypes.some((t) => t.code === item.observationTypeCode))
  )
    issues.push('type')
  if (!hasValidHeight(item))
    issues.push('height')
  else if (!item.noHeight && catalog && item.heightM !== null && item.heightM > catalog.parameters.heightMaxM)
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
  if (item.photoCount > ITEM_LIMITS.photoMax) issues.push('photoMax')
  if (item.clips.length > ITEM_LIMITS.clipsMax) issues.push('clipCount')
  if (item.clips.some(({ seconds }) => !Number.isInteger(seconds) || seconds < 1))
    issues.push('clip')
  if (item.clips.some(({ seconds }) => Number.isInteger(seconds) && seconds > ITEM_LIMITS.clipSecondsMax))
    issues.push('clipMax')
  if (item.clips.some(({ description }) => description.trim().length > CLIP_DESCRIPTION_MAX))
    issues.push('clipDescriptionTooLong')
  if (!item.monitoringDescription.trim()) issues.push('description')
  else if (item.monitoringDescription.trim().length > ITEM_LIMITS.descriptionMax)
    issues.push('descriptionTooLong')
  if (item.clips.some(({ description }) => !description.trim())) issues.push('clipDescription')
  const photoTexts = photoDescriptionsOf(item)
  if (photoTexts.some((text) => !text.trim())) issues.push('photoDescription')
  if (photoTexts.some((text) => text.trim().length > PHOTO_DESCRIPTION_MAX))
    issues.push('photoDescriptionTooLong')
  return issues
}

export type QuoteBlocker = { kind: 'quotePending' } | { kind: 'quoteError' }

/**
 * Why the customer cannot leave the quotation step yet: the items are valid and the area is priceable, but
 * the server quotation is not the fresh result for the current items (still calculating, or failed).
 */
export function getQuoteBlocker(
  itemsValid: boolean,
  area: CoverageAreaGeometry | null | undefined,
  status: 'idle' | 'loading' | 'ready' | 'error',
): QuoteBlocker | null {
  if (!itemsValid || areaToHectares(area) === null || status === 'ready') return null
  return status === 'error' ? { kind: 'quoteError' } : { kind: 'quotePending' }
}

export type ItemsBlocker =
  | { kind: 'catalogLoading' }
  | { kind: 'catalogError' }
  | { kind: 'notConfigured' }
  | { kind: 'empty' }
  | { kind: 'tooMany' }
  | { kind: 'invalid'; itemId: string; itemIndex: number; issue: ItemIssue }
  | QuoteBlocker

/**
 * The first reason the customer cannot leave the items step, or null when they can: the price list is not
 * available, there is no item, an item is invalid (which one, and why), or the quotation is not fresh.
 */
export function getItemsBlocker(input: {
  items: MonitoringItemDraft[]
  area: CoverageAreaGeometry | null | undefined
  catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> | null
  catalogLoading: boolean
  catalogError: boolean
  /** No price list exists yet. */
  notConfigured?: boolean
  quoteStatus: 'idle' | 'loading' | 'ready' | 'error'
}): ItemsBlocker | null {
  const { items, area, catalog } = input
  if (input.notConfigured) return { kind: 'notConfigured' }
  if (!catalog) return input.catalogError ? { kind: 'catalogError' } : { kind: 'catalogLoading' }
  if (items.length === 0) return { kind: 'empty' }
  if (items.length > ITEM_LIMITS.maxItems) return { kind: 'tooMany' }
  for (const [index, item] of items.entries()) {
    const issue = validateItem(item, area, catalog)[0]
    if (issue) return { kind: 'invalid', itemId: item.id, itemIndex: index + 1, issue }
  }
  return getQuoteBlocker(true, area, input.quoteStatus)
}

export function areItemsValid(
  items: MonitoringItemDraft[],
  area: CoverageAreaGeometry | null | undefined,
  catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> | null,
): boolean {
  return (
    items.length > 0 &&
    items.length <= ITEM_LIMITS.maxItems &&
    catalog !== null &&
    items.every((item) => validateItem(item, area, catalog).length === 0)
  )
}

/** Media the items ask for, used for the deliverable requirement. */
export function itemMediaTotals(items: MonitoringItemDraft[]) {
  return {
    images: items.reduce((sum, item) => sum + item.photoCount, 0),
    videos: items.reduce((sum, item) => sum + item.clips.length, 0),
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
    clips: [],
  }
}

/** `POST /api/orders` monitoringItems; quantities, geometry and notes only (the server prices). */
export function toOrderItems(items: MonitoringItemDraft[]) {
  return items.map((item) => {
    // An outlined item is located at its first corner when it has no pin of its own.
    const position = item.pin ?? (item.footprint?.coordinates[0]?.[0] as GeoPosition | undefined)
    return {
      name: item.name.trim(),
      observationTypeCode: item.observationTypeCode,
      heightM: itemHeight(item),
      pinLatitude: position?.[1],
      pinLongitude: position?.[0],
      footprint: footprintToGeoJson(item.footprint),
      monitoringDescription: item.monitoringDescription.trim() || undefined,
      referenceImageUrl: item.referenceImageUrl.trim() || undefined,
      photoCount: item.photoCount,
      photos: toPhotoPayload(item),
      clips: toClipPayload(item.clips),
    }
  })
}

type LineTexts = Pick<BreakdownLine, 'spec' | 'unit' | 'specEn' | 'unitEn'>

/** Spec of a price line in the UI language; older lines only have the Vietnamese one. */
export function lineSpec(line: LineTexts, lang: 'vi' | 'en'): string {
  return (lang === 'en' && line.specEn) || line.spec || ''
}

export function lineUnit(line: LineTexts, lang: 'vi' | 'en'): string {
  return (lang === 'en' && line.unitEn) || line.unit || ''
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
    spec: lineSpec(line, lang),
    quantity: line.quantity,
    unit: lineUnit(line, lang),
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

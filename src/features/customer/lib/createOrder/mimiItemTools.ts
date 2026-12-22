/**
 * MiMi item tools: add / update / remove monitoring items and read the live quotation.
 *
 * Boundaries (enforced here, not in the prompt):
 * - MiMi never sets a price, a difficulty or a pin/footprint; amounts are read from the preview
 *   result already held by the wizard, and the geometry is placed by the customer on the map.
 * - Quantities are validated against the admin-managed catalog passed at runtime (photo minimum,
 *   maximum height, known observation types); nothing is hardcoded.
 */
import type {
  ItemPricingBreakdown,
  ItemPricingCatalog,
  ObservationTypeInfo,
} from '../../api/itemPricingApi'
import { getLanguage, type Language } from '../../../../shared/i18n'
import { CLIP_DESCRIPTION_MAX, type Clip } from './clips'
import { createItemDraft, formatQuantity, formatVnd, ITEM_LIMITS, validateItem } from './itemPricing'
import { mimiItemMessages } from './mimiItemTools.messages'
import type { FormState, MonitoringItemDraft } from './types'

/** What the assistant can read from the wizard's live quotation (structurally the `ItemQuoteState`). */
export type MimiQuoteSnapshot = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  breakdown: ItemPricingBreakdown | null
  /** Item id per server `itemIndex - 1`. */
  itemIds: string[]
}

export type MimiItemContext = {
  catalog: ItemPricingCatalog | null
  quote: MimiQuoteSnapshot | null
  lang?: Language
}

export type ItemFields = {
  name?: string
  /** An observation type code, or words from its name ("mái nhà", "solar roof"). */
  observationType?: string
  heightM?: number
  photoCount?: number
  /** The item's whole clip list. */
  clips?: Clip[]
  /** Clips to append to the ones the item has. */
  addClips?: Clip[]
  description?: string
}

/** Points at an item by its 1-based position in the list or by (part of) its name. */
export type ItemRef = { itemIndex?: number; itemName?: string }

export type AddItemAction = { type: 'add_item' } & ItemFields
export type UpdateItemAction = { type: 'update_item' } & ItemRef & ItemFields
export type RemoveItemAction = { type: 'remove_item' } & ItemRef
export type ReadQuoteAction = { type: 'read_quote' }
export type ItemToolAction = AddItemAction | UpdateItemAction | RemoveItemAction | ReadQuoteAction

export const ITEM_TOOL_ACTION_TYPES = ['add_item', 'update_item', 'remove_item', 'read_quote'] as const

export type ItemToolResult = { form: FormState; ok: boolean; message: string }

/* ------------------------------------------------------------------ */
/* Schema check                                                        */
/* ------------------------------------------------------------------ */

function cleanString(value: unknown, max: number): string | undefined | null {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return undefined
  return text.length <= max ? text : null
}

const isClipSeconds = (s: unknown): s is number =>
  typeof s === 'number' && Number.isInteger(s) && s >= 1 && s <= ITEM_LIMITS.clipSecondsMax

function parseClips(value: unknown): Clip[] | null {
  if (!Array.isArray(value) || value.length > ITEM_LIMITS.clipsMax) return null
  const clips: Clip[] = []
  for (const entry of value as unknown[]) {
    const { seconds, description } = (entry ?? {}) as Record<string, unknown>
    const text = cleanString(description, CLIP_DESCRIPTION_MAX)
    if (!isClipSeconds(seconds) || text === null) return null
    clips.push({ seconds, description: text ?? '' })
  }
  return clips
}

function parseFields(value: Record<string, unknown>): ItemFields | null {
  const fields: ItemFields = {}
  const name = cleanString(value.name, 200)
  const observationType = cleanString(value.observationType, 200)
  const description = cleanString(value.description, 2000)
  if (name === null || observationType === null || description === null) return null
  if (name) fields.name = name
  if (observationType) fields.observationType = observationType
  if (description) fields.description = description
  if (value.heightM !== undefined) {
    if (typeof value.heightM !== 'number' || !Number.isFinite(value.heightM) || value.heightM <= 0) return null
    fields.heightM = value.heightM
  }
  if (value.photoCount !== undefined) {
    if (typeof value.photoCount !== 'number' || !Number.isInteger(value.photoCount) || value.photoCount < 0 || value.photoCount > ITEM_LIMITS.photoMax) return null
    fields.photoCount = value.photoCount
  }
  // `clipSeconds` is the older shape: durations without descriptions.
  const clips =
    value.clips ??
    (Array.isArray(value.clipSeconds) ? value.clipSeconds.map((seconds) => ({ seconds })) : value.clipSeconds)
  if (clips !== undefined) {
    const parsed = parseClips(clips)
    if (!parsed) return null
    fields.clips = parsed
  }
  if (value.addClips !== undefined) {
    const parsed = parseClips(value.addClips)
    if (!parsed) return null
    fields.addClips = parsed
  }
  return fields
}

function parseRef(value: Record<string, unknown>): ItemRef | null {
  const ref: ItemRef = {}
  if (value.itemIndex !== undefined) {
    if (typeof value.itemIndex !== 'number' || !Number.isInteger(value.itemIndex) || value.itemIndex < 1) return null
    ref.itemIndex = value.itemIndex
  }
  const itemName = cleanString(value.itemName, 200)
  if (itemName === null) return null
  if (itemName) ref.itemName = itemName
  return ref
}

/** Validates an `add_item` / `update_item` / `remove_item` / `read_quote` payload; null when malformed. */
export function parseItemToolAction(raw: Record<string, unknown>): ItemToolAction | null {
  switch (raw.type) {
    case 'add_item': {
      const fields = parseFields(raw)
      return fields ? { type: 'add_item', ...fields } : null
    }
    case 'update_item': {
      const fields = parseFields(raw)
      const ref = parseRef(raw)
      if (!fields || !ref) return null
      return Object.keys(fields).length > 0 ? { type: 'update_item', ...ref, ...fields } : null
    }
    case 'remove_item': {
      const ref = parseRef(raw)
      return ref ? { type: 'remove_item', ...ref } : null
    }
    case 'read_quote':
      return { type: 'read_quote' }
    default:
      return null
  }
}

/* ------------------------------------------------------------------ */
/* Natural-language match against the catalog                          */
/* ------------------------------------------------------------------ */

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'and', 'for', 'type', 'item', 'loai', 'kieu', 'muc', 'hang', 'la', 'va',
  'cua', 'cho', 'cai', 'mot', 'nhung', 'cac',
])

function tokens(text: string): string[] {
  return normalizeText(text)
    .split(' ')
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
}

export type TypeMatch =
  | { status: 'match'; type: ObservationTypeInfo }
  | { status: 'ambiguous'; candidates: ObservationTypeInfo[] }
  | { status: 'none' }

function typeLabel(type: ObservationTypeInfo, lang: Language): string {
  return (lang === 'en' ? type.nameEn : type.nameVi) || type.nameVi || type.nameEn || type.code
}

function typeScore(query: string, type: ObservationTypeInfo): number {
  const q = normalizeText(query)
  if (!q) return 0
  const code = normalizeText(type.code)
  const names = [type.nameVi, type.nameEn].map(normalizeText).filter(Boolean)
  if (q === code || names.includes(q)) return 1000
  let best = 0
  for (const name of [...names, code]) {
    if (name.length >= 3 && q.includes(name)) best = Math.max(best, 500 + name.length)
    else if (q.length >= 3 && name.includes(q)) best = Math.max(best, 400 + q.length)
  }
  const queryTokens = tokens(query)
  if (queryTokens.length) {
    for (const name of names) {
      const nameTokens = tokens(name)
      if (!nameTokens.length) continue
      const shared = queryTokens.filter((token) => nameTokens.includes(token)).length
      if (shared === 0) continue
      const coverage = shared / Math.max(nameTokens.length, queryTokens.length)
      if (coverage >= 0.5) best = Math.max(best, Math.round(coverage * 300))
    }
  }
  return best
}

/** Matches a code or natural-language phrase against the catalog's observation types. */
export function matchObservationType(
  query: string,
  catalog: Pick<ItemPricingCatalog, 'observationTypes'>,
): TypeMatch {
  const scored = catalog.observationTypes
    .map((type) => ({ type, score: typeScore(query, type) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
  if (scored.length === 0) return { status: 'none' }
  const top = scored[0]
  const tied = scored.filter((entry) => entry.score === top.score)
  if (tied.length > 1) return { status: 'ambiguous', candidates: tied.map((entry) => entry.type) }
  return { status: 'match', type: top.type }
}

/** Photo count the customer asked for, never below the catalog minimum. */
export function clampPhotoCount(count: number, catalog: Pick<ItemPricingCatalog, 'parameters'>): number {
  return Math.max(catalog.parameters.photoMin, Math.max(0, Math.floor(count)))
}

/* ------------------------------------------------------------------ */
/* Item references                                                     */
/* ------------------------------------------------------------------ */

type RefResult =
  | { status: 'found'; index: number }
  | { status: 'missing'; label: string }
  | { status: 'ambiguous' }

function resolveItemRef(items: MonitoringItemDraft[], ref: ItemRef): RefResult {
  if (ref.itemIndex !== undefined) {
    return ref.itemIndex >= 1 && ref.itemIndex <= items.length
      ? { status: 'found', index: ref.itemIndex - 1 }
      : { status: 'missing', label: String(ref.itemIndex) }
  }
  if (ref.itemName) {
    const wanted = normalizeText(ref.itemName)
    const exact = items.findIndex((item) => normalizeText(item.name) === wanted)
    if (exact >= 0) return { status: 'found', index: exact }
    const partial = items
      .map((item, index) => ({ index, name: normalizeText(item.name) }))
      .filter((entry) => entry.name.includes(wanted) || (entry.name.length >= 3 && wanted.includes(entry.name)))
    if (partial.length === 1) return { status: 'found', index: partial[0].index }
    return partial.length > 1 ? { status: 'ambiguous' } : { status: 'missing', label: ref.itemName }
  }
  return items.length === 1 ? { status: 'found', index: 0 } : { status: 'ambiguous' }
}

function itemNames(items: MonitoringItemDraft[]): string {
  return items.map((item, index) => `${index + 1}. ${item.name || index + 1}`).join('; ')
}

function listTypes(catalog: Pick<ItemPricingCatalog, 'observationTypes'>, lang: Language): string {
  return catalog.observationTypes.map((type) => typeLabel(type, lang)).join(', ')
}

/** What the customer still has to fill in for this item, in the customer's language. */
function neededNote(
  form: FormState,
  item: MonitoringItemDraft,
  catalog: ItemPricingCatalog,
  lang: Language,
): string {
  const m = mimiItemMessages[lang]
  const issues = validateItem(item, form.coverageArea, catalog)
  if (issues.length === 0) return ''
  const list = issues.map((issue) => m.missing[issue]).join(', ')
  const geometry = issues.some((issue) =>
    ['geometry', 'pinOutside', 'footprintInvalid', 'footprintOutside'].includes(issue),
  )
  return ` ${m.stillNeeded(list)}${geometry ? ` ${m.mapInstruction}` : ''}`
}

/* ------------------------------------------------------------------ */
/* Add / update / remove                                               */
/* ------------------------------------------------------------------ */

type Patch = Partial<MonitoringItemDraft>

type FieldOutcome = { ok: true; patch: Patch; changes: string[] } | { ok: false; message: string }

function applyFields(
  fields: ItemFields,
  catalog: ItemPricingCatalog,
  lang: Language,
  current: Clip[] = [],
): FieldOutcome {
  const m = mimiItemMessages[lang]
  const patch: Patch = {}
  const changes: string[] = []

  if (fields.name) {
    patch.name = fields.name
    changes.push(m.changeLabels.name(fields.name))
  }
  if (fields.observationType) {
    const match = matchObservationType(fields.observationType, catalog)
    if (match.status === 'none')
      return { ok: false, message: m.typeUnknown(fields.observationType, listTypes(catalog, lang)) }
    if (match.status === 'ambiguous')
      return {
        ok: false,
        message: m.typeAmbiguous(
          fields.observationType,
          match.candidates.map((type) => typeLabel(type, lang)).join(', '),
        ),
      }
    patch.observationTypeCode = match.type.code
    changes.push(m.changeLabels.type(typeLabel(match.type, lang)))
  }
  if (fields.heightM !== undefined) {
    if (!Number.isFinite(fields.heightM) || fields.heightM <= 0) return { ok: false, message: m.heightInvalid }
    if (fields.heightM > catalog.parameters.heightMaxM)
      return { ok: false, message: m.heightTooHigh(formatQuantity(catalog.parameters.heightMaxM)) }
    patch.heightM = fields.heightM
    changes.push(m.changeLabels.height(formatQuantity(fields.heightM)))
  }
  if (fields.photoCount !== undefined) {
    const photos = clampPhotoCount(fields.photoCount, catalog)
    patch.photoCount = photos
    const clamped = photos !== Math.floor(fields.photoCount)
    changes.push(
      `${m.changeLabels.photos(formatQuantity(photos))}${clamped ? ` (${m.photoClamped(formatQuantity(catalog.parameters.photoMin))})` : ''}`,
    )
  }
  if (fields.clips !== undefined || fields.addClips !== undefined) {
    // A new list without descriptions (e.g. only new durations) keeps the ones already written.
    const replaced = fields.clips?.map((clip, index) => ({
      ...clip,
      description: clip.description || current[index]?.description || '',
    }))
    const clips = [...(replaced ?? current), ...(fields.addClips ?? [])]
    if (clips.length > ITEM_LIMITS.clipsMax || !clips.every((clip) => isClipSeconds(clip.seconds)))
      return { ok: false, message: m.clipInvalid }
    patch.clips = clips
    changes.push(
      m.changeLabels.clips(
        clips.map((c) => (c.description ? `${c.seconds}s (${c.description})` : `${c.seconds}s`)).join(', '),
      ),
    )
  }
  if (fields.description) {
    patch.monitoringDescription = fields.description
    changes.push(m.changeLabels.description())
  }
  return { ok: true, patch, changes }
}

function withItems(form: FormState, items: MonitoringItemDraft[]): FormState {
  return { ...form, monitoringItems: items }
}

export function addItem(form: FormState, action: AddItemAction, ctx: MimiItemContext): ItemToolResult {
  const lang = ctx.lang ?? getLanguage()
  const m = mimiItemMessages[lang]
  if (!ctx.catalog) return { form, ok: false, message: m.catalogNotReady }
  const items = form.monitoringItems ?? []
  const outcome = applyFields(action, ctx.catalog, lang)
  if (!outcome.ok) return { form, ok: false, message: outcome.message }

  const base = createItemDraft(items.length + 1, ctx.catalog, m.defaultItemName)
  const created: MonitoringItemDraft = { ...base, ...outcome.patch }
  const type = ctx.catalog.observationTypes.find((t) => t.code === created.observationTypeCode)
  const message = [
    m.itemAdded(created.name, type ? typeLabel(type, lang) : null),
    action.photoCount !== undefined && created.photoCount !== Math.floor(action.photoCount)
      ? m.photoClampedNotice(formatQuantity(ctx.catalog.parameters.photoMin))
      : '',
    type ? '' : m.typeNeeded(listTypes(ctx.catalog, lang)),
    neededNote(form, created, ctx.catalog, lang).trim(),
  ]
    .filter(Boolean)
    .join(' ')
  return { form: withItems(form, [...items, created]), ok: true, message }
}

export function updateItem(form: FormState, action: UpdateItemAction, ctx: MimiItemContext): ItemToolResult {
  const lang = ctx.lang ?? getLanguage()
  const m = mimiItemMessages[lang]
  if (!ctx.catalog) return { form, ok: false, message: m.catalogNotReady }
  const items = form.monitoringItems ?? []
  if (items.length === 0) return { form, ok: false, message: m.noItems }
  const ref = resolveItemRef(items, action)
  if (ref.status === 'missing') return { form, ok: false, message: m.itemNotFound(ref.label) }
  if (ref.status === 'ambiguous') return { form, ok: false, message: m.needItemRef(itemNames(items)) }
  const target = items[ref.index]
  const outcome = applyFields(action, ctx.catalog, lang, target.clips)
  if (!outcome.ok) return { form, ok: false, message: outcome.message }
  if (outcome.changes.length === 0) return { form, ok: true, message: m.nothingToUpdate(target.name) }
  const updated = { ...target, ...outcome.patch }
  const next = items.map((item, index) => (index === ref.index ? updated : item))
  return {
    form: withItems(form, next),
    ok: true,
    message: `${m.itemUpdated(updated.name, outcome.changes.join(', '))}${neededNote(form, updated, ctx.catalog, lang)}`,
  }
}

export function removeItem(form: FormState, action: RemoveItemAction, ctx: MimiItemContext): ItemToolResult {
  const lang = ctx.lang ?? getLanguage()
  const m = mimiItemMessages[lang]
  const items = form.monitoringItems ?? []
  if (items.length === 0) return { form, ok: false, message: m.noItems }
  const ref = resolveItemRef(items, action)
  if (ref.status === 'missing') return { form, ok: false, message: m.itemNotFound(ref.label) }
  if (ref.status === 'ambiguous') return { form, ok: false, message: m.needItemRef(itemNames(items)) }
  const removed = items[ref.index]
  return {
    form: withItems(form, items.filter((_, index) => index !== ref.index)),
    ok: true,
    message: m.itemRemoved(removed.name),
  }
}

/* ------------------------------------------------------------------ */
/* Quotation summary (read-only)                                       */
/* ------------------------------------------------------------------ */

/**
 * Spoken/written summary of the live quotation. Every amount is copied from the preview response
 * already held by the wizard; nothing is computed from catalog numbers here.
 */
export function summarizeQuote(
  form: FormState,
  ctx: MimiItemContext,
): { ok: boolean; message: string } {
  const lang = ctx.lang ?? getLanguage()
  const m = mimiItemMessages[lang]
  const items = form.monitoringItems ?? []
  if (items.length === 0) return { ok: false, message: m.quote.noItems }
  const quote = ctx.quote
  if (!quote || quote.status === 'idle' || (!quote.breakdown && quote.status !== 'loading' && quote.status !== 'error'))
    return { ok: false, message: m.quote.notReady }
  if (quote.status === 'error') return { ok: false, message: m.quote.error }
  if (quote.status === 'loading' || !quote.breakdown) return { ok: false, message: m.quote.loading }

  const breakdown = quote.breakdown
  const label = (line: { labelVi: string; labelEn: string }) => (lang === 'en' ? line.labelEn : line.labelVi)
  const orderLines = breakdown.lines
    .filter((line) => line.level === 'ORDER')
    .map((line) => `${label(line)} ${formatVnd(line.amount)}`)
    .join('; ')
  const itemLines = breakdown.itemSubtotals
    .map((entry) => {
      const id = quote.itemIds[entry.itemIndex - 1]
      const item = items.find((candidate) => candidate.id === id)
      return `${item?.name || entry.itemIndex} ${formatVnd(entry.subtotal)}`
    })
    .join('; ')
  const skipped = items.length - breakdown.itemSubtotals.length
  const vatNote = (lang === 'en' ? breakdown.vatNoteEn : breakdown.vatNoteVi)?.trim()
  const parts = [
    m.quote.total(formatVnd(breakdown.subtotalBeforeVat)),
    orderLines ? m.quote.orderLines(orderLines) : '',
    itemLines ? m.quote.itemLines(itemLines) : '',
    skipped > 0 ? m.quote.skipped(skipped) : '',
    vatNote || (breakdown.vatConfirmed ? m.quote.vatConfirmed : m.quote.vatUnconfirmed),
    m.quote.difficulty,
  ]
  return { ok: true, message: parts.filter(Boolean).join(' ') }
}

/** Runs one item tool action against the draft. */
export function executeItemToolAction(
  form: FormState,
  action: ItemToolAction,
  ctx: MimiItemContext,
): ItemToolResult {
  switch (action.type) {
    case 'add_item':
      return addItem(form, action, ctx)
    case 'update_item':
      return updateItem(form, action, ctx)
    case 'remove_item':
      return removeItem(form, action, ctx)
    case 'read_quote':
      return { form, ...summarizeQuote(form, ctx) }
  }
}

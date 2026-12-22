// Editable form state of a supplementary quote and its conversion to / from the API shape.
import { isValidCoverageArea } from '../customer/lib/createOrder/coverageGeometry'
import { ITEM_LIMITS, toOrderItems, validateItem } from '../customer/lib/createOrder/itemPricing'
import type { ItemPricingCatalog } from '../customer/api/itemPricingApi'
import type { CoverageAreaGeometry, MonitoringItemDraft } from '../customer/lib/createOrder/types'
import type { SupplementaryItemRequest, SupplementaryQuoteItem } from './types'

export const DEFAULT_DIFFICULTY = 'BASIC'

export type Difficulty = { code: string; reason: string }
export type Increment = { photos: number; clips: number[] }

export type ExtraWork = {
  items: MonitoringItemDraft[]
  /** By draft id; missing means BASIC. */
  difficulty: Record<string, Difficulty>
  /** By existing order item id. */
  increments: Record<string, Increment>
}

export const emptyExtraWork = (): ExtraWork => ({ items: [], difficulty: {}, increments: {} })

const hasIncrement = (value: Increment) => value.photos > 0 || value.clips.length > 0

export function extraWorkCount(work: ExtraWork) {
  return work.items.length + Object.values(work.increments).filter(hasIncrement).length
}

/** Problems that block sending; `withDifficulty` is for staff, who must justify anything above BASIC. */
export function isExtraWorkValid(
  work: ExtraWork,
  area: CoverageAreaGeometry | null,
  catalog: ItemPricingCatalog | null,
  withDifficulty: boolean,
): boolean {
  if (work.items.length > 0) {
    if (!catalog || !area || !isValidCoverageArea(area)) return false
    if (work.items.some((item) => validateItem(item, area, catalog).length > 0)) return false
  }
  if (withDifficulty) {
    const unexplained = work.items.some((item) => {
      const value = work.difficulty[item.id]
      return value && value.code !== DEFAULT_DIFFICULTY && !value.reason.trim()
    })
    if (unexplained) return false
  }
  return Object.values(work.increments).every(
    (value) =>
      value.photos <= ITEM_LIMITS.photoMax &&
      value.clips.length <= ITEM_LIMITS.clipsMax &&
      value.clips.every((s) => Number.isInteger(s) && s >= 1 && s <= ITEM_LIMITS.clipSecondsMax),
  )
}

/** Quantities and geometry only; the server prices everything with the order's locked price list. */
export function toSupplementaryItems(work: ExtraWork, withDifficulty: boolean): SupplementaryItemRequest[] {
  const added = toOrderItems(work.items).map((newItem, index): SupplementaryItemRequest => {
    const value = work.difficulty[work.items[index].id]
    if (!withDifficulty || !value || value.code === DEFAULT_DIFFICULTY) return { kind: 'NEW_ITEM', newItem }
    return { kind: 'NEW_ITEM', newItem, difficultyCode: value.code, difficultyReason: value.reason.trim() }
  })
  const increments = Object.entries(work.increments)
    .filter(([, value]) => hasIncrement(value))
    .map(([targetItemId, value]): SupplementaryItemRequest => ({
      kind: 'ITEM_INCREMENT',
      targetItemId,
      addPhotoCount: value.photos,
      addClipSeconds: [...value.clips],
    }))
  return [...added, ...increments]
}

/** A stored draft back into the form. */
export function toExtraWork(items: SupplementaryQuoteItem[]): ExtraWork {
  const work = emptyExtraWork()
  for (const item of items) {
    if (item.kind === 'NEW_ITEM' && item.newItem) {
      const source = item.newItem
      const draftId = `sup-${item.position}`
      work.items.push({
        id: draftId,
        name: source.name ?? '',
        observationTypeCode: source.observationTypeCode,
        heightM: source.heightM,
        pin:
          source.pinLatitude != null && source.pinLongitude != null
            ? [source.pinLongitude, source.pinLatitude]
            : null,
        footprint: (source.footprint as CoverageAreaGeometry | null | undefined) ?? null,
        monitoringDescription: source.monitoringDescription ?? '',
        referenceImageUrl: source.referenceImageUrl ?? '',
        photoCount: source.photoCount,
        clipSeconds: [...(source.clipSeconds ?? [])],
      })
      work.difficulty[draftId] = {
        code: item.difficultyCode ?? DEFAULT_DIFFICULTY,
        reason: item.difficultyReason ?? '',
      }
    } else if (item.targetItemId) {
      work.increments[item.targetItemId] = {
        photos: item.addPhotoCount ?? 0,
        clips: [...(item.addClipSeconds ?? [])],
      }
    }
  }
  return work
}

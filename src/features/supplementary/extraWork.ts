// Editable form state of a supplementary quote and its conversion to / from the API shape.
import { PHOTO_DESCRIPTION_MAX, fromStoredPhotos, resizePhotoDescriptions } from '../customer/lib/createOrder/photos'
import { CLIP_DESCRIPTION_MAX, toClipPayload, toClips, type Clip } from '../customer/lib/createOrder/clips'
import { isValidCoverageArea } from '../customer/lib/createOrder/coverageGeometry'
import { isFootprintInsideArea } from '../customer/lib/createOrder/footprint'
import { areaToHectares, ITEM_LIMITS, toOrderItems, validateItem } from '../customer/lib/createOrder/itemPricing'
import type { ItemPricingCatalog } from '../customer/api/itemPricingApi'
import type { CoverageAreaGeometry, MonitoringItemDraft } from '../customer/lib/createOrder/types'
import type {
  SupplementaryAreaExpansion,
  SupplementaryItemRequest,
  SupplementaryQuoteItem,
  SupplementaryQuoteRequest,
} from './types'

export const DEFAULT_DIFFICULTY = 'BASIC'

export type Difficulty = { code: string; reason: string }
export type Increment = { photos: number; photoDescriptions?: string[]; clips: Clip[] }

export type ExtraWork = {
  items: MonitoringItemDraft[]
  /** By draft id; missing means BASIC. */
  difficulty: Record<string, Difficulty>
  /** By existing order item id. */
  increments: Record<string, Increment>
  /** Set while the monitoring area is being expanded: the whole new area (null while it is being redrawn). */
  expansion?: { polygon: CoverageAreaGeometry | null } | null
}

export const emptyExtraWork = (): ExtraWork => ({ items: [], difficulty: {}, increments: {} })

export type ExpansionIssue = 'incomplete' | 'notCovering' | 'notLarger'

/** Client-side mirror of the server rules; service area and size limit are left to the server. */
export function expansionIssue(
  current: CoverageAreaGeometry,
  next: CoverageAreaGeometry | null,
): ExpansionIssue | null {
  if (!next || !isValidCoverageArea(next)) return 'incomplete'
  if (!isFootprintInsideArea(current, next)) return 'notCovering'
  return (areaToHectares(next) ?? 0) > (areaToHectares(current) ?? 0) ? null : 'notLarger'
}

/** The area new items must lie in: the expanded one once requested, else the order's. */
export function effectiveArea(work: ExtraWork, area: CoverageAreaGeometry | null) {
  return work.expansion ? work.expansion.polygon : area
}

const hasIncrement = (value: Increment) => value.photos > 0 || value.clips.length > 0

export function extraWorkCount(work: ExtraWork) {
  return work.items.length + Object.values(work.increments).filter(hasIncrement).length + (work.expansion ? 1 : 0)
}

/** Problems that block sending; `withDifficulty` is for staff, who must justify anything above BASIC. */
export function isExtraWorkValid(
  work: ExtraWork,
  area: CoverageAreaGeometry | null,
  catalog: ItemPricingCatalog | null,
  withDifficulty: boolean,
  /** A live price preview runs before descriptions are typed; they are required only when saving. */
  options: { requireDescriptions?: boolean } = {},
): boolean {
  const requireDescriptions = options.requireDescriptions ?? true
  const blocking = (issues: string[]) =>
    requireDescriptions ? issues : issues.filter((issue) => issue !== 'photoDescription' && issue !== 'clipDescription')
  if (work.expansion && (!area || expansionIssue(area, work.expansion.polygon))) return false
  if (work.items.length > 0) {
    const target = effectiveArea(work, area)
    if (!catalog || !target || !isValidCoverageArea(target)) return false
    if (work.items.some((item) => blocking(validateItem(item, target, catalog)).length > 0)) return false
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
      resizePhotoDescriptions(value.photoDescriptions ?? [], value.photos).every(
        (text) => (!requireDescriptions || text.trim().length > 0) && text.trim().length <= PHOTO_DESCRIPTION_MAX,
      ) &&
      value.clips.length <= ITEM_LIMITS.clipsMax &&
      value.clips.every(
        ({ seconds, description }) =>
          Number.isInteger(seconds) &&
          seconds >= 1 &&
          seconds <= ITEM_LIMITS.clipSecondsMax &&
          (!requireDescriptions || description.trim().length > 0) &&
          description.trim().length <= CLIP_DESCRIPTION_MAX,
      ),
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
      addPhotos: resizePhotoDescriptions(value.photoDescriptions ?? [], value.photos).map((description) => ({
        description: description.trim(),
      })),
      addClips: toClipPayload(value.clips),
    }))
  return [...added, ...increments]
}

/** Items plus the requested expansion, ready for the request body. */
export function toSupplementaryWork(
  work: ExtraWork,
  withDifficulty: boolean,
): Pick<SupplementaryQuoteRequest, 'items' | 'areaExpansion'> {
  const items = toSupplementaryItems(work, withDifficulty)
  const polygon = work.expansion?.polygon
  return polygon ? { items, areaExpansion: { polygon } } : { items }
}

/** A stored draft back into the form. */
export function toExtraWork(
  items: SupplementaryQuoteItem[],
  areaExpansion?: SupplementaryAreaExpansion | null,
): ExtraWork {
  const work = emptyExtraWork()
  if (areaExpansion) work.expansion = { polygon: areaExpansion.polygon }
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
        photoDescriptions: fromStoredPhotos(source.photos, source.photoCount),
        clips: toClips(source.clips, source.clipSeconds),
      })
      work.difficulty[draftId] = {
        code: item.difficultyCode ?? DEFAULT_DIFFICULTY,
        reason: item.difficultyReason ?? '',
      }
    } else if (item.targetItemId) {
      work.increments[item.targetItemId] = {
        photos: item.addPhotoCount ?? 0,
        photoDescriptions: fromStoredPhotos(item.addPhotos, item.addPhotoCount ?? 0),
        clips: toClips(item.addClips, item.addClipSeconds),
      }
    }
  }
  return work
}

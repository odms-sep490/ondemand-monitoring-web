import type { ChecklistDeliveryAsset, ManagerChecklistDelivery } from './api'
export type DeliveryQuantityRequirement = {
  checklistId: string
  images: number
  videos: number
  total: number
}
export type DeliveryQuantityFile = { key: string; type: string }
export type DeliveryQuantityContext = {
  requirements: DeliveryQuantityRequirement[]
  fixedSelections: Record<string, DeliveryQuantityFile[]>
  minimumImages: number
  minimumVideos: number
}
export type DeliveryQuantitySummary = {
  requiredImages: number
  requiredVideos: number
  requiredFiles: number
  distinctImages: number
  distinctVideos: number
  missingImages: number
  missingVideos: number
  missingFiles: number
  checklists: {
    checklistId: string
    missingImages: number
    missingVideos: number
    missingFiles: number
  }[]
  ready: boolean
}
type Item = ManagerChecklistDelivery['checklists'][number]
export const deliveryContentKey = (asset: ChecklistDeliveryAsset) =>
  asset.contentKey ?? `id:${asset.mediaAssetId}`
export function quantityRequirement(item: Item): DeliveryQuantityRequirement {
  let images = item.minimumImageCount,
    videos = item.minimumVideoCount
  let total = images + videos
  if (!total) {
    total = item.minimumEvidenceCount
    if (item.requiredEvidenceType === 'IMAGE') images = total
    if (item.requiredEvidenceType === 'VIDEO') videos = total
    if (item.requiredEvidenceType === 'IMAGE_AND_VIDEO') {
      images = 1
      videos = 1
      total = Math.max(2, total)
    }
  }
  return { checklistId: item.orderChecklistItemId, images, videos, total }
}
export function deliveryQuantity(
  selection: { item: Item; selectedAssets: ChecklistDeliveryAsset[] }[],
  context?: DeliveryQuantityContext,
): DeliveryQuantitySummary {
  const saved = context ?? {
    requirements: selection.map((s) => quantityRequirement(s.item)),
    fixedSelections: {},
    minimumImages: 0,
    minimumVideos: 0,
  }
  const bundles = { ...saved.fixedSelections }
  for (const row of selection)
    bundles[row.item.orderChecklistItemId] = row.selectedAssets.map((a) => ({
      key: deliveryContentKey(a),
      type: a.type,
    }))
  const unique = new Map<string, DeliveryQuantityFile>()
  for (const r of saved.requirements)
    for (const f of bundles[r.checklistId] ?? [])
      if (f.type === 'IMAGE' || f.type === 'VIDEO') unique.set(f.key, f)
  const slots: { checklistId: string; type: string | null }[] = []
  for (const r of saved.requirements) {
    for (let i = 0; i < r.images; i++)
      slots.push({ checklistId: r.checklistId, type: 'IMAGE' })
    for (let i = 0; i < r.videos; i++)
      slots.push({ checklistId: r.checklistId, type: 'VIDEO' })
    for (let i = r.images + r.videos; i < r.total; i++)
      slots.push({ checklistId: r.checklistId, type: null })
  }
  const assigned = new Map<string, number>()
  const assign = (index: number, visited: Set<string>): boolean => {
    const slot = slots[index]
    for (const f of bundles[slot.checklistId] ?? []) {
      if (
        (f.type !== 'IMAGE' && f.type !== 'VIDEO') ||
        (slot.type && slot.type !== f.type) ||
        visited.has(f.key)
      )
        continue
      visited.add(f.key)
      const previous = assigned.get(f.key)
      if (previous === undefined || assign(previous, visited)) {
        assigned.set(f.key, index)
        return true
      }
    }
    return false
  }
  slots.forEach((_, i) => assign(i, new Set()))
  const matched = new Set(assigned.values())
  const checklists = saved.requirements
    .map((r) => {
      const missing = slots.filter(
        (s, i) => s.checklistId === r.checklistId && !matched.has(i),
      )
      return {
        checklistId: r.checklistId,
        missingImages: missing.filter((s) => s.type === 'IMAGE').length,
        missingVideos: missing.filter((s) => s.type === 'VIDEO').length,
        missingFiles: missing.length,
      }
    })
    .filter((r) => r.missingFiles > 0)
  const requiredImages = Math.max(
    saved.minimumImages,
    saved.requirements.reduce((n, r) => n + r.images, 0),
  )
  const requiredVideos = Math.max(
    saved.minimumVideos,
    saved.requirements.reduce((n, r) => n + r.videos, 0),
  )
  const requiredFiles = Math.max(
    saved.requirements.reduce((n, r) => n + r.total, 0),
    requiredImages + requiredVideos,
  )
  const distinctImages = [...unique.values()].filter(
    (f) => f.type === 'IMAGE',
  ).length
  const distinctVideos = [...unique.values()].filter(
    (f) => f.type === 'VIDEO',
  ).length
  const missingImages = Math.max(
    0,
    requiredImages - distinctImages,
    checklists.reduce((n, r) => n + r.missingImages, 0),
  )
  const missingVideos = Math.max(
    0,
    requiredVideos - distinctVideos,
    checklists.reduce((n, r) => n + r.missingVideos, 0),
  )
  const missingFiles = Math.max(
    0,
    requiredFiles - unique.size,
    slots.length - matched.size,
    missingImages + missingVideos,
  )
  return {
    requiredImages,
    requiredVideos,
    requiredFiles,
    distinctImages,
    distinctVideos,
    missingImages,
    missingVideos,
    missingFiles,
    checklists,
    ready: missingFiles === 0,
  }
}

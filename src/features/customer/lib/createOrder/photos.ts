/** One requested photo; the description says what to shoot so the operator and the shot list can track it. */
export const PHOTO_DESCRIPTION_MAX = 500

type WithPhotos = { photoCount: number; photoDescriptions?: string[] }

/** The item's photo descriptions, always exactly `photoCount` long (missing entries are blank). */
export function photoDescriptionsOf(item: WithPhotos): string[] {
  return resizePhotoDescriptions(item.photoDescriptions ?? [], item.photoCount)
}

export function resizePhotoDescriptions(list: ReadonlyArray<string>, count: number): string[] {
  const size = Math.max(0, Math.floor(count) || 0)
  return Array.from({ length: size }, (_, i) => list[i] ?? '')
}

/** Photos as requests send them. */
export function toPhotoPayload(item: WithPhotos): Array<{ description: string }> {
  return photoDescriptionsOf(item).map((description) => ({ description: description.trim() }))
}

/** Descriptions of stored photos; orders saved before descriptions existed only have a count. */
export function fromStoredPhotos(
  photos: ReadonlyArray<{ description?: string | null }> | null | undefined,
  count: number,
): string[] {
  return resizePhotoDescriptions((photos ?? []).map((photo) => photo.description ?? ''), photos?.length ?? count)
}

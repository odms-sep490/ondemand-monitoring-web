import { describe, expect, it } from 'vitest'

import {
  emptyExtraWork,
  expansionIssue,
  extraWorkCount,
  isExtraWorkValid,
  toExtraWork,
  toSupplementaryItems,
  toSupplementaryWork,
} from './extraWork'

const stored = {
  position: 1,
  kind: 'NEW_ITEM' as const,
  newItem: { name: 'Bồn nước', observationTypeCode: 'ROOF', heightM: 9, pinLatitude: 10.7, pinLongitude: 106.7, monitoringDescription: 'Kiểm tra', photoCount: 2, clipSeconds: [30] },
  difficultyCode: 'HARD',
  difficultyReason: 'Khuất',
  targetItemId: null,
  addPhotoCount: null,
  addClipSeconds: null,
  amount: 1,
}

describe('supplementary extra work', () => {
  it('round-trips a stored draft, keeping pin and difficulty for staff only', () => {
    const work = toExtraWork([stored])
    expect(toSupplementaryItems(work, true)[0]).toMatchObject({
      kind: 'NEW_ITEM',
      difficultyCode: 'HARD',
      difficultyReason: 'Khuất',
      newItem: { pinLatitude: 10.7, pinLongitude: 106.7, photoCount: 2 },
    })
    expect(toSupplementaryItems(work, false)[0].difficultyCode).toBeUndefined()
  })

  it('leaves out increments that add nothing', () => {
    const work = { ...emptyExtraWork(), increments: { a: { photos: 0, clips: [] } } }
    expect(extraWorkCount(work)).toBe(0)
    expect(toSupplementaryItems(work, false)).toEqual([])
  })
})

describe('area expansion', () => {
  const square = (size: number) => ({
    type: 'Polygon' as const,
    coordinates: [[[106.7, 10.7], [106.7 + size, 10.7], [106.7 + size, 10.7 + size], [106.7, 10.7 + size], [106.7, 10.7]]] as [number, number][][],
  })

  it('requires the new area to cover the current one and be larger', () => {
    expect(expansionIssue(square(0.001), square(0.002))).toBeNull()
    expect(expansionIssue(square(0.002), square(0.001))).toBe('notCovering')
    expect(expansionIssue(square(0.001), square(0.001))).toBe('notLarger')
    expect(expansionIssue(square(0.001), null)).toBe('incomplete')
  })

  it('sends the polygon only while expanding and reads it back from a draft', () => {
    expect(toSupplementaryWork(emptyExtraWork(), false)).toEqual({ items: [] })
    const work = toExtraWork([], {
      polygon: square(0.002), previousPolygon: square(0.001), previousAreaHa: 1, areaHa: 4, amount: 0,
    })
    expect(toSupplementaryWork(work, false)).toEqual({ items: [], areaExpansion: { polygon: square(0.002) } })
    expect(isExtraWorkValid(work, square(0.001), null, false)).toBe(true)
    expect(isExtraWorkValid(work, square(0.003), null, false)).toBe(false)
  })
})

describe('clip descriptions', () => {
  it('reads descriptions from a draft and sends them back', () => {
    const clip = { seconds: 30, description: 'quay mái' }
    const work = toExtraWork([
      { ...stored, newItem: { ...stored.newItem, clips: [clip] } },
      { ...stored, position: 2, kind: 'ITEM_INCREMENT' as const, newItem: null, targetItemId: 'a', addPhotoCount: 0, addClipSeconds: [30], addClips: [clip] },
    ])
    const [added, increment] = toSupplementaryItems(work, false)
    expect(added.newItem?.clips).toEqual([clip])
    expect(increment.addClips).toEqual([clip])
  })
})

import { describe, expect, it } from 'vitest'

import { emptyExtraWork, extraWorkCount, toExtraWork, toSupplementaryItems } from './extraWork'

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

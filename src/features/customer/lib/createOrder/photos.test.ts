import { describe, expect, it } from 'vitest'

import { fromStoredPhotos, photoDescriptionsOf, resizePhotoDescriptions, toPhotoPayload } from './photos'

describe('photo descriptions', () => {
  it('keeps exactly one description per photo', () => {
    expect(photoDescriptionsOf({ photoCount: 3, photoDescriptions: ['a'] })).toEqual(['a', '', ''])
    expect(photoDescriptionsOf({ photoCount: 1, photoDescriptions: ['a', 'b'] })).toEqual(['a'])
    expect(resizePhotoDescriptions(['a', 'b'], 0)).toEqual([])
  })

  it('sends trimmed descriptions', () => {
    expect(toPhotoPayload({ photoCount: 2, photoDescriptions: [' mái ', 'cột'] })).toEqual([
      { description: 'mái' },
      { description: 'cột' },
    ])
  })

  it('reads stored photos, falling back to the count for older orders', () => {
    expect(fromStoredPhotos([{ description: 'mái' }, { description: null }], 2)).toEqual(['mái', ''])
    expect(fromStoredPhotos(undefined, 2)).toEqual(['', ''])
  })
})

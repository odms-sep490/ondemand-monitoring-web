import { describe, expect, it } from 'vitest'

import { computeExample } from './itemPricingExample'
import { PARAMS } from './testFixtures'

const amounts = (result: ReturnType<typeof computeExample>) =>
  Object.fromEntries(result.lines.map((line) => [line.kind, line.amount]))

describe('computeExample', () => {
  it('mirrors the backend formula for the default scenario', () => {
    const result = computeExample({ params: PARAMS, basePrice: 200, coefficient: 1.5 })
    expect(amounts(result)).toEqual({
      deploy: 100,
      area: 40, // ceil((0.8 - 0.5) / 0.25) = 2 steps
      itemBase: 200,
      height: 45, // (45 - 30) m
      difficulty: 123, // ceil((200 + 45) * 0.5)
      photos: 20,
      clips: 14,
      clipDuration: 22, // 60 s / 30 s = 2 blocks
    })
    expect(result.total).toBe(564)
  })

  it('omits difficulty at coefficient 1 and height within the free limit', () => {
    const result = computeExample({
      params: PARAMS,
      basePrice: 200,
      coefficient: 1,
      heightM: 30,
    })
    const kinds = result.lines.map((line) => line.kind)
    expect(kinds).not.toContain('difficulty')
    expect(kinds).not.toContain('height')
  })

  it('charges no area surcharge within the free area and is exact on step boundaries', () => {
    expect(amounts(computeExample({ params: PARAMS, basePrice: 0, coefficient: 1, areaHa: 0.5 })).area).toBe(0)
    expect(amounts(computeExample({ params: PARAMS, basePrice: 0, coefficient: 1, areaHa: 0.75 })).area).toBe(20)
  })

  it('bills at least the minimum photo count', () => {
    const result = computeExample({
      params: { ...PARAMS, photoMin: 12 },
      basePrice: 0,
      coefficient: 1,
    })
    expect(amounts(result).photos).toBe(24)
  })

  it('has no clip lines when there are no clips', () => {
    const result = computeExample({ params: PARAMS, basePrice: 0, coefficient: 1, clipSeconds: [] })
    expect(result.lines.map((line) => line.kind)).not.toContain('clips')
  })
})

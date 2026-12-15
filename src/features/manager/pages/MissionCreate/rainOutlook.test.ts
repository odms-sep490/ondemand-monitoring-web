import { describe, expect, it } from 'vitest'
import { rainOutlook } from './createMissionHelpers'

describe('rainOutlook', () => {
  it('reads a zero chance with no rain as dry', () => {
    expect(
      rainOutlook({
        precipitationProbabilityPercent: 0,
        precipitationMm: 0,
        weatherCode: 3,
      }),
    ).toBe('dry')
  })

  it('flags a zero chance that still reports rain', () => {
    expect(
      rainOutlook({ precipitationProbabilityPercent: 0, weatherCode: 61 }),
    ).toBe('mixed')
    expect(
      rainOutlook({
        precipitationProbabilityPercent: 5,
        precipitationMm: 0.3,
      }),
    ).toBe('mixed')
  })

  it('grades the chance of rain', () => {
    expect(rainOutlook({ precipitationProbabilityPercent: 20 })).toBe(
      'unlikely',
    )
    expect(rainOutlook({ precipitationProbabilityPercent: 30 })).toBe(
      'possible',
    )
    expect(rainOutlook({ precipitationProbabilityPercent: 60 })).toBe('likely')
    expect(rainOutlook({})).toBe('unknown')
  })
})

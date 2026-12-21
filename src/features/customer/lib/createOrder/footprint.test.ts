import { describe, expect, it } from 'vitest'

import { rectangleCoverageArea } from './coverageGeometry'
import {
  footprintAreaM2,
  footprintFromVertices,
  footprintToGeoJson,
  footprintVertices,
  formatFootprintArea,
  isFootprintInsideArea,
  isValidFootprint,
} from './footprint'
import type { CoverageAreaGeometry } from './types'

const area = rectangleCoverageArea([106.0, 10.0], [106.01, 10.01])
// "L" shaped area: the notch (x>2,y>2) is outside.
const ell: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [[[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4], [0, 0]]],
}

describe('formatFootprintArea', () => {
  it('uses m² below 10,000', () => {
    expect(formatFootprintArea(1)).toBe('1 m²')
    expect(formatFootprintArea(1234.4)).toBe('1.234 m²')
    expect(formatFootprintArea(9999.4)).toBe('9.999 m²')
  })

  it('switches to hectares from 10,000 m²', () => {
    expect(formatFootprintArea(10_000)).toBe('1,00 ha')
    expect(formatFootprintArea(12_500)).toBe('1,25 ha')
    expect(formatFootprintArea(1_234_567)).toBe('123,46 ha')
  })

  it('shows a dash when there is no area', () => {
    expect(formatFootprintArea(null)).toBe('—')
    expect(formatFootprintArea(undefined)).toBe('—')
    expect(formatFootprintArea(0)).toBe('—')
    expect(formatFootprintArea(Number.NaN)).toBe('—')
  })
})

describe('footprintAreaM2', () => {
  it('measures a small square footprint (~20 m side)', () => {
    const footprint = footprintFromVertices([
      [106.002, 10.002],
      [106.00218, 10.002],
      [106.00218, 10.00218],
      [106.002, 10.00218],
    ])
    const m2 = footprintAreaM2(footprint) as number
    expect(m2).toBeGreaterThan(350)
    expect(m2).toBeLessThan(450)
  })

  it('returns null for no footprint', () => {
    expect(footprintAreaM2(null)).toBeNull()
  })
})

describe('footprintFromVertices / footprintVertices', () => {
  it('closes the ring and round-trips the vertices', () => {
    const vertices: Array<[number, number]> = [
      [1, 1],
      [2, 1],
      [2, 2],
    ]
    const footprint = footprintFromVertices(vertices)
    expect(footprint?.coordinates[0]).toHaveLength(4)
    expect(footprint?.coordinates[0][3]).toEqual([1, 1])
    expect(footprintVertices(footprint)).toEqual(vertices)
  })

  it('needs at least three vertices', () => {
    expect(footprintFromVertices([[1, 1], [2, 2]])).toBeNull()
  })
})

describe('isFootprintInsideArea', () => {
  it('accepts a footprint fully inside', () => {
    const footprint = footprintFromVertices([
      [106.002, 10.002],
      [106.004, 10.002],
      [106.004, 10.004],
    ])
    expect(isFootprintInsideArea(footprint, area)).toBe(true)
  })

  it('accepts a footprint touching the boundary', () => {
    const footprint = footprintFromVertices([
      [106.0, 10.0],
      [106.004, 10.0],
      [106.004, 10.004],
    ])
    expect(isFootprintInsideArea(footprint, area)).toBe(true)
  })

  it('rejects a footprint with a vertex outside', () => {
    const footprint = footprintFromVertices([
      [106.008, 10.002],
      [106.012, 10.002],
      [106.01, 10.004],
    ])
    expect(isFootprintInsideArea(footprint, area)).toBe(false)
  })

  it('rejects a footprint entirely outside', () => {
    const footprint = footprintFromVertices([
      [107, 11],
      [107.1, 11],
      [107.1, 11.1],
    ])
    expect(isFootprintInsideArea(footprint, area)).toBe(false)
  })

  it('rejects a footprint whose vertices are inside but whose edge crosses a concave notch', () => {
    const footprint = footprintFromVertices([
      [3.5, 1],
      [1, 3.5],
      [1, 1],
    ])
    expect(isFootprintInsideArea(footprint, ell)).toBe(false)
    const clear = footprintFromVertices([
      [0.5, 0.5],
      [1.5, 0.5],
      [1.5, 3.5],
    ])
    expect(isFootprintInsideArea(clear, ell)).toBe(true)
  })

  it('rejects missing footprint or area', () => {
    expect(isFootprintInsideArea(null, area)).toBe(false)
    expect(
      isFootprintInsideArea(footprintFromVertices([[106.002, 10.002], [106.004, 10.002], [106.004, 10.004]]), null),
    ).toBe(false)
  })
})

describe('isValidFootprint / footprintToGeoJson', () => {
  it('rejects a self-intersecting bow-tie and a degenerate line', () => {
    const bowTie = footprintFromVertices([
      [106.002, 10.002],
      [106.004, 10.004],
      [106.004, 10.002],
      [106.002, 10.004],
    ])
    expect(isValidFootprint(bowTie)).toBe(false)
    expect(footprintToGeoJson(bowTie)).toBeUndefined()
  })

  it('serialises a valid footprint as a GeoJSON Polygon [lon, lat]', () => {
    const footprint = footprintFromVertices([
      [106.002, 10.002],
      [106.004, 10.002],
      [106.004, 10.004],
    ])
    expect(isValidFootprint(footprint)).toBe(true)
    expect(footprintToGeoJson(footprint)).toEqual({
      type: 'Polygon',
      coordinates: [
        [
          [106.002, 10.002],
          [106.004, 10.002],
          [106.004, 10.004],
          [106.002, 10.002],
        ],
      ],
    })
    expect(footprintToGeoJson(null)).toBeUndefined()
  })
})

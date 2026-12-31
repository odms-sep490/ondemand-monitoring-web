import { describe, expect, it } from 'vitest'

import type {
  ItemPricingBreakdown,
  ItemPricingCatalog,
} from '../../api/itemPricingApi'
import {
  lineSpec,
  lineUnit,
  areaToHectares,
  areItemsValid,
  buildPreviewPlan,
  getItemsBlocker,
  ITEM_LIMITS,
  formatVnd,
  isPinInsideArea,
  itemMediaTotals,
  mapBreakdownToRows,
  toOrderItems,
  validateItem,
} from './itemPricing'
import { footprintFromVertices } from './footprint'
import type { CoverageAreaGeometry, MonitoringItemDraft } from './types'

const square: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [
    [
      [106.0, 10.0],
      [106.01, 10.0],
      [106.01, 10.01],
      [106.0, 10.01],
      [106.0, 10.0],
    ],
  ],
}
// Concave "L" shape: the notch (top-right) is outside.
const ell: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [4, 0],
      [4, 2],
      [2, 2],
      [2, 4],
      [0, 4],
      [0, 0],
    ],
  ],
}

const catalog: Pick<ItemPricingCatalog, 'parameters' | 'observationTypes'> = {
  parameters: {
    deployFee: 1,
    areaFreeHa: 1,
    areaStepHa: 1,
    areaStepPrice: 1,
    heightFreeM: 1,
    heightPricePerM: 1,
    heightMaxM: 50,
    photoPrice: 1,
    photoMin: 2,
    clipPrice: 1,
    clipBlockSeconds: 30,
    clipBlockPrice: 1,
  },
  observationTypes: [
    { code: 'TOWER', nameVi: 'Cột', nameEn: 'Tower', basePrice: 1 },
  ],
}

function item(patch: Partial<MonitoringItemDraft> = {}): MonitoringItemDraft {
  return {
    id: 'a',
    name: 'Cột 1',
    observationTypeCode: 'TOWER',
    heightM: 10,
    pin: [106.005, 10.005],
    footprint: null,
    monitoringDescription: 'Kiểm tra',
    referenceImageUrl: '',
    photoCount: 2,
    clips: [{ seconds: 30, description: 'quay toàn cảnh' }],
    ...patch,
    photoDescriptions:
      patch.photoDescriptions ??
      Array.from({ length: patch.photoCount ?? 2 }, (_, i) => `ảnh ${i + 1}`),
  }
}

describe('isPinInsideArea', () => {
  it('accepts a point inside, rejects one outside', () => {
    expect(isPinInsideArea([106.005, 10.005], square)).toBe(true)
    expect(isPinInsideArea([106.02, 10.005], square)).toBe(false)
    expect(isPinInsideArea([105.99, 9.99], square)).toBe(false)
  })

  it('treats vertices and edges as inside', () => {
    expect(isPinInsideArea([106.0, 10.0], square)).toBe(true)
    expect(isPinInsideArea([106.005, 10.0], square)).toBe(true)
  })

  it('handles concave polygons', () => {
    expect(isPinInsideArea([1, 3], ell)).toBe(true)
    expect(isPinInsideArea([3, 1], ell)).toBe(true)
    expect(isPinInsideArea([3, 3], ell)).toBe(false)
  })

  it('rejects missing pin or area', () => {
    expect(isPinInsideArea(null, square)).toBe(false)
    expect(isPinInsideArea([106.005, 10.005], null)).toBe(false)
  })
})

describe('areaToHectares / buildPreviewPlan', () => {
  it('converts the polygon to hectares', () => {
    const ha = areaToHectares(square)
    expect(ha).not.toBeNull()
    expect(ha as number).toBeGreaterThan(100)
  })

  it('returns null without an area or priceable item', () => {
    expect(areaToHectares(null)).toBeNull()
    expect(buildPreviewPlan(null, [item()])).toBeNull()
    expect(buildPreviewPlan(square, [])).toBeNull()
    expect(buildPreviewPlan(square, [item({ observationTypeCode: '' })])).toBeNull()
    expect(buildPreviewPlan(square, [item({ heightM: null })])).toBeNull()
  })

  it('sends the area polygon (as order creation does) and not a client areaHa', () => {
    const plan = buildPreviewPlan(square, [item()])
    expect(plan?.request.areaPolygon).toEqual({ type: 'Polygon', coordinates: square.coordinates })
    expect(plan?.request.areaHa).toBeUndefined()
  })

  it('skips incomplete items but keeps ids aligned with request order', () => {
    const plan = buildPreviewPlan(square, [
      item({ id: 'a' }),
      item({ id: 'b', heightM: null }),
      item({ id: 'c', clips: [{ seconds: 10, description: 'quay' }, { seconds: 20, description: 'quay' }] }),
    ])
    expect(plan?.itemIds).toEqual(['a', 'c'])
    expect(plan?.request.items).toHaveLength(2)
    expect(plan?.request.items[1]).toEqual({
      observationTypeCode: 'TOWER',
      heightM: 10,
      photoCount: 2,
      photos: [{ description: 'ảnh 1' }, { description: 'ảnh 2' }],
      clips: [{ seconds: 10, description: 'quay' }, { seconds: 20, description: 'quay' }],
    })
  })
})

describe('validateItem', () => {
  it('passes a complete item', () => {
    expect(validateItem(item(), square, catalog)).toEqual([])
  })

  it('accepts "no height" instead of a height and sends the height as null', () => {
    const flat = item({ heightM: null, noHeight: true })
    expect(validateItem(flat, square, catalog)).toEqual([])
    expect(validateItem(item({ heightM: null }), square, catalog)).toContain('height')
    expect(toOrderItems([flat])[0].heightM).toBeNull()
    // A height typed before ticking is not sent once "no height" is on.
    expect(buildPreviewPlan(square, [item({ heightM: 30, noHeight: true })])?.request.items[0].heightM).toBeNull()
  })

  it('requires a description for every photo and every clip', () => {
    expect(validateItem(item({ photoDescriptions: ['mái', ' '] }), square, catalog)).toContain('photoDescription')
    expect(validateItem(item({ photoDescriptions: ['mái'] }), square, catalog)).toContain('photoDescription')
    expect(validateItem(item({ photoDescriptions: ['x'.repeat(501), 'y'] }), square, catalog)).toContain(
      'photoDescriptionTooLong',
    )
    expect(validateItem(item({ clips: [{ seconds: 30, description: ' ' }] }), square, catalog)).toContain(
      'clipDescription',
    )
  })

  it('reports each problem', () => {
    expect(
      validateItem(
        item({
          name: ' ',
          observationTypeCode: 'NOPE',
          heightM: 999,
          pin: [0, 0],
          photoCount: 1,
          clips: [{ seconds: 0, description: 'quay' }],
          monitoringDescription: '',
        }),
        square,
        catalog,
      ).sort(),
    ).toEqual(
      ['clip', 'description', 'heightMax', 'name', 'photoMin', 'pinOutside', 'type'].sort(),
    )
    expect(validateItem(item({ pin: null, heightM: null }), square, catalog)).toEqual(
      expect.arrayContaining(['geometry', 'height']),
    )
  })
})

describe('footprint in preview plan and validation', () => {
  const inside = footprintFromVertices([
    [106.002, 10.002],
    [106.004, 10.002],
    [106.004, 10.004],
    [106.002, 10.004],
  ])
  const outside = footprintFromVertices([
    [106.02, 10.002],
    [106.03, 10.002],
    [106.03, 10.004],
  ])

  it('sends a valid footprint inside the area with the preview item', () => {
    const plan = buildPreviewPlan(square, [item({ footprint: inside })])
    expect(plan?.request.items[0].footprint).toEqual(inside)
  })

  it('does not send a footprint outside the area', () => {
    const plan = buildPreviewPlan(square, [item({ footprint: outside })])
    expect(plan?.request.items[0]).not.toHaveProperty('footprint')
  })

  it('accepts a footprint-only item and flags a footprint outside the area', () => {
    expect(validateItem(item({ pin: null, footprint: inside }), square, catalog)).toEqual([])
    expect(validateItem(item({ pin: null, footprint: outside }), square, catalog)).toEqual([
      'footprintOutside',
    ])
    expect(validateItem(item({ pin: null, footprint: null }), square, catalog)).toEqual([
      'geometry',
    ])
  })

  it('flags a degenerate footprint', () => {
    const line: CoverageAreaGeometry = {
      type: 'Polygon',
      coordinates: [[[106.002, 10.002], [106.004, 10.004], [106.006, 10.006], [106.002, 10.002]]],
    }
    expect(validateItem(item({ footprint: line }), square, catalog)).toContain('footprintInvalid')
  })
})

describe('order payload helpers', () => {
  it('maps pins to lat/lng and trims text', () => {
    const [out] = toOrderItems([item({ name: ' Cột 1 ', referenceImageUrl: ' ' })])
    expect(out).toMatchObject({
      name: 'Cột 1',
      pinLongitude: 106.005,
      pinLatitude: 10.005,
      referenceImageUrl: undefined,
      photos: [{ description: 'ảnh 1' }, { description: 'ảnh 2' }],
      clips: [{ seconds: 30, description: 'quay toàn cảnh' }],
    })
  })

  it('maps the footprint to a GeoJSON polygon and omits it when absent', () => {
    const footprint = footprintFromVertices([
      [106.002, 10.002],
      [106.004, 10.002],
      [106.004, 10.004],
    ])
    const [withFootprint, without] = toOrderItems([item({ footprint }), item()])
    expect(withFootprint.footprint).toEqual(footprint)
    expect(without.footprint).toBeUndefined()
  })

  it('totals photos and clips', () => {
    expect(
      itemMediaTotals([item({ photoCount: 3, clips: [{ seconds: 10, description: 'quay' }] }), item({ photoCount: 1, clips: [{ seconds: 5, description: 'quay' }, { seconds: 6, description: 'quay' }] })]),
    ).toEqual({ images: 4, videos: 3 })
  })
})

describe('mapBreakdownToRows', () => {
  const breakdown: ItemPricingBreakdown = {
    configVersion: 1,
    currency: 'VND',
    lines: [
      { code: 'DEPLOY', labelVi: 'Triển khai', labelEn: 'Deployment', spec: '', quantity: 1, unit: 'đơn', unitPrice: 500, amount: 500, level: 'ORDER', itemIndex: null },
      { code: 'BASE', labelVi: 'Giá nền', labelEn: 'Base', spec: 'Cột', quantity: 1, unit: 'item', unitPrice: 300, amount: 300, level: 'ITEM', itemIndex: 1 },
      { code: 'PHOTO', labelVi: 'Ảnh', labelEn: 'Photos', spec: '2 ảnh', quantity: 2, unit: 'ảnh', unitPrice: 50, amount: 100, level: 'ITEM', itemIndex: 1 },
      { code: 'BASE', labelVi: 'Giá nền', labelEn: 'Base', spec: 'Nhà', quantity: 1, unit: 'item', unitPrice: 200, amount: 200, level: 'ITEM', itemIndex: 2 },
    ],
    orderLevelSubtotal: 500,
    itemSubtotals: [
      { itemIndex: 1, subtotal: 400 },
      { itemIndex: 2, subtotal: 200 },
    ],
    subtotalBeforeVat: 1100,
    vatConfirmed: false,
  }
  const labels = { itemSubtotal: 'Tạm tính item', itemFallback: (i: number) => `Item ${i}` }

  it('orders rows: order lines, then header/lines/subtotal per item', () => {
    const rows = mapBreakdownToRows(breakdown, ['x', 'y'], { x: 'Cột A' }, 'vi', labels)
    expect(rows.map((r) => r.kind)).toEqual([
      'order', 'itemHeader', 'line', 'line', 'subtotal', 'itemHeader', 'line', 'subtotal',
    ])
    expect(rows[1].label).toBe('Cột A')
    expect(rows[5].label).toBe('Item 2')
    expect(rows[4].amount).toBe(400)
    expect(rows[2].amount).toBe(300)
    expect(rows[0]).toMatchObject({ label: 'Triển khai', unitPrice: 500, quantity: 1 })
    expect(rows[1].itemId).toBe('x')
  })

  it('uses English labels', () => {
    const rows = mapBreakdownToRows(breakdown, ['x', 'y'], {}, 'en', labels)
    expect(rows[0].label).toBe('Deployment')
  })

  it('does not recompute amounts', () => {
    const odd = { ...breakdown, itemSubtotals: [{ itemIndex: 1, subtotal: 7 }] }
    const rows = mapBreakdownToRows(odd, ['x'], {}, 'vi', labels)
    expect(rows.find((r) => r.key === 'subtotal-1')?.amount).toBe(7)
  })
})

describe('formatVnd', () => {
  it('formats with the vi-VN locale', () => {
    const out = formatVnd(1500000)
    expect(out).toContain('1.500.000')
    expect(out).toMatch(/₫/)
  })
})

describe('limits mirrored from the server', () => {
  it('flags a name over 200 and a description over 2000 characters, keeping the description required', () => {
    expect(validateItem(item({ name: 'x'.repeat(200) }), square, catalog)).toEqual([])
    expect(validateItem(item({ name: 'x'.repeat(201) }), square, catalog)).toContain('nameTooLong')
    expect(validateItem(item({ monitoringDescription: 'y'.repeat(2000) }), square, catalog)).toEqual([])
    expect(validateItem(item({ monitoringDescription: 'y'.repeat(2001) }), square, catalog)).toContain('descriptionTooLong')
    expect(validateItem(item({ monitoringDescription: '   ' }), square, catalog)).toContain('description')
  })

  it('flags more than 1000 photos', () => {
    expect(validateItem(item({ photoCount: 1000 }), square, catalog)).toEqual([])
    expect(validateItem(item({ photoCount: 1001 }), square, catalog)).toContain('photoMax')
  })

  it('flags more than 20 clips and clips outside 1..3600 seconds', () => {
    expect(validateItem(item({ clips: Array(20).fill({ seconds: 10, description: 'quay' }) }), square, catalog)).toEqual([])
    expect(validateItem(item({ clips: Array(21).fill({ seconds: 10, description: 'quay' }) }), square, catalog)).toContain('clipCount')
    expect(validateItem(item({ clips: [{ seconds: 3600, description: 'quay' }] }), square, catalog)).toEqual([])
    expect(validateItem(item({ clips: [{ seconds: 3601, description: 'quay' }] }), square, catalog)).toContain('clipMax')
    expect(validateItem(item({ clips: [{ seconds: 0, description: 'quay' }] }), square, catalog)).toContain('clip')
  })

  it('accepts at most 100 items and never prices an out-of-range item', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => item({ id: `i${i}` }))
    expect(areItemsValid(many(ITEM_LIMITS.maxItems), square, catalog)).toBe(true)
    expect(areItemsValid(many(ITEM_LIMITS.maxItems + 1), square, catalog)).toBe(false)
    expect(buildPreviewPlan(square, many(ITEM_LIMITS.maxItems + 1))).toBeNull()
    expect(buildPreviewPlan(square, [item({ clips: [{ seconds: 3601, description: 'quay' }] })])).toBeNull()
    expect(buildPreviewPlan(square, [item({ photoCount: 1001 })])).toBeNull()
  })
})

describe('getItemsBlocker', () => {
  const base = { area: square, catalog, catalogLoading: false, catalogError: false, quoteStatus: 'ready' as const }

  it('reports the price list state before anything else, with loading and failed told apart', () => {
    expect(getItemsBlocker({ ...base, items: [item()], catalog: null, catalogLoading: true })).toEqual({ kind: 'catalogLoading' })
    expect(getItemsBlocker({ ...base, items: [item()], catalog: null, catalogError: true })).toEqual({ kind: 'catalogError' })
  })

  it('reports empty lists and the first invalid item with its position and issue', () => {
    expect(getItemsBlocker({ ...base, items: [] })).toEqual({ kind: 'empty' })
    expect(
      getItemsBlocker({ ...base, items: [item(), item({ id: 'b', monitoringDescription: '' }), item({ id: 'c', heightM: null })] }),
    ).toEqual({ kind: 'invalid', itemId: 'b', itemIndex: 2, issue: 'description' })
  })

  it('falls through to the quotation only when every item is valid', () => {
    expect(getItemsBlocker({ ...base, items: [item()], quoteStatus: 'loading' })).toEqual({ kind: 'quotePending' })
    expect(getItemsBlocker({ ...base, items: [item()], quoteStatus: 'error' })).toEqual({ kind: 'quoteError' })
    expect(getItemsBlocker({ ...base, items: [item()] })).toBeNull()
  })
})

describe('price line language', () => {
  const line = { spec: 'Cao 12 m', unit: 'mục', specEn: '12 m high', unitEn: 'item' }
  it('uses the English spec and unit in English', () => {
    expect([lineSpec(line, 'en'), lineUnit(line, 'en')]).toEqual(['12 m high', 'item'])
    expect([lineSpec(line, 'vi'), lineUnit(line, 'vi')]).toEqual(['Cao 12 m', 'mục'])
  })
  it('falls back to Vietnamese on older lines', () => {
    const old = { spec: 'Cao 12 m', unit: 'mục', specEn: null, unitEn: null }
    expect([lineSpec(old, 'en'), lineUnit(old, 'en')]).toEqual(['Cao 12 m', 'mục'])
  })
})

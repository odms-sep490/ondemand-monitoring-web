import { describe, expect, it } from 'vitest'

import { isMonitoringLocked, toItemDrafts, toMonitoringUpdate, orderMonitoringArea } from './monitoringEdit'
import type { OrderDetailView } from './types'

const polygon = {
  type: 'Polygon' as const,
  coordinates: [[[106.7, 10.7], [106.71, 10.7], [106.71, 10.71], [106.7, 10.71], [106.7, 10.7]] as [number, number][]],
}

const order = {
  monitoringArea: { name: 'Khu A', polygon, areaHa: 1 },
  monitoringItems: [
    { id: 'srv-2', index: 2, name: 'B', observationTypeCode: 'T', heightM: 5, pinLatitude: 10.705, pinLongitude: 106.705, footprint: null, monitoringDescription: 'b', referenceImageUrl: null, photoCount: 3, clipSeconds: [10] },
    { id: 'srv-1', index: 1, name: 'A', observationTypeCode: 'T', heightM: 4, pinLatitude: null, pinLongitude: null, footprint: polygon, monitoringDescription: 'a', referenceImageUrl: null, photoCount: 1, clipSeconds: [] },
  ],
} as unknown as OrderDetailView

describe('monitoring edit', () => {
  it('prefills drafts in item order and keeps the server ids', () => {
    const drafts = toItemDrafts(order)
    expect(drafts.map((d) => d.id)).toEqual(['srv-1', 'srv-2'])
    expect(drafts[1].pin).toEqual([106.705, 10.705])
    expect(orderMonitoringArea(order)).toEqual(polygon)
  })

  it('sends ids only for existing items and never a price or difficulty', () => {
    const drafts = toItemDrafts(order)
    const added = { ...drafts[1], id: 'item-local', name: 'C' }
    const body = toMonitoringUpdate('Khu A', polygon, [drafts[1], added], new Set(['srv-1', 'srv-2']))
    expect(body.monitoringArea).toEqual({ name: 'Khu A', polygon })
    expect(body.monitoringItems[0]).toEqual({
      id: 'srv-2', name: 'B', observationTypeCode: 'T', heightM: 5, pinLatitude: 10.705, pinLongitude: 106.705,
      footprint: undefined, monitoringDescription: 'b', referenceImageUrl: undefined, photoCount: 3,
      photos: [{ description: '' }, { description: '' }, { description: '' }], clips: [{ seconds: 10, description: '' }],
    })
    expect(body.monitoringItems[1]).not.toHaveProperty('id')
  })

  it('locks after review and once a quote is issued', () => {
    for (const status of ['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO'])
      expect(isMonitoringLocked(status, 'DRAFT', false)).toBe(false)
    expect(isMonitoringLocked('APPROVED', null, false)).toBe(true)
    expect(isMonitoringLocked('PENDING', 'APPROVED', false)).toBe(true)
    expect(isMonitoringLocked('PENDING', 'ACCEPTED_BY_CUSTOMER', false)).toBe(true)
    expect(isMonitoringLocked('PENDING', null, true)).toBe(true)
  })
})

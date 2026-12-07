import { afterEach, expect, it } from 'vitest'
import {
  HCMC_SERVICE_POLYGON,
  isCoverageInsideOperatingArea,
  isInsideOperatingArea,
  operatingAreaPolygonLatLngs,
  setOperatingBoundaries,
} from './serviceArea'

function rectangle(west: number, east: number) {
  return { coordinates: [[[west, 10], [east, 10], [east, 11], [west, 11], [west, 10]]] }
}

afterEach(() => {
  setOperatingBoundaries([{
    geometry: { coordinates: [HCMC_SERVICE_POLYGON.map(({ longitude, latitude }) => [longitude, latitude])] },
  }])
})

it('uses the configured boundaries and requires an entire request inside a single area', () => {
  setOperatingBoundaries([{ geometry: rectangle(108, 109) }, { geometry: rectangle(110, 111) }])
  expect(operatingAreaPolygonLatLngs()).toHaveLength(2)
  expect(isInsideOperatingArea({ longitude: 108, latitude: 10.5 })).toBe(true)
  expect(isInsideOperatingArea({ longitude: 106.7, latitude: 10.8 })).toBe(false)
  expect(isCoverageInsideOperatingArea(rectangle(108.2, 108.8))).toBe(true)
  expect(isCoverageInsideOperatingArea(rectangle(108.5, 110.5))).toBe(false)
  setOperatingBoundaries([])
  expect(isInsideOperatingArea({ longitude: 108.5, latitude: 10.5 })).toBe(false)
})

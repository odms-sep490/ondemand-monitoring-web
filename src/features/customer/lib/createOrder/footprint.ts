import { coverageAreaMetrics, isValidCoverageArea } from './coverageGeometry'
import type { CoverageAreaGeometry, GeoPosition } from './types'

const TOLERANCE = 1e-9
/** Item areas below this stay in m², from here on they are shown in hectares. */
export const FOOTPRINT_HA_THRESHOLD_M2 = 10_000

const m2Format = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const haFormat = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** "1.234 m²" below 10,000 m², "1,25 ha" from there on; "—" when there is no area. */
export function formatFootprintArea(areaM2: number | null | undefined): string {
  if (areaM2 == null || !Number.isFinite(areaM2) || areaM2 <= 0) return '—'
  if (areaM2 < FOOTPRINT_HA_THRESHOLD_M2) return `${m2Format.format(Math.round(areaM2))} m²`
  return `${haFormat.format(areaM2 / 10_000)} ha`
}

/** Spherical area of an item footprint in m², or null when the ring is not an area. */
export function footprintAreaM2(
  footprint: CoverageAreaGeometry | null | undefined,
): number | null {
  const metrics = coverageAreaMetrics(footprint)
  return metrics && metrics.areaM2 > 0 ? metrics.areaM2 : null
}

/** Closed ring helper: drops the closing vertex. */
export function footprintVertices(
  footprint: CoverageAreaGeometry | null | undefined,
): GeoPosition[] {
  const ring = footprint?.coordinates?.[0] ?? []
  if (ring.length < 2) return [...ring]
  const first = ring[0]
  const last = ring[ring.length - 1]
  return Math.abs(first[0] - last[0]) < TOLERANCE &&
    Math.abs(first[1] - last[1]) < TOLERANCE
    ? ring.slice(0, -1)
    : [...ring]
}

/** Builds the closed GeoJSON Polygon from the vertices the customer clicked (at least 3). */
export function footprintFromVertices(
  vertices: GeoPosition[],
): CoverageAreaGeometry | null {
  if (vertices.length < 3) return null
  const ring = vertices.map(([lng, lat]) => [lng, lat] as GeoPosition)
  ring.push([vertices[0][0], vertices[0][1]])
  return { type: 'Polygon', coordinates: [ring] }
}

function pointOnSegment(p: GeoPosition, a: GeoPosition, b: GeoPosition) {
  const cross = (p[1] - a[1]) * (b[0] - a[0]) - (p[0] - a[0]) * (b[1] - a[1])
  if (Math.abs(cross) > TOLERANCE) return false
  return (
    p[0] >= Math.min(a[0], b[0]) - TOLERANCE &&
    p[0] <= Math.max(a[0], b[0]) + TOLERANCE &&
    p[1] >= Math.min(a[1], b[1]) - TOLERANCE &&
    p[1] <= Math.max(a[1], b[1]) + TOLERANCE
  )
}

function pointInRing(p: GeoPosition, ring: number[][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i] as GeoPosition
    const b = ring[j] as GeoPosition
    if (pointOnSegment(p, a, b)) return true
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      inside = !inside
    }
  }
  return inside
}

/** True only when the two segments cross each other strictly (touching or sharing a point does not count). */
function segmentsCross(a: GeoPosition, b: GeoPosition, c: GeoPosition, d: GeoPosition) {
  const orient = (p: GeoPosition, q: GeoPosition, r: GeoPosition) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const o1 = orient(a, b, c)
  const o2 = orient(a, b, d)
  const o3 = orient(c, d, a)
  const o4 = orient(c, d, b)
  return o1 * o2 < -TOLERANCE * TOLERANCE && o3 * o4 < -TOLERANCE * TOLERANCE
}

/**
 * The footprint must lie fully inside the monitoring area: every vertex inside (boundary allowed) and no edge of
 * the footprint crossing an edge of the area, which also rejects a footprint that wraps around a concave notch.
 */
export function isFootprintInsideArea(
  footprint: CoverageAreaGeometry | null | undefined,
  area: CoverageAreaGeometry | null | undefined,
): boolean {
  const areaRing = area?.coordinates?.[0]
  const vertices = footprintVertices(footprint)
  if (!areaRing || areaRing.length < 4 || vertices.length < 3) return false
  if (!vertices.every((vertex) => pointInRing(vertex, areaRing))) return false
  for (let i = 0; i < vertices.length; i += 1) {
    const a = vertices[i]
    const b = vertices[(i + 1) % vertices.length]
    for (let j = 0; j < areaRing.length - 1; j += 1) {
      if (segmentsCross(a, b, areaRing[j] as GeoPosition, areaRing[j + 1] as GeoPosition))
        return false
    }
  }
  return true
}

/** A footprint is usable when it is a closed, non-self-intersecting ring with a real area. */
export function isValidFootprint(
  footprint: CoverageAreaGeometry | null | undefined,
): boolean {
  return isValidCoverageArea(footprint)
}

/** Request/response shape: GeoJSON Polygon [lon, lat], or undefined when the item has none. */
export function footprintToGeoJson(
  footprint: CoverageAreaGeometry | null | undefined,
): { type: 'Polygon'; coordinates: number[][][] } | undefined {
  if (!footprint || !isValidFootprint(footprint)) return undefined
  return {
    type: 'Polygon',
    coordinates: footprint.coordinates.map((ring) => ring.map(([lng, lat]) => [lng, lat])),
  }
}

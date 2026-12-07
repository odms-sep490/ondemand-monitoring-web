import type { GeoJsonPolygon } from '../types/geo'

export type CoverageAreaLatLng = [latitude: number, longitude: number]

const EARTH_RADIUS_M = 6_371_008.8
const DEG_TO_RAD = Math.PI / 180

function polygonCoordinates(value: unknown): number[][][] | null {
  if (!value || typeof value !== 'object') return null
  const geometry = value as Partial<GeoJsonPolygon>
  if (geometry.type !== 'Polygon' || !Array.isArray(geometry.coordinates)) {
    return null
  }

  const rings = geometry.coordinates
    .map((ring) => {
      if (!Array.isArray(ring)) return []
      return ring.filter(
        (position): position is number[] =>
          Array.isArray(position) &&
          position.length >= 2 &&
          typeof position[0] === 'number' &&
          Number.isFinite(position[0]) &&
          Math.abs(position[0]) <= 180 &&
          typeof position[1] === 'number' &&
          Number.isFinite(position[1]) &&
          Math.abs(position[1]) <= 90,
      )
    })
    .filter((ring) => ring.length >= 3)

  return rings.length > 0 ? rings : null
}

/** Converts GeoJSON [longitude, latitude] rings into Leaflet [latitude, longitude]. */
export function coverageAreaToLatLngRings(
  value: unknown,
): CoverageAreaLatLng[][] | null {
  const rings = polygonCoordinates(value)
  return (
    rings?.map((ring) =>
      ring.map(([longitude, latitude]) => [latitude, longitude]),
    ) ?? null
  )
}

/** Calculates an approximate spherical area, subtracting any polygon holes. */
export function coverageAreaSquareMeters(value: unknown): number | null {
  const rings = polygonCoordinates(value)
  if (!rings) return null

  const area = rings.reduce((total, ring, index) => {
    let sum = 0
    for (let pointIndex = 0; pointIndex < ring.length; pointIndex += 1) {
      const [longitude1, latitude1] = ring[pointIndex]
      const [longitude2, latitude2] = ring[(pointIndex + 1) % ring.length]
      sum +=
        (longitude2 - longitude1) *
        DEG_TO_RAD *
        (2 +
          Math.sin(latitude1 * DEG_TO_RAD) +
          Math.sin(latitude2 * DEG_TO_RAD))
    }
    const ringArea = Math.abs((sum * EARTH_RADIUS_M ** 2) / 2)
    return total + (index === 0 ? ringArea : -ringArea)
  }, 0)

  return area > 0 ? area : null
}

/** Uses the drawn area before the legacy stored radius. */
export function coverageRadiusMeters(
  geometry: unknown,
  fallback?: number | null,
): number | null {
  const area = coverageAreaSquareMeters(geometry)
  if (area !== null) return Math.sqrt(area / Math.PI)
  return fallback != null && Number.isFinite(fallback) && fallback > 0
    ? fallback
    : null
}

function haversineMeters(first: number[], second: number[]): number {
  const lat1 = first[1] * DEG_TO_RAD
  const lat2 = second[1] * DEG_TO_RAD
  const dLat = lat2 - lat1
  const dLon = (second[0] - first[0]) * DEG_TO_RAD
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/** Length of the outer boundary, summing ground distances between vertices. */
export function coveragePerimeterMeters(value: unknown): number | null {
  const outer = polygonCoordinates(value)?.[0]
  if (!outer) return null
  let total = 0
  for (let index = 0; index < outer.length; index += 1) {
    total += haversineMeters(outer[index], outer[(index + 1) % outer.length])
  }
  return total > 0 ? total : null
}

export type CoverageAreaStats = {
  areaM2: number
  perimeterM: number
  /** Radius of the circle with the same area (the stored radius for legacy circles). */
  radiusM: number
}

/** Area, perimeter and equivalent radius of a drawn area, or of a legacy circle. */
export function coverageAreaStats(
  geometry: unknown,
  fallbackRadiusM?: number | null,
): CoverageAreaStats | null {
  const areaM2 = coverageAreaSquareMeters(geometry)
  const perimeterM = coveragePerimeterMeters(geometry)
  if (areaM2 !== null && perimeterM !== null) {
    return { areaM2, perimeterM, radiusM: Math.sqrt(areaM2 / Math.PI) }
  }
  if (
    fallbackRadiusM == null ||
    !Number.isFinite(fallbackRadiusM) ||
    fallbackRadiusM <= 0
  ) {
    return null
  }
  return {
    areaM2: Math.PI * fallbackRadiusM ** 2,
    perimeterM: 2 * Math.PI * fallbackRadiusM,
    radiusM: fallbackRadiusM,
  }
}

export function formatAreaM2(areaM2: number): string {
  if (areaM2 >= 10_000) return `${(areaM2 / 10_000).toFixed(2)} ha`
  return `${Math.round(areaM2).toLocaleString()} m²`
}

export function formatLengthM(lengthM: number): string {
  return lengthM >= 1_000
    ? `${(lengthM / 1_000).toFixed(2)} km`
    : `${Math.round(lengthM).toLocaleString()} m`
}

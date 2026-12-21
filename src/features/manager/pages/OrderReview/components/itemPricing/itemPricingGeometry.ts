import { coverageAreaToLatLngRings } from '../../../../../../shared/lib/coverageArea'
import type { MonitoringItemInfo } from '../../../../types/itemPricing'

export type LatLng = [number, number]

/** Leaflet-ready [lat, lng] rings of the order's monitoring area; null when absent/invalid. */
export function areaRings(polygon: unknown): LatLng[][] | null {
  const rings = coverageAreaToLatLngRings(polygon)
  return rings && rings.length > 0 ? (rings as LatLng[][]) : null
}

export function itemRings(item: MonitoringItemInfo): LatLng[][] | null {
  return areaRings(item.footprint)
}

export function itemPin(item: MonitoringItemInfo): LatLng | null {
  const { pinLatitude: lat, pinLongitude: lng } = item
  return typeof lat === 'number' && typeof lng === 'number' ? [lat, lng] : null
}

/** True when there is anything to draw. */
export function hasMapGeometry(
  polygon: unknown,
  items: readonly MonitoringItemInfo[],
) {
  return (
    areaRings(polygon) != null ||
    items.some((item) => itemPin(item) != null || itemRings(item) != null)
  )
}

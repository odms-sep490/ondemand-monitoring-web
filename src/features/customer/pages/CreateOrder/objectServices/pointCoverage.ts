import {
  isLocationInsideCoverageArea,
  isPointInPolygon,
} from '../../../../../shared/lib/serviceArea'
import { polygons, type Geometry } from '../objects/draft'
import type { Application } from './contract'

export function coversPoint(
  g: Geometry,
  p: Application['focusPoints'][number],
) {
  return polygons(g).some(
    ({ coordinates: [shell, ...holes] }) =>
      isLocationInsideCoverageArea(p, { coordinates: [shell] }) &&
      !holes.some((ring) => {
        // PostGIS ST_Covers includes the boundary of an interior ring.
        if (
          !isPointInPolygon(
            p,
            ring.map(([longitude, latitude]) => ({ longitude, latitude })),
          )
        )
          return false
        return !ring.some(([x, y], i) => {
          const [u, v] = ring[(i + 1) % ring.length]
          return (
            Math.abs((p.longitude - x) * (v - y) - (p.latitude - y) * (u - x)) <
              1e-12 &&
            p.longitude >= Math.min(x, u) &&
            p.longitude <= Math.max(x, u) &&
            p.latitude >= Math.min(y, v) &&
            p.latitude <= Math.max(y, v)
          )
        })
      }),
  )
}

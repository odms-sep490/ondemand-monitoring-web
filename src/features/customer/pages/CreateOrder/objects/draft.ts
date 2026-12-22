import { apiRequest } from '../../../../../shared/api/httpClient'
import type {
  DraftV2,
  ValidationResult,
  ServiceOptions,
} from '../objectServices/contract'
import type {
  CoverageAreaGeometry,
  GeoPosition,
} from '../../../lib/createOrder/types'
import type {
  Selection,
  Field,
  ObjectType,
  Named,
} from '../../../../admin/pages/OperatingConfig/objects/catalog'
export type { Selection, Field, ObjectType, Named }
export type Tr = (vi: string, en: string) => string
export type Shape = 'CIRCLE' | 'RECTANGLE' | 'POLYGON'
export type Area = {
  coverageArea: CoverageAreaGeometry
  coverageAreaShape: Shape
  coverageAreaCenter: GeoPosition | null
  radiusM: number
  address: string
}
export type Value = string | string[] | number | boolean
export type Answer = { unknown: boolean; value: Value | null }
export type Geometry =
  | CoverageAreaGeometry
  | { type: 'MultiPolygon'; coordinates: GeoPosition[][][] }
export function polygons(g: Geometry | null): CoverageAreaGeometry[] {
  if (!g) return []
  return g.type === 'Polygon'
    ? [g]
    : g.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }))
}
export function combine(parts: CoverageAreaGeometry[]): Geometry {
  if (!parts.length) throw new Error('Empty geometry')
  return parts.length === 1
    ? parts[0]
    : { type: 'MultiPolygon', coordinates: parts.map((p) => p.coordinates) }
}
export type Zone = {
  id: string
  status: 'INSIDE' | 'ALMOST' | 'PARTIAL' | 'MINOR' | 'OUTSIDE'
  objectRatio: number
  areaRatio: number
  areaM2: number
  pieces: CoverageAreaGeometry[]
  source?: 'OSM' | 'OSM_EDITED' | 'MANUAL'
  origin?: {
    typeCode: string
    geometry: Geometry
    splitFrom?: string
    osmKey?: string
    converted?: boolean
    fetchedAt?: string
  }
}
export type Pair = {
  a: string
  b: string
  relation:
    | 'EQUALS'
    | 'CONTAINS'
    | 'NEAR_DUPLICATE'
    | 'OVERLAPS'
    | 'TOUCHES'
    | 'DISJOINT'
  decision: 'DENY' | 'CONFIRM' | 'NOTICE' | 'ALLOW'
  iou: number
  onA: number
  onB: number
  signature: string
  overlap: Geometry | null
}
export type Report = {
  zones: Zone[]
  pairs: Pair[]
  split: CoverageAreaGeometry[]
}
export type Item = {
  id: string
  typeCode: string
  name: string
  description: string
  shape: Shape | 'WHOLE_AREA'
  geometry: Geometry | null
  parentId?: string | null
  aggregate?: boolean
  splitFrom?: string | null
  referenceIds?: string[]
  answers: Record<string, Answer>
}
export type ScopeBody = {
  catalogVersion: number
  area: Area
  objects: Item[]
  reasons?: Record<string, string>
}
export type BodyV2 = Omit<DraftV2, 'id' | 'version'>
export type Body =
  (ScopeBody & { step: 'OBJECTS' | 'READY'; schemaVersion?: 1 }) | BodyV2
export type Draft = {
  id: string
  version: number
  updatedAt: string
  expiresAt: string
  body: Body
}
export type Summary = Omit<Draft, 'body'> & {
  count: number
  address: string
  // A newer server may list drafts this editor cannot safely open or discard.
  schemaVersion?: number
}
const root = '/api/order-drafts'
export const api = {
  inspect: (
    id: string,
    version: number,
    splitId?: string,
    axis = 'X',
    percent = 50,
  ) =>
    apiRequest<Report>(root + '/' + id + '/objects/validate', {
      method: 'POST',
      query: { version, ...(splitId ? { splitId, axis, percent } : {}) },
    }),
  list: () => apiRequest<Summary[]>(root),
  catalog: () => apiRequest<Selection>('/api/monitoring-objects/catalog'),
  get: (id: string) => apiRequest<Draft>(root + '/' + id),
  serviceOptions: (id: string, version: number, signal?: AbortSignal) =>
    apiRequest<ServiceOptions>(root + '/' + id + '/service-options', {
      query: { version },
      signal,
    }),
  validateServices: (draft: Draft, body?: BodyV2, signal?: AbortSignal) =>
    apiRequest<ValidationResult>(root + '/' + draft.id + '/services/validate', {
      method: 'POST',
      query: { version: draft.version },
      body,
      signal,
    }),
  save: (id: string, version: number, body: Body, convertId?: string) =>
    apiRequest<Draft>(version === 0 ? root + '/sessions' : root, {
      method: 'POST',
      body: { id, version, body, convertId },
    }),
  discard: (d: Summary) =>
    apiRequest<boolean>(root + '/' + d.id + '?version=' + d.version, {
      method: 'DELETE',
    }),
}

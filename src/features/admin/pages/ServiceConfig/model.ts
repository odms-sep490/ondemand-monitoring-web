import { apiRequest } from '../../../../shared/api/httpClient'
import type {
  Link,
  Profile,
  Rule,
  Settings,
} from '../../../customer/pages/CreateOrder/objectServices/contract'
export type Cell = Omit<Link, 'version'> & {
  typeCode: string
  serviceId: string
}
export type Config = {
  catalogVersion: number
  objectLimit: number
  types: { code: string; nameVi: string; nameEn: string; active: boolean }[]
  sources: { id: string; name: string; active: boolean; version: number }[]
  settings: Settings
  profiles: Profile[]
  cells: Cell[]
  rules: Rule[]
  history: {
    version: number
    actorId: string
    changedAt: string
    changeCount: number
  }[]
}
export type Change = {
  key: string
  before: Record<string, unknown> | null
  after: Record<string, unknown>
}
export type Result = {
  config: Config
  changes: Change[]
  previewToken: string | null
}
const url = '/api/admin/monitoring-objects/service-config'
export const getConfig = (signal: AbortSignal) =>
  apiRequest<Config>(url, { signal })

export function pair(a: string, b: string) {
  return [a, b].sort().join('/')
}
export const cellKey = (c: Cell) => c.typeCode + '/' + c.serviceId
function delta<T>(before: T[], after: T[], key: (value: T) => string) {
  const originals = new Map(before.map((item) => [key(item), item]))
  return after.filter((item) => item !== originals.get(key(item)))
}

export function command(
  base: Config,
  next: Config,
  previewToken: string | null,
) {
  const { version, ...options } = next.settings
  return {
    expectedVersion: version,
    catalogVersion: base.catalogVersion,
    cells: delta(base.cells, next.cells, cellKey),
    rules: delta(base.rules, next.rules, (r) => pair(r.a, r.b)),
    profiles: delta(base.profiles, next.profiles, (p) => p.id).map(
      ({
        id,
        catalogServiceId,
        nameVi,
        nameEn,
        descriptionVi,
        descriptionEn,
        active,
      }) => ({
        id,
        catalogServiceId,
        nameVi,
        nameEn,
        descriptionVi,
        descriptionEn,
        active,
      }),
    ),
    settings: base.settings === next.settings ? null : options,
    previewToken,
  }
}
export function saveConfig(
  base: Config,
  next: Config,
  previewToken: string | null,
) {
  return apiRequest<Result>(url, {
    method: 'PUT',
    query: { preview: !previewToken },
    body: command(base, next, previewToken),
  })
}
export function mergeCells(cells: Cell[], updates: Cell[]) {
  const index = new Map(cells.map((c) => [cellKey(c), c]))
  for (const c of updates) index.set(cellKey(c), c)
  return [...index.values()]
}
export function blankCell(typeCode: string, serviceId: string): Cell {
  return {
    typeCode,
    serviceId,
    compatibility: 'REVIEW_REQUIRED',
    displayOrder: 1,
    guidanceVi: '',
    guidanceEn: '',
    reasonVi: '',
    reasonEn: '',
  }
}

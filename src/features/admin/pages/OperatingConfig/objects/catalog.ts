import { apiRequest } from '../../../../../shared/api/httpClient'

export type Named = { code: string; nameVi: string; nameEn: string }
export type Binding = { fieldCode: string; required: boolean }
export type ObjectType = Named & {
  descriptionVi: string
  descriptionEn: string
  icon: string
  color: string
  displayOrder: number
  active: boolean
  allowManual: boolean
  minAreaM2: number
  warnAreaM2: number
  fields: Binding[]
}
export const kinds = {
  TEXT: ['Văn bản ngắn', 'Short text'],
  LONG_TEXT: ['Văn bản dài', 'Long text'],
  INTEGER: ['Số nguyên', 'Integer'],
  DECIMAL: ['Số thập phân', 'Decimal'],
  SINGLE: ['Chọn một', 'Single choice'],
  MULTIPLE: ['Chọn nhiều', 'Multiple choices'],
  BOOLEAN: ['Có / Không / Không rõ', 'Yes / No / Unknown'],
  DATE: ['Ngày tháng', 'Date'],
} as const
export type Field = Named & {
  hintVi: string
  hintEn: string
  unit: string
  kind: keyof typeof kinds
  minimum: number | null
  maximum: number | null
  active: boolean
  options: Named[]
}
export const recognition = {
  BUILDING: 'building',
  CONSTRUCTION: 'landuse=construction',
  INDUSTRIAL: 'landuse=industrial',
  SPORTS: 'leisure=pitch',
  PARKING: 'amenity=parking',
  GREEN_SPACE: 'leisure=park / garden',
  FOREST: 'landuse=forest / natural=wood',
  AGRICULTURE: 'landuse=farmland / orchard',
  WATER: 'natural=water',
  LAND: 'landuse=brownfield / greenfield',
  INFRASTRUCTURE: 'man_made=bridge',
} as const
export type Mapping = {
  ruleCode: keyof typeof recognition
  typeCode: string
  priority: number
  active: boolean
}
export type Relation = {
  parentCode: string
  childCode: string
  decision: 'ALLOW' | 'DENY' | 'CONFIRM'
}
export type Rules = { mappings: Mapping[]; relations: Relation[] }
export const limits = {
  partial: ['Hiển thị từ (%)', 'Minimum visible (%)', 1, 99],
  almost: ['Gần đầy đủ từ (%)', 'Nearly complete (%)', 1, 99],
  coverage: ['Bao phủ khu vực (%)', 'Area coverage (%)', 1, 100],
  notice: ['Cảnh báo (%)', 'Notice (%)', 1, 99],
  confirm: ['Cần xác nhận (%)', 'Confirmation (%)', 1, 99],
  duplicate: ['Gần trùng (%)', 'Near duplicate (%)', 1, 99],
  objectLimit: ['Đối tượng mỗi đơn', 'Objects per order', 1, 50],
  warnAt: ['Nhắc tự động khi đạt (80%)', 'Auto warning at (80%)', 1, 50],
  manualMin: ['Tự vẽ tối thiểu (m²)', 'Drawing minimum (m²)', 1, 100],
  fieldsPerType: ['Trường mỗi loại', 'Fields per type', 1, 30],
  photosPerObject: ['Ảnh mỗi đối tượng', 'Photos per object', 1, 10],
  photosPerOrder: ['Ảnh mỗi đơn', 'Photos per order', 1, 100],
  photoMb: ['MB mỗi ảnh', 'MB per image', 1, 15],
  totalMb: ['MB mỗi đơn', 'MB per order', 10, 300],
} as const
export type Limits = { osmEnabled: boolean } & Record<
  keyof typeof limits,
  number
>
export type Catalog = Rules & {
  version: number
  types: ObjectType[]
  fields: Field[]
  settings: Limits
}
export type Selection = Pick<
  Catalog,
  'version' | 'fields' | 'settings' | 'types'
>
export function autoWarnObjectLimit(objectLimit: number): number {
  return Math.max(1, Math.floor((objectLimit * 80) / 100))
}

export type Translate = (vi: string, en: string) => string
export const protectedType = (code: string) =>
  code === 'WHOLE_AREA' || code === 'OTHER'
const base = '/api/admin/monitoring-objects'
export const catalogApi = {
  list: (signal?: AbortSignal) => apiRequest<Catalog>(base, { signal }),
  selection: (signal?: AbortSignal) =>
    apiRequest<Selection>('/api/monitoring-objects/catalog', { signal }),
  save: (
    version: number,
    resource: 'types' | 'fields' | 'rules' | 'settings',
    body: ObjectType | Field | Rules | Limits,
    code?: string,
  ) =>
    apiRequest<Catalog>(
      base + '/' + resource + (code ? '/' + encodeURIComponent(code) : ''),
      {
        method:
          code || resource === 'rules' || resource === 'settings'
            ? 'PUT'
            : 'POST',
        query: { version },
        body,
      },
    ),
  remove: (version: number, resource: 'types' | 'fields', code: string) =>
    apiRequest<Catalog>(
      base + '/' + resource + '/' + encodeURIComponent(code),
      { method: 'DELETE', query: { version } },
    ),
}

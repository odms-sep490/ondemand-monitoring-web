import type { ScopeBody, Tr } from '../objects/draft'
import { apiRequest } from '../../../../../shared/api/httpClient'

export type Step = 'OBJECTS' | 'READY' | 'SERVICES' | 'SERVICES_READY'
export type Compatibility =
  'RECOMMENDED' | 'AVAILABLE' | 'REVIEW_REQUIRED' | 'NOT_SUPPORTED'
export type RuleAction = 'WARNING' | 'REQUIRE_REASON' | 'BLOCK'
export type Limits = {
  perObject: number
  perOrder: number
  customPerObject: number
  customPerOrder: number
  warningPercent: number
}
export type Settings = {
  version: number
  defaultServiceId: string | null
  limits: Limits
  allowCustom: boolean
  allowBulk: boolean
  checklistAdvice: boolean
  outputAdvice: boolean
  allowPhotos: boolean
}
export type Profile = {
  id: string
  code: string
  catalogServiceId: string | null
  nameVi: string
  nameEn: string
  descriptionVi: string
  descriptionEn: string
  pilot: boolean
  active: boolean
  version: number
  blockers: Issue[]
}
export type Link = {
  compatibility: Compatibility
  displayOrder: number
  guidanceVi: string
  guidanceEn: string
  reasonVi: string
  reasonEn: string
  version: number
}
export type Rule = {
  a: string
  b: string
  action: RuleAction
  messageVi: string
  messageEn: string
  active: boolean
}
export type Option = {
  profile: Profile
  compatibility: Compatibility
  configured: boolean
  displayOrder: number
}
export type CustomRequest = {
  sourceRequestId?: string
  requestId: string
  name: string
  description: string
  purpose: string
  expectedResult: string
  referenceIds: string[]
}
export type Application = (
  | { sourceType: 'CATALOG'; serviceId: string; customRequestId: null }
  | { sourceType: 'CUSTOM'; serviceId: null; customRequestId: string }
) & {
  applicationId: string
  objectId: string
  reason: string
  purpose: string
  focusArea: string
  expectedResult: string
  notes: string
  outputIds: string[]
  checklistAdvice: boolean
  outputAdvice: boolean
  focusPoints: {
    id: string
    longitude: number
    latitude: number
    description: string
    position: number
  }[]
  referenceIds: string[]
}
export type DraftV2 = ScopeBody & {
  id: string
  version: number
  schemaVersion: 2
  step: Step
  serviceConfigVersion: number
  serviceApplications: Application[]
  customServiceRequests: CustomRequest[]
  pairReasons: { objectId: string; a: string; b: string; reason: string }[]
}
export type Problem = {
  step: Step
  objectId: string | null
  applicationId: string | null
  field: string
  code: Issue
}
export type ValidationResult = {
  valid: boolean
  objectCount: number
  completedObjectCount: number
  serviceApplicationCount: number
  customRequestCount: number
  blockingIssues: Problem[]
  warnings: Problem[]
  managerReviewCount: number
}
export type OrderServiceSummary = {
  serviceModel: 'SINGLE_SERVICE' | 'OBJECT_SERVICES'
  objectCount: number
  distinctCatalogServiceCount: number
  serviceApplicationCount: number
  customRequestCount: number
  serviceNames: string[]
  managerReviewCount?: number | null
}
export type ServiceOptions = Omit<Settings, 'version' | 'defaultServiceId'> & {
  draftVersion: number
  catalogVersion: number
  serviceConfigVersion: number
  writable: boolean
  customOutputs?: { id: string; name: string; format: string | null }[]
  services: (Pick<
    Profile,
    'id' | 'code' | 'nameVi' | 'nameEn' | 'descriptionVi' | 'descriptionEn'
  > & {
    imageUrl?: string | null
    outputs: { id: string; name: string; format: string | null }[]
    checksByObject?: Record<
      string,
      {
        code: string
        titleVi: string
        titleEn: string
        media: string
        outcome: 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL' | 'CONSULT'
      }[]
    > | null
    checklists: { content: string; required: boolean }[]
  })[]
  byType: Record<
    string,
    (Pick<
      Link,
      'compatibility' | 'displayOrder' | 'guidanceVi' | 'guidanceEn'
    > & { serviceId: string; configured: boolean })[]
  >
  rules: Omit<Rule, 'active'>[]
  validation: ValidationResult
}

const labels = {
  RECOMMENDED: ['Đề xuất', 'Recommended'],
  AVAILABLE: ['Có thể chọn', 'Available'],
  REVIEW_REQUIRED: ['Cần xem xét', 'Review required'],
  NOT_SUPPORTED: ['Không hỗ trợ', 'Not supported'],
  UNCONFIGURED: ['Chưa cấu hình', 'Not configured'],
  WARNING: ['Cảnh báo', 'Warning'],
  REQUIRE_REASON: ['Cần giải thích', 'Reason required'],
  BLOCK: ['Không thể kết hợp', 'Cannot combine'],
} as const satisfies Record<
  Compatibility | RuleAction | 'UNCONFIGURED',
  readonly [string, string]
>
const issues = {
  OUTPUT_REQUIRED: [
    'Chọn sản phẩm hoặc yêu cầu tư vấn',
    'Select a deliverable or request advice',
  ],
  INVALID_OUTPUT: ['Sản phẩm không được hỗ trợ', 'Unsupported deliverable'],
  INVALID_POINT: [
    'Điểm nằm ngoài đối tượng hoặc không hợp lệ',
    'Invalid point or outside the object',
  ],
  POINT_MOVED: [
    'Cần điều chỉnh điểm sau thay đổi phạm vi',
    'Adjust points after the scope change',
  ],
  SIMILAR_REQUEST: ['Có yêu cầu tương tự', 'Similar request found'],
  MISSING_NAME: ['Thiếu tên dịch vụ', 'Missing service name'],
  MISSING_DESCRIPTION: ['Thiếu mô tả dịch vụ', 'Missing service description'],
  NO_ACTIVE_TYPE: [
    'Chưa có loại đối tượng phù hợp đang hoạt động',
    'No eligible active object type',
  ],
  NO_ACTIVE_CHECKLIST: [
    'Chưa có checklist đang hoạt động',
    'No active checklist',
  ],
  NO_ACTIVE_OUTPUT: [
    'Chưa có sản phẩm bàn giao hợp lệ',
    'No valid deliverable',
  ],
  CATALOG_INACTIVE: [
    'Chưa liên kết dịch vụ đang hoạt động',
    'No active service linked',
  ],
  SERVICE_INACTIVE: ['Dịch vụ chưa sẵn sàng', 'Service unavailable'],
  UNSUPPORTED: [
    'Dịch vụ không phù hợp với đối tượng',
    'Service unsupported for this object',
  ],
  REASON_REQUIRED: [
    'Nhập lý do từ 10 đến 500 ký tự',
    'Enter a reason of 10 to 500 characters',
  ],
  LIMIT_EXCEEDED: ['Đã vượt giới hạn', 'Limit exceeded'],
  LIMIT_WARNING: ['Sắp đạt giới hạn', 'Approaching the limit'],
  CONFIG_CHANGED: ['Cấu hình đã thay đổi', 'Configuration changed'],
  DRAFT_CONFLICT: ['Bản nháp đã thay đổi', 'Draft changed'],
  INVALID_SOURCE: ['Nguồn dịch vụ không hợp lệ', 'Invalid service source'],
  SERVICE_REQUIRED: ['Cần bổ sung dịch vụ', 'Service required'],
  DUPLICATE_SERVICE: ['Dịch vụ đã được chọn', 'Duplicate service'],
  COMBINATION_WARNING: ['Cần xem lại cặp dịch vụ', 'Review this combination'],
  COMBINATION_BLOCKED: [
    'Không thể kết hợp hai dịch vụ',
    'Incompatible services',
  ],
} as const
export type Issue = keyof typeof issues
export function serviceLabel(key: keyof typeof labels | Issue, tr: Tr) {
  const [vi, en] = { ...labels, ...issues }[key]
  return tr(vi, en)
}

export type Flags = Record<
  'admin' | 'draft' | 'read' | 'review' | 'submit',
  boolean
>
const disabled: Flags = {
  admin: false,
  draft: false,
  read: false,
  review: false,
  submit: false,
}
export async function loadServiceFeatures(): Promise<Flags> {
  try {
    const data = await apiRequest<Flags>(
      '/api/monitoring-objects/service-features',
    )
    const read = data.read === true
    return {
      admin: data.admin === true,
      draft: read && data.draft === true,
      read,
      review: read && data.review === true,
      submit: false,
    }
  } catch {
    return { ...disabled }
  }
}

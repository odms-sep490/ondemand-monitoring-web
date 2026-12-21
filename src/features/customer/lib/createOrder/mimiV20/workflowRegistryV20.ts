/**
 * MIMI AI V20 — Dynamic Workflow Registry & Single Source of Truth Snapshot.
 *
 * Grounded 100% in the real 6-step CreateOrderPage implementation:
 *   Step 1: Chọn dịch vụ & Thông tin yêu cầu
 *   Step 2: Khu vực, dịch vụ & hạng mục giám sát (bản đồ, báo giá trực tiếp); bước 3 cũ đã bỏ
 *   Step 4: Thông tin hiện trường & Quyền giám sát
 *   Step 5: Lịch bay mong muốn
 *   Step 6: Kết quả bàn giao & Xác nhận
 */

import type { CoverageAreaGeometry, FormState, Step } from '../types'
import { FLIGHT_PURPOSES, MONITORING_RELATIONSHIPS } from '../types'
import { coverageAreaMetrics, isValidCoverageArea } from '../coverageGeometry'
import { normalizeStep } from '../steps'
import {
  isCoverageInsideOperatingArea,
  isInsideOperatingArea,
  isLocationInsideCoverageArea,
} from '../../../../../shared/lib/serviceArea'

export type StepIdV20 =
  | 'step_1_service_request'
  | 'step_2_location_map'
  | 'step_4_site_authorization'
  | 'step_5_flight_schedule'
  | 'step_6_deliverables_confirm'

export interface FieldDefinitionV20 {
  fieldId: string
  label: string
  description: string
  aliases: string[]
  stepIndex: Step
  stepId: StepIdV20
  fieldType: 'card' | 'select' | 'text' | 'textarea' | 'file' | 'location' | 'geometry_type' | 'geometry' | 'items' | 'number' | 'phone' | 'checkbox' | 'date'
  required: boolean
  conditional?: boolean
  dependencies: string[]
  questionTemplate: string
  updateTool: string
  verificationTool: string
}

export interface StepDefinitionV20 {
  stepId: StepIdV20
  stepIndex: Step
  stepName: string
  route: string
  component: string
  fieldIds: string[]
  requiredFields: string[]
  optionalFields: string[]
  conditionalFields: string[]
  fieldOrder: string[]
  nextStep: Step | null
  previousStep: Step | null
  availableTools: string[]
}

export const WORKFLOW_STEPS_V20: readonly StepDefinitionV20[] = [
  {
    stepId: 'step_1_service_request',
    stepIndex: 1,
    stepName: 'Chọn dịch vụ & Thông tin yêu cầu',
    route: '/#portal/customer/create-order',
    component: 'ServiceSelectionStep + RequestInfoPanel',
    fieldIds: ['serviceId', 'flightPurpose', 'otherFlightPurpose', 'description', 'areaFiles'],
    requiredFields: ['serviceId', 'flightPurpose'],
    optionalFields: ['description', 'areaFiles'],
    conditionalFields: ['otherFlightPurpose'],
    fieldOrder: ['serviceId', 'flightPurpose', 'otherFlightPurpose', 'description', 'areaFiles'],
    nextStep: 2,
    previousStep: null,
    availableTools: ['select_service', 'select_flight_purpose', 'fill_description', 'append_description', 'clear_field', 'go_next_step'],
  },
  {
    stepId: 'step_2_location_map',
    stepIndex: 2,
    stepName: 'Khu vực & hạng mục giám sát',
    route: '/#portal/customer/create-order',
    component: 'MonitoringSetupStep',
    fieldIds: ['address', 'coverageAreaShape', 'coverageArea', 'monitoringItems'],
    requiredFields: ['address', 'coverageArea', 'monitoringItems'],
    optionalFields: ['coverageAreaShape'],
    conditionalFields: [],
    fieldOrder: ['address', 'coverageAreaShape', 'coverageArea', 'monitoringItems'],
    nextStep: 4,
    previousStep: 1,
    availableTools: [
      'get_map_state',
      'search_location',
      'select_location',
      'set_coordinates',
      'center_map',
      'zoom_to_location',
      'select_geometry_type',
      'draw_circle',
      'draw_rectangle',
      'draw_polygon',
      'update_geometry',
      'calculate_area',
      'validate_geometry',
      'clear_geometry',
      'undo_geometry',
      'redo_geometry',
      'add_item',
      'update_item',
      'remove_item',
      'read_quote',
      'go_next_step',
      'go_previous_step',
    ],
  },
  {
    stepId: 'step_4_site_authorization',
    stepIndex: 4,
    stepName: 'Thông tin hiện trường & Quyền giám sát',
    route: '/#portal/customer/create-order',
    component: 'SiteDetailsPanel',
    fieldIds: [
      'altitudeM',
      'siteContactName',
      'siteContactPhone',
      'accessNotes',
      'monitoringRelationship',
      'otherMonitoringRelationship',
      'monitoringAuthorizationConfirmed',
    ],
    requiredFields: [
      'altitudeM',
      'siteContactName',
      'siteContactPhone',
      'accessNotes',
      'monitoringRelationship',
      'monitoringAuthorizationConfirmed',
    ],
    optionalFields: [],
    conditionalFields: ['otherMonitoringRelationship'],
    fieldOrder: [
      'siteContactName',
      'siteContactPhone',
      'accessNotes',
      'monitoringRelationship',
      'otherMonitoringRelationship',
      'monitoringAuthorizationConfirmed',
      'altitudeM',
    ],
    nextStep: 5,
    previousStep: 2,
    availableTools: ['update_field', 'go_next_step', 'go_previous_step'],
  },
  {
    stepId: 'step_5_flight_schedule',
    stepIndex: 5,
    stepName: 'Lịch bay mong muốn',
    route: '/#portal/customer/create-order',
    component: 'ScheduleStep',
    fieldIds: ['preferredDateFrom', 'preferredDateTo', 'preferredTimeId'],
    requiredFields: ['preferredDateFrom', 'preferredDateTo', 'preferredTimeId'],
    optionalFields: [],
    conditionalFields: [],
    fieldOrder: ['preferredDateFrom', 'preferredDateTo', 'preferredTimeId'],
    nextStep: 6,
    previousStep: 4,
    availableTools: ['update_field', 'go_next_step', 'go_previous_step'],
  },
  {
    stepId: 'step_6_deliverables_confirm',
    stepIndex: 6,
    stepName: 'Kết quả bàn giao & Xác nhận',
    route: '/#portal/customer/create-order',
    component: 'DeliverablesReviewStep',
    fieldIds: ['deliverableTypeId', 'termsAccepted'],
    requiredFields: ['deliverableTypeId', 'termsAccepted'],
    optionalFields: [],
    conditionalFields: [],
    fieldOrder: ['deliverableTypeId', 'termsAccepted'],
    nextStep: null,
    previousStep: 5,
    availableTools: ['update_field', 'confirm_submission', 'go_previous_step'],
  },
]

export const WORKFLOW_FIELDS_V20: Record<string, FieldDefinitionV20> = {
  serviceId: {
    fieldId: 'serviceId',
    label: 'Dịch vụ giám sát',
    description: 'Gói dịch vụ drone giám sát',
    aliases: ['dịch vụ', 'gói giám sát', 'service'],
    stepIndex: 1,
    stepId: 'step_1_service_request',
    fieldType: 'card',
    required: true,
    dependencies: [],
    questionTemplate: 'Bạn muốn sử dụng dịch vụ giám sát nào nè (Kiểm tra nhà xưởng, Giám sát khu vực, Giám sát rừng hay Giám sát công trình)?',
    updateTool: 'select_service',
    verificationTool: 'get_form_state',
  },
  flightPurpose: {
    fieldId: 'flightPurpose',
    label: 'Mục đích chuyến bay',
    description: 'Mục đích chuyến bay theo Nghị định 288/2025/NĐ-CP',
    aliases: ['mục đích bay', 'mục đích chuyến bay'],
    stepIndex: 1,
    stepId: 'step_1_service_request',
    fieldType: 'select',
    required: true,
    dependencies: ['serviceId'],
    questionTemplate: 'Tiếp theo mình chọn mục đích chuyến bay để ghi vào hồ sơ xin phép bay nha! Nếu theo dõi xây dựng thì chọn Giám sát tiến độ công trình; kiểm tra mái hoặc nhà máy thì chọn Kiểm tra nhà xưởng và cơ sở sản xuất; đo đạc bản đồ thì chọn Đo đạc khảo sát từ trên cao; quan sát mặt bằng thì chọn Giám sát khu vực; ngoài ra còn có Giám sát tài nguyên rừng, Nông nghiệp hoặc Mục đích khác. Bạn chọn mục đích nào nè?',
    updateTool: 'select_flight_purpose',
    verificationTool: 'get_form_state',
  },
  otherFlightPurpose: {
    fieldId: 'otherFlightPurpose',
    label: 'Mục đích khác',
    description: 'Chi tiết mục đích chuyến bay khi chọn Mục đích khác',
    aliases: ['mục đích khác'],
    stepIndex: 1,
    stepId: 'step_1_service_request',
    fieldType: 'text',
    required: false,
    conditional: true,
    dependencies: ['flightPurpose'],
    questionTemplate: 'Bạn nói rõ mục đích chuyến bay cụ thể giúp MiMi điền vào nhé?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  description: {
    fieldId: 'description',
    label: 'Mô tả yêu cầu giám sát',
    description: 'Nội dung chi tiết cần drone ghi nhận',
    aliases: ['mô tả', 'ghi chú', 'nội dung giám sát'],
    stepIndex: 1,
    stepId: 'step_1_service_request',
    fieldType: 'textarea',
    required: false,
    dependencies: ['serviceId'],
    questionTemplate: 'Bạn muốn drone giám sát những nội dung cụ thể nào nè?',
    updateTool: 'fill_description',
    verificationTool: 'get_form_state',
  },
  areaFiles: {
    fieldId: 'areaFiles',
    label: 'Tệp đính kèm',
    description: 'Hình ảnh, bản vẽ, KML/GeoJSON không bắt buộc',
    aliases: ['tệp đính kèm', 'file đính kèm', 'ảnh đính kèm'],
    stepIndex: 1,
    stepId: 'step_1_service_request',
    fieldType: 'file',
    required: false,
    dependencies: [],
    questionTemplate: 'Bạn có muốn đính kèm thêm hình ảnh hoặc bản vẽ không? Nếu không cần cứ nói bỏ qua nha.',
    updateTool: 'open_upload',
    verificationTool: 'get_form_state',
  },
  address: {
    fieldId: 'address',
    label: 'Địa chỉ hoặc khu vực',
    description: 'Vị trí điểm bay đã xác nhận trên bản đồ',
    aliases: ['địa chỉ', 'vị trí', 'khu vực bay'],
    stepIndex: 2,
    stepId: 'step_2_location_map',
    fieldType: 'location',
    required: true,
    dependencies: [],
    questionTemplate: 'Bạn muốn drone giám sát ở địa chỉ hoặc khu vực nào nè?',
    updateTool: 'select_location',
    verificationTool: 'get_map_state',
  },
  coverageAreaShape: {
    fieldId: 'coverageAreaShape',
    label: 'Loại hình khoanh vùng',
    description: 'Hình tròn, hình chữ nhật, đa giác hoặc tự vẽ vùng',
    aliases: ['hình khoanh vùng', 'loại vùng'],
    stepIndex: 2,
    stepId: 'step_2_location_map',
    fieldType: 'geometry_type',
    required: false,
    dependencies: ['address'],
    questionTemplate: 'MiMi đã xác định được vị trí rồi nha. Bạn muốn khoanh vùng hình tròn, hình chữ nhật hay đa giác nè?',
    updateTool: 'select_geometry_type',
    verificationTool: 'get_map_state',
  },
  coverageArea: {
    fieldId: 'coverageArea',
    label: 'Khoanh vùng giám sát',
    description: 'Polygon GeoJSON hợp lệ nằm trong vùng hoạt động và bao gồm điểm vị trí',
    aliases: ['khoanh vùng', 'vùng giám sát', 'diện tích', 'geometry'],
    stepIndex: 2,
    stepId: 'step_2_location_map',
    fieldType: 'geometry',
    required: true,
    dependencies: ['address'],
    questionTemplate: 'MiMi đã xác định được vị trí rồi nha. Bạn muốn khoanh vùng hình tròn, hình chữ nhật hay đa giác (ví dụ: khoanh hình tròn 2 hecta) nè?',
    updateTool: 'draw_circle',
    verificationTool: 'validate_geometry',
  },
  monitoringItems: {
    fieldId: 'monitoringItems',
    label: 'Hạng mục giám sát',
    description: 'Mỗi hạng mục có loại quan sát, chiều cao, số ảnh, clip và mô tả; khách tự ghim hoặc khoanh vị trí trên bản đồ',
    aliases: ['hạng mục giám sát', 'hạng mục', 'item', 'nội dung giám sát'],
    stepIndex: 2,
    stepId: 'step_2_location_map',
    fieldType: 'items',
    required: true,
    dependencies: ['coverageArea'],
    questionTemplate: 'Ở bước 2, bạn thêm các hạng mục cần giám sát nhé: nói loại quan sát, chiều cao, số ảnh; còn vị trí thì bạn bấm "Ghim điểm" hoặc "Khoanh item" rồi bấm lên bản đồ. Báo giá cập nhật ngay bên cạnh.',
    updateTool: 'add_item',
    verificationTool: 'get_form_state',
  },
  siteContactName: {
    fieldId: 'siteContactName',
    label: 'Tên người liên hệ tại hiện trường',
    description: 'Người phối hợp trực tiếp với đội bay',
    aliases: ['người liên hệ', 'tên liên hệ'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'text',
    required: true,
    dependencies: [],
    questionTemplate: 'Ở bước 4, bạn cho MiMi xin tên người liên hệ tại hiện trường nhé!',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  siteContactPhone: {
    fieldId: 'siteContactPhone',
    label: 'Số điện thoại liên hệ',
    description: 'Số điện thoại liên hệ tại hiện trường (8–20 ký tự)',
    aliases: ['số điện thoại', 'sđt', 'sdt'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'phone',
    required: true,
    dependencies: [],
    questionTemplate: 'Bạn đọc số điện thoại của người liên hệ tại hiện trường giúp MiMi điền luôn nhé!',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  accessNotes: {
    fieldId: 'accessNotes',
    label: 'Ghi chú tiếp cận hiện trường',
    description: 'Hướng dẫn cổng vào, bảo vệ, giờ mở cửa',
    aliases: ['ghi chú tiếp cận', 'lối vào'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'textarea',
    required: true,
    dependencies: [],
    questionTemplate: 'Đội bay cần lưu ý gì khi tiếp cận hiện trường (cổng vào, bảo vệ, giờ mở cửa) nè?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  monitoringRelationship: {
    fieldId: 'monitoringRelationship',
    label: 'Vai trò với khu vực giám sát',
    description: 'Chủ sở hữu, người được ủy quyền, nhà thầu hoặc quản lý',
    aliases: ['vai trò', 'mối quan hệ'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'select',
    required: true,
    dependencies: [],
    questionTemplate: 'Vai trò của bạn với khu vực giám sát là chủ sở hữu, người được ủy quyền, nhà thầu hay quản lý vậy?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  otherMonitoringRelationship: {
    fieldId: 'otherMonitoringRelationship',
    label: 'Vai trò khác',
    description: 'Chi tiết mối quan hệ khi chọn Khác',
    aliases: ['vai trò khác'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'text',
    required: false,
    conditional: true,
    dependencies: ['monitoringRelationship'],
    questionTemplate: 'Bạn nói rõ mối quan hệ của mình với khu vực giám sát giúp MiMi nhé?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  monitoringAuthorizationConfirmed: {
    fieldId: 'monitoringAuthorizationConfirmed',
    label: 'Xác nhận quyền giám sát',
    description: 'Cam kết có quyền hợp pháp cho phép bay',
    aliases: ['xác nhận quyền giám sát'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'checkbox',
    required: true,
    dependencies: ['monitoringRelationship'],
    questionTemplate: 'Bạn xác nhận có quyền hợp pháp cho phép drone bay giám sát tại khu vực này nhé?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  altitudeM: {
    fieldId: 'altitudeM',
    label: 'Độ cao bay dự kiến (m)',
    description: 'Độ cao bay hợp lệ từ 10m đến 120m',
    aliases: ['độ cao', 'độ cao bay'],
    stepIndex: 4,
    stepId: 'step_4_site_authorization',
    fieldType: 'number',
    required: true,
    dependencies: [],
    questionTemplate: 'Bạn muốn chọn độ cao bay dự kiến khoảng bao nhiêu mét (từ 10m đến 120m)?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  preferredDateFrom: {
    fieldId: 'preferredDateFrom',
    label: 'Ngày bắt đầu bay',
    description: 'Ngày bay dự kiến (theo thời gian đặt trước hiện hành)',
    aliases: ['ngày bay', 'ngày bắt đầu'],
    stepIndex: 5,
    stepId: 'step_5_flight_schedule',
    fieldType: 'date',
    required: true,
    dependencies: [],
    questionTemplate: 'Ở bước 5, bạn muốn đặt lịch bay từ ngày nào nè?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  preferredDateTo: {
    fieldId: 'preferredDateTo',
    label: 'Ngày kết thúc bay',
    description: 'Ngày kết thúc khung lịch bay mong muốn',
    aliases: ['ngày kết thúc'],
    stepIndex: 5,
    stepId: 'step_5_flight_schedule',
    fieldType: 'date',
    required: true,
    dependencies: ['preferredDateFrom'],
    questionTemplate: 'Khung lịch bay của bạn kéo dài đến ngày nào nè?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  preferredTimeId: {
    fieldId: 'preferredTimeId',
    label: 'Khung giờ bay ưu tiên',
    description: 'Buổi sáng hoặc buổi chiều từ hệ thống',
    aliases: ['khung giờ', 'giờ bay'],
    stepIndex: 5,
    stepId: 'step_5_flight_schedule',
    fieldType: 'select',
    required: true,
    dependencies: ['preferredDateFrom'],
    questionTemplate: 'Bạn ưu tiên bay buổi sáng hay buổi chiều vậy?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  deliverableTypeId: {
    fieldId: 'deliverableTypeId',
    label: 'Hình thức kết quả bàn giao',
    description: 'Định dạng bàn giao dữ liệu bay',
    aliases: ['kết quả bàn giao', 'định dạng bàn giao'],
    stepIndex: 6,
    stepId: 'step_6_deliverables_confirm',
    fieldType: 'select',
    required: true,
    dependencies: [],
    questionTemplate: 'Ở bước 6, bạn chọn hình thức kết quả bàn giao mong muốn giúp MiMi nhé!',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
  termsAccepted: {
    fieldId: 'termsAccepted',
    label: 'Đồng ý điều khoản dịch vụ',
    description: 'Xác nhận đồng ý điều khoản trước khi gửi yêu cầu',
    aliases: ['điều khoản', 'đồng ý điều khoản'],
    stepIndex: 6,
    stepId: 'step_6_deliverables_confirm',
    fieldType: 'checkbox',
    required: true,
    dependencies: ['deliverableTypeId'],
    questionTemplate: 'Bạn đồng ý với điều khoản dịch vụ để MiMi mở bảng xác nhận gửi yêu cầu nha?',
    updateTool: 'update_field',
    verificationTool: 'get_form_state',
  },
}

export function getStepDefinitionV20(step: Step): StepDefinitionV20 {
  const wanted = normalizeStep(step)
  return WORKFLOW_STEPS_V20.find((s) => s.stepIndex === wanted) ?? WORKFLOW_STEPS_V20[0]
}

export function getFieldStepIndexV20(fieldId: string): Step | null {
  const def = WORKFLOW_FIELDS_V20[fieldId]
  return def ? def.stepIndex : null
}

// ── Single Source of Truth Application State Snapshot ────────────────────────

export interface MapGeometrySnapshotV20 {
  shape: FormState['coverageAreaShape']
  geometry: CoverageAreaGeometry | null
  center: FormState['coverageAreaCenter']
  areaM2: number
  areaHa: number
  valid: boolean
  insideServiceArea: boolean
  containsLocation: boolean
  reason?: string
}

export interface ApplicationStateSnapshotV20 {
  stateVersion: number
  currentStep: Step
  currentStepId: StepIdV20
  currentStepName: string
  visibleFields: string[]
  enabledFields: string[]
  requiredFields: string[]
  completedFields: string[]
  missingFields: string[]
  invalidFields: Record<string, string>
  currentStepMissingRequired: string[]
  currentStepMissingOptional: string[]
  selectedService: { id: string; name: string; defaultPrice?: number | null } | null
  selectedLocation: {
    address: string
    latitude: number | null
    longitude: number | null
    confirmed: boolean
    insideServiceArea: boolean
  }
  mapGeometry: MapGeometrySnapshotV20
  navigationAvailability: {
    canGoNext: boolean
    canGoPrevious: boolean
    stepValidity: Record<Step, boolean>
  }
  progress: {
    completedCount: number
    totalCount: number
    percent: number
  }
}

const PHONE_PATTERN = /^[+0-9 ().-]{8,20}$/

export function evaluateMapGeometryV20(form: FormState): MapGeometrySnapshotV20 {
  const lat = Number(form.latitude)
  const lon = Number(form.longitude)
  const hasCoords = Boolean(form.latitude.trim()) && Boolean(form.longitude.trim()) && Number.isFinite(lat) && Number.isFinite(lon)

  if (!form.coverageAreaShape || !form.coverageArea) {
    return {
      shape: form.coverageAreaShape,
      geometry: form.coverageArea,
      center: form.coverageAreaCenter,
      areaM2: 0,
      areaHa: 0,
      valid: false,
      insideServiceArea: false,
      containsLocation: false,
      reason: form.coverageAreaShape ? 'SHAPE_SELECTED_NO_GEOMETRY' : 'NO_GEOMETRY',
    }
  }

  const geomValid = isValidCoverageArea(form.coverageArea)
  const metrics = coverageAreaMetrics(form.coverageArea)
  const areaM2 = metrics?.areaM2 ?? 0
  const insideArea = geomValid && isCoverageInsideOperatingArea(form.coverageArea)
  const containsLoc =
    !hasCoords || (geomValid && isLocationInsideCoverageArea({ latitude: lat, longitude: lon }, form.coverageArea))

  let reason: string | undefined
  if (!geomValid) reason = 'INVALID_POLYGON'
  else if (!insideArea) reason = 'OUTSIDE_SERVICE_AREA'
  else if (!containsLoc) reason = 'LOCATION_OUTSIDE_COVERAGE'

  return {
    shape: form.coverageAreaShape,
    geometry: form.coverageArea,
    center: form.coverageAreaCenter,
    areaM2,
    areaHa: Number((areaM2 / 10_000).toFixed(2)),
    valid: geomValid && insideArea && containsLoc,
    insideServiceArea: insideArea,
    containsLocation: containsLoc,
    reason,
  }
}

export function captureApplicationStateV20(params: {
  stateVersion: number
  step: Step
  form: FormState
  services: Array<{ id: string; name: string; defaultPrice?: number | null }>
  checklistValid: boolean
  skippedOptionalFields?: ReadonlySet<string>
}): ApplicationStateSnapshotV20 {
  const { stateVersion, step, form, services, checklistValid, skippedOptionalFields = new Set<string>() } = params
  const stepDef = getStepDefinitionV20(step)

  const lat = Number(form.latitude)
  const lon = Number(form.longitude)
  const hasCoords =
    Boolean(form.latitude.trim()) &&
    Boolean(form.longitude.trim()) &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  const locInside = hasCoords ? isInsideOperatingArea({ latitude: lat, longitude: lon }) : true
  const locationConfirmed = form.locationStatus === 'confirmed' && Boolean(form.address.trim()) && locInside

  const mapGeometry = evaluateMapGeometryV20(form)
  const invalidFields: Record<string, string> = {}
  const completedFields: string[] = []
  const missingFields: string[] = []
  const visibleFields: string[] = []
  const requiredFields: string[] = []

  const checkField = (
    fieldId: string,
    isVisible: boolean,
    isRequired: boolean,
    isCompleted: boolean,
    invalidMsg?: string,
  ) => {
    if (!isVisible) return
    visibleFields.push(fieldId)
    if (isRequired) requiredFields.push(fieldId)
    if (invalidMsg) {
      invalidFields[fieldId] = invalidMsg
      missingFields.push(fieldId)
    } else if (isCompleted) {
      completedFields.push(fieldId)
    } else if (!skippedOptionalFields.has(fieldId)) {
      missingFields.push(fieldId)
    }
  }

  // Step 1
  checkField('serviceId', true, true, Boolean(form.serviceId))
  checkField('flightPurpose', true, true, Boolean(form.flightPurpose) && (FLIGHT_PURPOSES as readonly string[]).includes(form.flightPurpose))
  checkField('otherFlightPurpose', form.flightPurpose === 'OTHER', form.flightPurpose === 'OTHER', Boolean(form.otherFlightPurpose.trim()))
  checkField('description', true, false, Boolean(form.description.trim()))
  checkField('areaFiles', true, false, form.areaFiles.length > 0)

  // Step 2
  const addressInvalid =
    form.address.trim() && hasCoords && !locInside ? 'Địa chỉ nằm ngoài vùng hoạt động.' : undefined
  checkField('address', true, true, locationConfirmed, addressInvalid)
  checkField('coverageAreaShape', true, false, Boolean(form.coverageAreaShape))
  const geomInvalid =
    form.coverageArea && !mapGeometry.valid
      ? mapGeometry.reason === 'OUTSIDE_SERVICE_AREA'
        ? 'Vùng giám sát nằm ngoài vùng hoạt động.'
        : mapGeometry.reason === 'LOCATION_OUTSIDE_COVERAGE'
          ? 'Điểm vị trí đang nằm ngoài vùng giám sát vừa khoanh.'
          : 'Vùng giám sát chưa hợp lệ.'
      : undefined
  checkField('coverageArea', true, true, mapGeometry.valid, geomInvalid)

  // Step 2 (continued): monitoring items share the screen with the area; step 3 is retired.
  checkField('monitoringItems', true, true, checklistValid)

  // Step 4
  const altValid = Number.isFinite(form.altitudeM) && form.altitudeM >= 10 && form.altitudeM <= 120
  checkField('altitudeM', true, true, altValid, altValid ? undefined : 'Độ cao bay phải từ 10m đến 120m.')
  checkField('siteContactName', true, true, Boolean(form.siteContactName.trim()))
  const phoneClean = form.siteContactPhone.trim()
  const phoneValid = Boolean(phoneClean) && PHONE_PATTERN.test(phoneClean)
  checkField('siteContactPhone', true, true, phoneValid, phoneClean && !phoneValid ? 'Số điện thoại không hợp lệ.' : undefined)
  checkField('accessNotes', true, true, Boolean(form.accessNotes.trim()))
  checkField(
    'monitoringRelationship',
    true,
    true,
    Boolean(form.monitoringRelationship) && (MONITORING_RELATIONSHIPS as readonly string[]).includes(form.monitoringRelationship),
  )
  checkField(
    'otherMonitoringRelationship',
    form.monitoringRelationship === 'OTHER',
    form.monitoringRelationship === 'OTHER',
    Boolean(form.otherMonitoringRelationship.trim()),
  )
  checkField('monitoringAuthorizationConfirmed', true, true, Boolean(form.monitoringAuthorizationConfirmed))

  // Step 5
  checkField('preferredDateFrom', true, true, Boolean(form.preferredDateFrom))
  const dateOrderInvalid =
    form.preferredDateFrom && form.preferredDateTo && form.preferredDateFrom > form.preferredDateTo
      ? 'Ngày kết thúc phải sau ngày bắt đầu.'
      : undefined
  checkField('preferredDateTo', true, true, Boolean(form.preferredDateTo) && !dateOrderInvalid, dateOrderInvalid)
  checkField('preferredTimeId', true, true, Boolean(form.preferredTimeId))

  // Step 6
  checkField('deliverableTypeId', true, true, Boolean(form.deliverableTypeId))
  checkField('termsAccepted', true, true, Boolean(form.termsAccepted))

  const stepValidity: Record<Step, boolean> = {
    1: completedFields.includes('serviceId') && completedFields.includes('flightPurpose') && (form.flightPurpose !== 'OTHER' || completedFields.includes('otherFlightPurpose')),
    2:
      completedFields.includes('address') &&
      completedFields.includes('coverageArea') &&
      completedFields.includes('monitoringItems'),
    // Step 3 is retired and follows step 2 so older consumers keep a complete record.
    3:
      completedFields.includes('address') &&
      completedFields.includes('coverageArea') &&
      completedFields.includes('monitoringItems'),
    4:
      completedFields.includes('altitudeM') &&
      completedFields.includes('siteContactName') &&
      completedFields.includes('siteContactPhone') &&
      completedFields.includes('accessNotes') &&
      completedFields.includes('monitoringRelationship') &&
      (form.monitoringRelationship !== 'OTHER' || completedFields.includes('otherMonitoringRelationship')) &&
      completedFields.includes('monitoringAuthorizationConfirmed'),
    5:
      completedFields.includes('preferredDateFrom') &&
      completedFields.includes('preferredDateTo') &&
      completedFields.includes('preferredTimeId'),
    6: completedFields.includes('deliverableTypeId') && completedFields.includes('termsAccepted'),
  }

  const currentStepMissingRequired = stepDef.fieldOrder.filter(
    (fid) => requiredFields.includes(fid) && missingFields.includes(fid),
  )
  const currentStepMissingOptional = stepDef.fieldOrder.filter(
    (fid) => !requiredFields.includes(fid) && visibleFields.includes(fid) && missingFields.includes(fid),
  )

  const totalRequired = requiredFields.length
  const completedRequired = requiredFields.filter((fid) => completedFields.includes(fid)).length

  const selectedService = services.find((s) => s.id === form.serviceId) ?? null

  return {
    stateVersion,
    currentStep: step,
    currentStepId: stepDef.stepId,
    currentStepName: stepDef.stepName,
    visibleFields,
    enabledFields: [...visibleFields],
    requiredFields,
    completedFields,
    missingFields,
    invalidFields,
    currentStepMissingRequired,
    currentStepMissingOptional,
    selectedService,
    selectedLocation: {
      address: form.address,
      latitude: hasCoords ? lat : null,
      longitude: hasCoords ? lon : null,
      confirmed: locationConfirmed,
      insideServiceArea: locInside,
    },
    mapGeometry,
    navigationAvailability: {
      canGoNext: step < 6 && stepValidity[step],
      canGoPrevious: step > 1,
      stepValidity,
    },
    progress: {
      completedCount: completedRequired,
      totalCount: Math.max(1, totalRequired),
      percent: Math.round((completedRequired / Math.max(1, totalRequired)) * 100),
    },
  }
}

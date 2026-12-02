/**
 * MiMi AI V19 — Global Form Field Registry, Real Dependency Graph & Dynamic Progress Engine
 *
 * Covers all 6 CreateOrder workflow steps and 32 real FormState fields (required + optional),
 * grounded directly in `types.ts` and `CreateOrderPage.tsx`.
 */
import { coverageAreaMetrics, isValidCoverageArea } from '../coverageGeometry'
import type { FormState, Step } from '../types'

export type FieldTypeV19 =
  | 'service_card'
  | 'select'
  | 'text'
  | 'textarea'
  | 'file'
  | 'address_search'
  | 'coordinates'
  | 'map_polygon'
  | 'number'
  | 'checklist'
  | 'multi_checkbox'
  | 'radio'
  | 'date'
  | 'time_slot'
  | 'phone'
  | 'boolean'

export interface GlobalFieldSpecV19 {
  fieldId: keyof FormState
  fieldName: string
  fieldAliases: string[]
  stepId: Step
  fieldType: FieldTypeV19
  required: boolean
  editable: boolean
  dependencies: Array<keyof FormState>
  validationRules: string[]
  navigationTarget: string
  updateTool: string
  clearTool: string
  verificationTool: string
}

export const GLOBAL_FIELD_REGISTRY_V19: readonly GlobalFieldSpecV19[] = [
  // ── STEP 1: Dịch vụ & Thông tin yêu cầu ──
  {
    fieldId: 'serviceId',
    fieldName: 'Dịch vụ giám sát',
    fieldAliases: ['dịch vụ', 'gói giám sát', 'loại giám sát', 'gói dịch vụ', 'dịch vụ giám sát', 'gói bay'],
    stepId: 1,
    fieldType: 'service_card',
    required: true,
    editable: true,
    dependencies: ['flightPurpose', 'agentChecklistItems'],
    validationRules: ['non_empty_valid_service_id'],
    navigationTarget: '[data-mimi-target="service-grid"]',
    updateTool: 'select_service',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'flightPurpose',
    fieldName: 'Mục đích chuyến bay',
    fieldAliases: ['mục đích bay', 'mục đích chuyến bay', 'lý do bay', 'mục đích sử dụng drone', 'mục đích'],
    stepId: 1,
    fieldType: 'select',
    required: true,
    editable: true,
    dependencies: ['otherFlightPurpose'],
    validationRules: ['valid_decree_288_flight_purpose'],
    navigationTarget: '[data-mimi-target="flight-purpose"]',
    updateTool: 'select_flight_purpose',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'otherFlightPurpose',
    fieldName: 'Chi tiết mục đích khác',
    fieldAliases: ['mục đích khác', 'chi tiết mục đích'],
    stepId: 1,
    fieldType: 'text',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['required_when_flightPurpose_is_OTHER'],
    navigationTarget: '[data-mimi-target="other-flight-purpose"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'title',
    fieldName: 'Tiêu đề yêu cầu',
    fieldAliases: ['tiêu đề', 'tên yêu cầu', 'tên đơn'],
    stepId: 1,
    fieldType: 'text',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['max_length_200'],
    navigationTarget: '[data-mimi-target="order-title"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'description',
    fieldName: 'Mô tả yêu cầu giám sát',
    fieldAliases: ['mô tả', 'ghi chú', 'nội dung yêu cầu', 'mô tả yêu cầu', 'mô tả giám sát', 'ô mô tả'],
    stepId: 1,
    fieldType: 'textarea',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['max_length_2000'],
    navigationTarget: '[data-mimi-target="description-textarea"]',
    updateTool: 'update_description',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'attachments',
    fieldName: 'Tệp đính kèm',
    fieldAliases: ['tệp đính kèm', 'đính kèm', 'file đính kèm', 'ảnh đính kèm', 'hình ảnh đính kèm', 'tài liệu đính kèm'],
    stepId: 1,
    fieldType: 'file',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['optional_user_provided_files_only'],
    navigationTarget: '[data-mimi-target="attachments"]',
    updateTool: 'open_attachment_picker',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },

  // ── STEP 2: Vị trí & Khu vực giám sát ──
  {
    fieldId: 'address',
    fieldName: 'Địa chỉ / Địa điểm giám sát',
    fieldAliases: ['địa chỉ', 'vị trí', 'địa điểm', 'khu vực bay', 'nơi bay', 'chỗ bay'],
    stepId: 2,
    fieldType: 'address_search',
    required: true,
    editable: true,
    dependencies: ['latitude', 'longitude', 'coverageArea', 'coverageAreaCenter'],
    validationRules: ['confirmed_geocoded_hcmc_address'],
    navigationTarget: '[data-mimi-target="location-search"]',
    updateTool: 'search_location',
    clearTool: 'clear_field',
    verificationTool: 'get_current_map_state',
  },
  {
    fieldId: 'latitude',
    fieldName: 'Vĩ độ (Latitude)',
    fieldAliases: ['vĩ độ', 'tọa độ', 'latitude', 'lat'],
    stepId: 2,
    fieldType: 'coordinates',
    required: true,
    editable: true,
    dependencies: ['coverageArea', 'coverageAreaCenter'],
    validationRules: ['finite_lat_inside_hcmc'],
    navigationTarget: '[data-mimi-target="coordinates"]',
    updateTool: 'set_coordinates',
    clearTool: 'clear_field',
    verificationTool: 'get_current_map_state',
  },
  {
    fieldId: 'longitude',
    fieldName: 'Kinh độ (Longitude)',
    fieldAliases: ['kinh độ', 'longitude', 'lng', 'lon'],
    stepId: 2,
    fieldType: 'coordinates',
    required: true,
    editable: true,
    dependencies: ['coverageArea', 'coverageAreaCenter'],
    validationRules: ['finite_lon_inside_hcmc'],
    navigationTarget: '[data-mimi-target="coordinates"]',
    updateTool: 'set_coordinates',
    clearTool: 'clear_field',
    verificationTool: 'get_current_map_state',
  },
  {
    fieldId: 'coverageArea',
    fieldName: 'Vùng giám sát (Polygon)',
    fieldAliases: ['vùng giám sát', 'vùng khoanh', 'khu vực khoanh', 'diện tích', 'polygon', 'hình vẽ', 'vùng bay'],
    stepId: 2,
    fieldType: 'map_polygon',
    required: true,
    editable: true,
    dependencies: ['radiusM', 'coverageAreaShape', 'coverageAreaCenter'],
    validationRules: ['valid_closed_polygon_inside_hcmc_positive_area'],
    navigationTarget: '[data-mimi-target="monitoring-map"]',
    updateTool: 'draw_area_by_hectares',
    clearTool: 'clear_area',
    verificationTool: 'validate_geometry',
  },
  {
    fieldId: 'coverageAreaShape',
    fieldName: 'Hình dạng vùng khoanh',
    fieldAliases: ['hình dạng vùng', 'hình tròn', 'hình chữ nhật', 'đa giác'],
    stepId: 2,
    fieldType: 'radio',
    required: false,
    editable: true,
    dependencies: ['coverageArea'],
    validationRules: ['valid_shape_enum'],
    navigationTarget: '[data-mimi-target="area-shape"]',
    updateTool: 'draw_area_by_hectares',
    clearTool: 'clear_area',
    verificationTool: 'get_current_map_state',
  },
  {
    fieldId: 'radiusM',
    fieldName: 'Bán kính vùng tròn (m)',
    fieldAliases: ['bán kính', 'đường kính'],
    stepId: 2,
    fieldType: 'number',
    required: false,
    editable: true,
    dependencies: ['coverageArea'],
    validationRules: ['positive_radius_meters'],
    navigationTarget: '[data-mimi-target="area-radius"]',
    updateTool: 'draw_circle',
    clearTool: 'clear_area',
    verificationTool: 'get_current_map_state',
  },
  {
    fieldId: 'altitudeM',
    fieldName: 'Độ cao bay dự kiến (m)',
    fieldAliases: ['độ cao', 'độ cao bay', 'cao độ'],
    stepId: 2,
    fieldType: 'number',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['positive_altitude_meters'],
    navigationTarget: '[data-mimi-target="altitude"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'estimatedLengthM',
    fieldName: 'Chiều dài tuyến dự kiến (m)',
    fieldAliases: ['chiều dài tuyến', 'độ dài tuyến'],
    stepId: 2,
    fieldType: 'text',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['optional_numeric_string'],
    navigationTarget: '[data-mimi-target="estimated-length"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'areaFiles',
    fieldName: 'Tệp KML/GeoJSON vùng bay',
    fieldAliases: ['file kml', 'file geojson', 'tệp bản đồ'],
    stepId: 2,
    fieldType: 'file',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['optional_user_provided_files_only'],
    navigationTarget: '[data-mimi-target="area-files"]',
    updateTool: 'open_attachment_picker',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },

  // ── STEP 3: Nội dung giám sát & Đầu ra ──
  {
    fieldId: 'agentChecklistItems',
    fieldName: 'Hạng mục nội dung giám sát (Checklist)',
    fieldAliases: ['checklist', 'hạng mục giám sát', 'nội dung giám sát', 'danh mục kiểm tra', 'hạng mục'],
    stepId: 3,
    fieldType: 'checklist',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['mandatory_checklist_items_selected'],
    navigationTarget: '[data-mimi-target="monitoring-checklist"]',
    updateTool: 'toggle_checklist_item',
    clearTool: 'clear_checklist',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'resultFormats',
    fieldName: 'Định dạng kết quả đầu ra',
    fieldAliases: ['định dạng kết quả', 'đầu ra', 'ảnh và video', 'báo cáo pdf', 'xuất file'],
    stepId: 3,
    fieldType: 'multi_checkbox',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['at_least_one_result_format'],
    navigationTarget: '[data-mimi-target="result-formats"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'deliveryMethods',
    fieldName: 'Phương thức nhận kết quả',
    fieldAliases: ['nhận kết quả', 'gửi email', 'tải về', 'phương thức bàn giao'],
    stepId: 3,
    fieldType: 'multi_checkbox',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['at_least_one_delivery_method'],
    navigationTarget: '[data-mimi-target="delivery-methods"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'resolution',
    fieldName: 'Độ phân giải hình ảnh/video',
    fieldAliases: ['độ phân giải', '4k', 'full hd', 'chất lượng video'],
    stepId: 3,
    fieldType: 'select',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['valid_resolution'],
    navigationTarget: '[data-mimi-target="resolution"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'dataRetentionDays',
    fieldName: 'Thời gian lưu trữ dữ liệu',
    fieldAliases: ['lưu trữ dữ liệu', 'thời gian lưu trữ'],
    stepId: 3,
    fieldType: 'radio',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['valid_retention_days'],
    navigationTarget: '[data-mimi-target="retention-days"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },

  // ── STEP 4: Liên hệ hiện trường & Quyền giám sát ──
  {
    fieldId: 'siteContactName',
    fieldName: 'Tên người liên hệ hiện trường',
    fieldAliases: ['người liên hệ', 'tên liên hệ', 'người phụ trách hiện trường', 'họ tên liên hệ'],
    stepId: 4,
    fieldType: 'text',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['non_empty_contact_name'],
    navigationTarget: '[data-mimi-target="site-contact-name"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'siteContactPhone',
    fieldName: 'Số điện thoại liên hệ hiện trường',
    fieldAliases: ['số điện thoại', 'sđt', 'điện thoại liên hệ', 'số liên hệ'],
    stepId: 4,
    fieldType: 'phone',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['valid_vn_phone_number'],
    navigationTarget: '[data-mimi-target="site-contact-phone"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'accessNotes',
    fieldName: 'Ghi chú ra vào hiện trường',
    fieldAliases: ['ghi chú hiện trường', 'lưu ý ra vào', 'hướng dẫn vào công trình'],
    stepId: 4,
    fieldType: 'textarea',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['max_length_1000'],
    navigationTarget: '[data-mimi-target="access-notes"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'monitoringRelationship',
    fieldName: 'Mối quan hệ với khu vực giám sát',
    fieldAliases: ['quyền giám sát', 'vai trò', 'chủ sở hữu', 'nhà thầu', 'người được ủy quyền'],
    stepId: 4,
    fieldType: 'select',
    required: true,
    editable: true,
    dependencies: ['otherMonitoringRelationship', 'monitoringAuthorizationDocuments'],
    validationRules: ['valid_relationship_enum'],
    navigationTarget: '[data-mimi-target="monitoring-relationship"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'monitoringAuthorizationConfirmed',
    fieldName: 'Xác nhận quyền hợp pháp giám sát',
    fieldAliases: ['xác nhận quyền giám sát', 'cam kết quyền giám sát'],
    stepId: 4,
    fieldType: 'boolean',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['must_be_true'],
    navigationTarget: '[data-mimi-target="authorization-confirm"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'permitStatus',
    fieldName: 'Tình trạng giấy phép bay',
    fieldAliases: ['giấy phép bay', 'phép bay', 'trạng thái giấy phép'],
    stepId: 4,
    fieldType: 'radio',
    required: false,
    editable: true,
    dependencies: ['permitNumber', 'permitExpiresOn', 'permitDocuments'],
    validationRules: ['valid_permit_status'],
    navigationTarget: '[data-mimi-target="permit-status"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },

  // ── STEP 5: Lịch bay & Dự phòng thời tiết ──
  {
    fieldId: 'preferredDateFrom',
    fieldName: 'Ngày bay dự kiến',
    fieldAliases: ['ngày bay', 'ngày giám sát', 'ngày thực hiện', 'lịch bay', 'ngày bắt đầu'],
    stepId: 5,
    fieldType: 'date',
    required: true,
    editable: true,
    dependencies: ['preferredDateTo', 'preferredTimeId'],
    validationRules: ['iso_date_at_least_7_days_ahead_asia_hcm'],
    navigationTarget: '[data-mimi-target="preferred-date-from"]',
    updateTool: 'update_schedule',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'preferredDateTo',
    fieldName: 'Ngày kết thúc dự kiến',
    fieldAliases: ['ngày kết thúc', 'đến ngày'],
    stepId: 5,
    fieldType: 'date',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['gte_preferredDateFrom'],
    navigationTarget: '[data-mimi-target="preferred-date-to"]',
    updateTool: 'update_schedule',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'preferredTimeId',
    fieldName: 'Khung giờ bay ưu tiên',
    fieldAliases: ['giờ bay', 'khung giờ', 'buổi bay', 'buổi sáng', 'buổi chiều', 'thời gian bay'],
    stepId: 5,
    fieldType: 'time_slot',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['valid_preferred_time_id'],
    navigationTarget: '[data-mimi-target="preferred-time"]',
    updateTool: 'update_schedule',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'recurrenceType',
    fieldName: 'Tần suất lặp lại',
    fieldAliases: ['lặp lại', 'định kỳ', 'hàng tuần', 'hàng tháng'],
    stepId: 5,
    fieldType: 'radio',
    required: false,
    editable: true,
    dependencies: ['recurrenceOccurrences'],
    validationRules: ['valid_recurrence_enum'],
    navigationTarget: '[data-mimi-target="recurrence"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },
  {
    fieldId: 'weatherFallback',
    fieldName: 'Phương án xử lý thời tiết xấu',
    fieldAliases: ['thời tiết xấu', 'dự phòng thời tiết', 'trời mưa'],
    stepId: 5,
    fieldType: 'radio',
    required: false,
    editable: true,
    dependencies: [],
    validationRules: ['valid_weather_fallback'],
    navigationTarget: '[data-mimi-target="weather-fallback"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'get_form_state',
  },

  // ── STEP 6: Kiểm tra & Xác nhận gửi đơn ──
  {
    fieldId: 'termsAccepted',
    fieldName: 'Đồng ý điều khoản & bảo mật dữ liệu',
    fieldAliases: ['điều khoản', 'cam kết bảo mật', 'đồng ý điều khoản'],
    stepId: 6,
    fieldType: 'boolean',
    required: true,
    editable: true,
    dependencies: [],
    validationRules: ['must_be_true_before_submit'],
    navigationTarget: '[data-mimi-target="terms-accepted"]',
    updateTool: 'update_field',
    clearTool: 'clear_field',
    verificationTool: 'review_request',
  },
] as const

export const FIELD_BY_ID_V19: Record<string, GlobalFieldSpecV19> = Object.fromEntries(
  GLOBAL_FIELD_REGISTRY_V19.map((f) => [f.fieldId, f]),
)

export interface DependencyImpactV19 {
  changedField: keyof FormState
  affectedFields: Array<keyof FormState>
  invalidatedFields: Array<keyof FormState>
  pricingRecalculated: boolean
  notesVi: string[]
}

/**
 * Evaluates real business dependencies after a field change.
 * Never clears dependent fields if their current value remains valid!
 */
export function evaluateDependencyImpactV19(
  changedField: keyof FormState,
  beforeForm: FormState,
  afterForm: FormState,
): DependencyImpactV19 {
  const spec = FIELD_BY_ID_V19[changedField]
  const affectedFields = spec ? [...spec.dependencies] : []
  const invalidatedFields: Array<keyof FormState> = []
  const notesVi: string[] = []
  let pricingRecalculated = false

  if (changedField === 'serviceId' && beforeForm.serviceId !== afterForm.serviceId) {
    pricingRecalculated = true
    notesVi.push('Chi phí dự kiến đã được cập nhật theo dịch vụ mới.')
    if (afterForm.flightPurpose) {
      notesVi.push('Mục đích chuyến bay cũ vẫn hợp lệ nên được giữ nguyên.')
    }
  }

  if (changedField === 'address' && beforeForm.address !== afterForm.address) {
    if (afterForm.coverageArea && beforeForm.coverageArea === afterForm.coverageArea) {
      invalidatedFields.push('coverageArea')
      notesVi.push('Vùng giám sát cũ đang nằm ở vị trí trước đó nên cần cập nhật theo địa chỉ mới.')
    }
  }

  if (changedField === 'coverageArea') {
    pricingRecalculated = true
    if (!afterForm.coverageArea || !isValidCoverageArea(afterForm.coverageArea)) {
      invalidatedFields.push('coverageArea')
    }
  }

  if (changedField === 'preferredDateFrom' && afterForm.preferredDateTo) {
    if (afterForm.preferredDateTo < afterForm.preferredDateFrom) {
      invalidatedFields.push('preferredDateTo')
      notesVi.push('Ngày kết thúc cũ sớm hơn ngày bắt đầu mới nên cần điều chỉnh.')
    }
  }

  if (changedField === 'flightPurpose' && afterForm.flightPurpose === 'OTHER' && !afterForm.otherFlightPurpose.trim()) {
    invalidatedFields.push('otherFlightPurpose')
  }

  return {
    changedField,
    affectedFields,
    invalidatedFields,
    pricingRecalculated,
    notesVi,
  }
}

export interface DynamicProgressV19 {
  percent: number
  completedRequired: number
  totalRequired: number
  missingRequiredFields: Array<keyof FormState>
  skippedOptionalFields: Array<keyof FormState>
  readyToSubmit: boolean
  stepCompletion: Record<Step, boolean>
}

/**
 * Computes honest dynamic completion percentage strictly from real FormState validity.
 * - Never returns 100% unless ALL required fields across all 6 steps are valid.
 * - Immediately decreases if a user clears a required field.
 * - Never drops unfairly when a user edits a field to another valid value.
 */
export function computeDynamicProgressV19(
  form: FormState,
  checklistValid: boolean,
  skippedOptionals: Array<keyof FormState> = [],
): DynamicProgressV19 {
  const areaMetrics = form.coverageArea ? coverageAreaMetrics(form.coverageArea) : null
  const checks: Array<{ field: keyof FormState; step: Step; valid: boolean }> = [
    { field: 'serviceId', step: 1, valid: Boolean(form.serviceId?.trim()) },
    {
      field: 'flightPurpose',
      step: 1,
      valid:
        Boolean(form.flightPurpose) &&
        (form.flightPurpose !== 'OTHER' || Boolean(form.otherFlightPurpose?.trim())),
    },
    {
      field: 'address',
      step: 2,
      valid:
        Boolean(form.address?.trim()) &&
        form.locationStatus === 'confirmed' &&
        Number.isFinite(Number(form.latitude)) &&
        Number.isFinite(Number(form.longitude)),
    },
    {
      field: 'coverageArea',
      step: 2,
      valid: Boolean(form.coverageArea && isValidCoverageArea(form.coverageArea) && (areaMetrics?.areaM2 ?? 0) > 0),
    },
    { field: 'agentChecklistItems', step: 3, valid: Boolean(checklistValid) },
    { field: 'resultFormats', step: 3, valid: (form.resultFormats?.length ?? 0) > 0 },
    { field: 'deliveryMethods', step: 3, valid: (form.deliveryMethods?.length ?? 0) > 0 },
    { field: 'siteContactName', step: 4, valid: Boolean(form.siteContactName?.trim()) },
    {
      field: 'siteContactPhone',
      step: 4,
      valid: /^(0|\+84)\d{8,10}$/.test((form.siteContactPhone ?? '').replace(/[\s.-]/g, '')),
    },
    { field: 'monitoringRelationship', step: 4, valid: Boolean(form.monitoringRelationship) },
    { field: 'monitoringAuthorizationConfirmed', step: 4, valid: Boolean(form.monitoringAuthorizationConfirmed) },
    { field: 'preferredDateFrom', step: 5, valid: /^\d{4}-\d{2}-\d{2}$/.test(form.preferredDateFrom ?? '') },
    { field: 'preferredTimeId', step: 5, valid: Boolean(form.preferredTimeId?.trim()) },
    { field: 'termsAccepted', step: 6, valid: Boolean(form.termsAccepted) },
  ]

  const completedRequired = checks.filter((c) => c.valid).length
  const totalRequired = checks.length
  const missingRequiredFields = checks.filter((c) => !c.valid).map((c) => c.field)
  const readyToSubmit = missingRequiredFields.length === 0

  const stepCompletion: Record<Step, boolean> = {
    1: checks.filter((c) => c.step === 1).every((c) => c.valid),
    2: checks.filter((c) => c.step === 2).every((c) => c.valid),
    3: checks.filter((c) => c.step === 3).every((c) => c.valid),
    4: checks.filter((c) => c.step === 4).every((c) => c.valid),
    5: checks.filter((c) => c.step === 5).every((c) => c.valid),
    6: readyToSubmit,
  }

  // Cap at 99% if not readyToSubmit so UI NEVER falsely shows 100% before submission readiness
  const rawPct = Math.round((completedRequired / totalRequired) * 100)
  const percent = readyToSubmit ? 100 : Math.min(99, rawPct)

  return {
    percent,
    completedRequired,
    totalRequired,
    missingRequiredFields,
    skippedOptionalFields: [...new Set(skippedOptionals)],
    readyToSubmit,
    stepCompletion,
  }
}

/**
 * MIMI AI V15 — Proactive Conversational Form Filling & Autonomous Workflow Engine.
 *
 * Grounded 100% in the real 6-step CreateOrderPage schema (`FormState`, `FLIGHT_PURPOSES`,
 * `MONITORING_RELATIONSHIPS`, `validators.ts`). Never invents fake fields or fake options.
 */

import type {
  FlightPurpose,
  FormState,
  MonitoringRelationship,
  Step,
} from './types'
import { FLIGHT_PURPOSES, MONITORING_RELATIONSHIPS } from './types'
import { preferredTimeLabel, type AgentServiceOption, type PreferredTimeCatalogItem } from './orderActionAgent'
import { analyzeUtteranceV10 } from './v10VoiceIntelligence'
import { nextStep as nextWizardStep } from './steps'

// ── 19-State Conversation State Machine ──────────────────────────────────────

export type V15ConversationState =
  | 'IDLE'
  | 'GREETING'
  | 'ANALYZING_FORM'
  | 'ASKING_FIELD'
  | 'WAITING_FOR_ANSWER'
  | 'EXTRACTING_INFORMATION'
  | 'VALIDATING'
  | 'EXECUTING_UI_ACTION'
  | 'VERIFYING_ACTION'
  | 'ASKING_CLARIFICATION'
  | 'CORRECTING_FIELD'
  | 'STEP_COMPLETED'
  | 'ADVANCING_STEP'
  | 'REVIEWING_REQUEST'
  | 'WAITING_FINAL_CONFIRMATION'
  | 'SUBMITTING'
  | 'COMPLETED'
  | 'PAUSED'
  | 'ERROR_RECOVERY'

export const V15_STATE_LABELS_VI: Record<V15ConversationState, string> = {
  IDLE: 'Sẵn sàng',
  GREETING: 'Chào hỏi',
  ANALYZING_FORM: 'Đang đọc form...',
  ASKING_FIELD: 'Đang hỏi thông tin',
  WAITING_FOR_ANSWER: 'Đang chờ bạn trả lời',
  EXTRACTING_INFORMATION: 'Đang phân tích...',
  VALIDATING: 'Đang kiểm tra hợp lệ...',
  EXECUTING_UI_ACTION: 'Đang thao tác trên trang...',
  VERIFYING_ACTION: 'Đang xác minh...',
  ASKING_CLARIFICATION: 'Cần làm rõ thêm',
  CORRECTING_FIELD: 'Đang cập nhật lại...',
  STEP_COMPLETED: 'Xong bước này',
  ADVANCING_STEP: 'Đang chuyển bước...',
  REVIEWING_REQUEST: 'Đang rà soát yêu cầu',
  WAITING_FINAL_CONFIRMATION: 'Chờ xác nhận gửi đơn',
  SUBMITTING: 'Đang gửi yêu cầu...',
  COMPLETED: 'Hoàn tất',
  PAUSED: 'Đang tạm dừng',
  ERROR_RECOVERY: 'Đang khôi phục',
}

// ── Dynamic Slot Metadata ────────────────────────────────────────────────────

export type SlotFieldType =
  | 'card_select'
  | 'select'
  | 'textarea'
  | 'text'
  | 'number'
  | 'phone'
  | 'file_optional'
  | 'map_location'
  | 'items'
  | 'date'
  | 'checkbox'

export type SlotCompletionStatus = 'completed' | 'missing' | 'invalid' | 'skipped'
export type SlotValueSource = 'ui' | 'ai' | 'user' | 'default'

export interface SlotOption {
  value: string
  label: string
  price?: number | null
}

export interface WorkflowSlot {
  fieldId: string
  fieldName: string
  fieldType: SlotFieldType
  step: Step
  currentValue: unknown
  required: boolean
  visible: boolean
  enabled: boolean
  validationRules: string[]
  availableOptions: SlotOption[]
  dependencies: string[]
  questionTemplate: string
  altQuestionTemplate: string
  targetSelector: string
  completionStatus: SlotCompletionStatus
  confidenceScore: number
  valueSource: SlotValueSource
}

// ── Exact Flight Purpose & Relationship Catalogs (from source code) ──────────

export const FLIGHT_PURPOSE_LABELS_VI: Record<FlightPurpose, string> = {
  SURVEY_MONITORING: 'Đo đạc, khảo sát, giám sát từ trên cao',
  AGRICULTURE: 'Nông nghiệp',
  CONSTRUCTION_MONITORING: 'Giám sát tiến độ công trình',
  INDUSTRIAL_INSPECTION: 'Kiểm tra nhà xưởng và cơ sở sản xuất',
  AREA_MONITORING: 'Giám sát khu vực',
  FOREST_MONITORING: 'Giám sát tài nguyên rừng',
  OTHER: 'Mục đích khác',
}

export const MONITORING_RELATIONSHIP_LABELS_VI: Record<MonitoringRelationship, string> = {
  OWNER: 'Chủ sở hữu',
  INVESTOR: 'Chủ đầu tư',
  CONSTRUCTION_UNIT: 'Đơn vị thi công',
  MANAGEMENT_UNIT: 'Đơn vị quản lý',
  SUPERVISION_CONSULTANT: 'Tư vấn giám sát',
  AUTHORIZED_PERSON: 'Người được ủy quyền',
  CONTRACTOR: 'Nhà thầu thi công',
  MANAGER_OR_SUPERVISOR: 'Quản lý / Giám sát',
  OTHER: 'Mối quan hệ khác',
}

const PHONE_RE = /^[+0-9 ().-]{8,20}$/

export interface ProactiveSessionMemory {
  conversationState: V15ConversationState
  skippedFields: Set<string>
  pendingSlots: Partial<FormState>
  lastAskedFieldId: string | null
  askedCountByField: Record<string, number>
  previousServiceId: string | null
  recommendedServiceId: string | null
  lastConfirmedUploadPrompted: boolean
  autoAdvance: boolean
}

export function createProactiveMemory(autoAdvance = true): ProactiveSessionMemory {
  return {
    conversationState: 'IDLE',
    skippedFields: new Set<string>(),
    pendingSlots: {},
    lastAskedFieldId: null,
    askedCountByField: {},
    previousServiceId: null,
    recommendedServiceId: null,
    lastConfirmedUploadPrompted: false,
    autoAdvance,
  }
}

export interface WorkflowRuntimeContext {
  form: FormState
  step: Step
  services: Array<AgentServiceOption & { defaultPrice?: number | null; description?: string | null }>
  preferredTimes: PreferredTimeCatalogItem[]
  stepValidity: Record<number, boolean>
  checklistValid: boolean
  memory: ProactiveSessionMemory
}

export interface ExecutedUiChange {
  fieldId: string
  actionType: string
  previousValue: unknown
  newValue: unknown
  targetSelector: string
  verified: boolean
}

export interface ProactiveTurnResult {
  intent: string
  conversationState: V15ConversationState
  extractedSlots: Record<string, unknown>
  uiActions: ExecutedUiChange[]
  nextForm: FormState
  nextStep: Step
  reply: string
  nextQuestionFieldId: string | null
  highlightSelector: string | null
  validationPassed: boolean
  openUploadDialog?: boolean
  openFinalConfirmModal?: boolean
  needsLlmFallback?: boolean
  progressPercent: number
  completedRequiredCount: number
  totalRequiredCount: number
}

// ── Text Normalization Helpers ───────────────────────────────────────────────

export function normalizeVi(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatVnd(amount: number | null | undefined): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return 'liên hệ báo giá'
  return `${amount.toLocaleString('vi-VN')} đồng`
}

// ── Dynamic Slot Builder (Real UI Single Source of Truth) ────────────────────

export function buildWorkflowSlots(ctx: WorkflowRuntimeContext): WorkflowSlot[] {
  const { form, services, preferredTimes, checklistValid, memory } = ctx
  const serviceOptions: SlotOption[] = services.map((s) => ({
    value: s.id,
    label: s.name,
    price: s.defaultPrice ?? null,
  }))
  const purposeOptions: SlotOption[] = FLIGHT_PURPOSES.map((p) => ({
    value: p,
    label: FLIGHT_PURPOSE_LABELS_VI[p],
  }))
  const relOptions: SlotOption[] = MONITORING_RELATIONSHIPS.map((r) => ({
    value: r,
    label: MONITORING_RELATIONSHIP_LABELS_VI[r],
  }))
  const timeOptions: SlotOption[] = preferredTimes.map((t) => ({
    value: t.id,
    label: preferredTimeLabel(t),
  }))

  const serviceNamesList =
    services.length > 0
      ? services.map((s) => s.name).join(', ')
      : 'Kiểm tra nhà xưởng, Giám sát khu vực, Giám sát rừng, Giám sát công trình'

  const phoneClean = form.siteContactPhone.trim()
  const phoneValid = Boolean(phoneClean) && PHONE_RE.test(phoneClean)

  const slots: WorkflowSlot[] = [
    // Step 1
    {
      fieldId: 'serviceId',
      fieldName: 'Dịch vụ giám sát',
      fieldType: 'card_select',
      step: 1,
      currentValue: form.serviceId,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required', 'must_exist_in_active_services'],
      availableOptions: serviceOptions,
      dependencies: [],
      questionTemplate: `Bạn muốn drone hỗ trợ dịch vụ nào trong các gói: ${serviceNamesList} vậy nè?`,
      altQuestionTemplate: 'Bạn đang cần kiểm tra nhà xưởng, giám sát khu vực, rừng hay công trình xây dựng nè?',
      targetSelector: '.co-service-grid, .co-service-card',
      completionStatus: form.serviceId ? 'completed' : 'missing',
      confidenceScore: form.serviceId ? 1 : 0,
      valueSource: form.serviceId ? 'ui' : 'default',
    },
    {
      fieldId: 'flightPurpose',
      fieldName: 'Mục đích chuyến bay',
      fieldType: 'select',
      step: 1,
      currentValue: form.flightPurpose,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required', 'must_exist_in_FLIGHT_PURPOSES'],
      availableOptions: purposeOptions,
      dependencies: ['serviceId'],
      questionTemplate:
        'Tiếp theo mình chọn mục đích chuyến bay để ghi vào hồ sơ xin phép bay nha! Nếu theo dõi xây dựng thì chọn Giám sát tiến độ công trình; kiểm tra mái hoặc nhà máy thì chọn Kiểm tra nhà xưởng và cơ sở sản xuất; đo đạc bản đồ thì chọn Đo đạc khảo sát từ trên cao; quan sát mặt bằng thì chọn Giám sát khu vực; ngoài ra còn có Giám sát tài nguyên rừng, Nông nghiệp hoặc Mục đích khác. Bạn chọn mục đích nào nè?',
      altQuestionTemplate:
        'Bạn chọn mục đích chuyến bay giúp MiMi nha: Đo đạc khảo sát từ trên cao, Giám sát tiến độ công trình, Kiểm tra nhà xưởng, Giám sát khu vực, Giám sát tài nguyên rừng, Nông nghiệp hoặc Mục đích khác?',
      targetSelector: '#co-flight-purpose, select[aria-label*="Mục đích"], [name="flightPurpose"]',
      completionStatus: form.flightPurpose ? 'completed' : 'missing',
      confidenceScore: form.flightPurpose ? 1 : 0,
      valueSource: form.flightPurpose ? 'ui' : 'default',
    },
    {
      fieldId: 'otherFlightPurpose',
      fieldName: 'Chi tiết mục đích khác',
      fieldType: 'text',
      step: 1,
      currentValue: form.otherFlightPurpose,
      required: form.flightPurpose === 'OTHER',
      visible: form.flightPurpose === 'OTHER',
      enabled: form.flightPurpose === 'OTHER',
      validationRules: ['required_if_flightPurpose_OTHER', 'max_200'],
      availableOptions: [],
      dependencies: ['flightPurpose'],
      questionTemplate: 'Bạn nói rõ mục đích chuyến bay khác giúp MiMi điền vào nhé?',
      altQuestionTemplate: 'Bạn muốn ghi mục đích cụ thể nào cho chuyến bay này nè?',
      targetSelector: 'input[aria-label*="Mục đích khác"]',
      completionStatus:
        form.flightPurpose !== 'OTHER'
          ? 'skipped'
          : form.otherFlightPurpose.trim()
            ? 'completed'
            : 'missing',
      confidenceScore: form.otherFlightPurpose.trim() ? 1 : 0,
      valueSource: form.otherFlightPurpose.trim() ? 'ui' : 'default',
    },
    {
      fieldId: 'description',
      fieldName: 'Mô tả yêu cầu giám sát',
      fieldType: 'textarea',
      step: 1,
      currentValue: form.description,
      required: false,
      visible: true,
      enabled: true,
      validationRules: ['max_2000'],
      availableOptions: [],
      dependencies: ['serviceId'],
      questionTemplate: 'Bạn muốn drone giám sát những nội dung cụ thể nào tại khu vực đó nè?',
      altQuestionTemplate: 'Bạn mô tả thêm các hạng mục hoặc khu vực cần drone quay chụp giúp MiMi nha.',
      targetSelector: 'textarea[placeholder*="drone"], textarea',
      completionStatus: form.description.trim()
        ? 'completed'
        : memory.skippedFields.has('description')
          ? 'skipped'
          : 'missing',
      confidenceScore: form.description.trim() ? 1 : 0,
      valueSource: form.description.trim() ? 'ui' : 'default',
    },
    {
      fieldId: 'areaFiles',
      fieldName: 'Tệp đính kèm',
      fieldType: 'file_optional',
      step: 1,
      currentValue: form.areaFiles,
      required: false,
      visible: true,
      enabled: true,
      validationRules: ['optional'],
      availableOptions: [],
      dependencies: [],
      questionTemplate: 'Bạn có hình ảnh, bản vẽ hoặc tài liệu nào muốn gửi kèm hông? Nếu không cần thì nói bỏ qua giúp MiMi nha.',
      altQuestionTemplate: 'Bạn có cần đính kèm thêm bản vẽ hay ảnh khu vực không nè?',
      targetSelector: '.co-upload-dropzone, input[type="file"]',
      completionStatus:
        form.areaFiles.length > 0
          ? 'completed'
          : memory.skippedFields.has('areaFiles')
            ? 'skipped'
            : 'missing',
      confidenceScore: form.areaFiles.length > 0 ? 1 : 0,
      valueSource: form.areaFiles.length > 0 ? 'ui' : 'default',
    },
    // Step 2
    {
      fieldId: 'location',
      fieldName: 'Vị trí & phạm vi bay',
      fieldType: 'map_location',
      step: 2,
      currentValue: { address: form.address, status: form.locationStatus, shape: form.coverageAreaShape },
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['locationStatus_confirmed', 'inside_HCMC', 'valid_coverageArea'],
      availableOptions: [],
      dependencies: ['serviceId'],
      questionTemplate: 'Bây giờ bạn chọn địa chỉ và khoanh vùng giám sát trên bản đồ (hoặc đọc tên địa điểm tại TP.HCM) giúp MiMi nha!',
      altQuestionTemplate: 'Bạn muốn bay giám sát ở địa chỉ hoặc quận nào tại TP.HCM nè?',
      targetSelector: '.co-map-panel, .leaflet-container',
      completionStatus:
        form.locationStatus === 'confirmed' && Boolean(form.coverageAreaShape) && Boolean(form.coverageArea)
          ? 'completed'
          : 'missing',
      confidenceScore: form.locationStatus === 'confirmed' ? 1 : 0,
      valueSource: form.address ? 'ui' : 'default',
    },
    // Step 2 (merged): monitoring items priced from the admin catalog
    {
      fieldId: 'monitoringItems',
      fieldName: 'Hạng mục giám sát',
      fieldType: 'items',
      step: 2,
      currentValue: checklistValid,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['monitoring_items_valid'],
      availableOptions: [],
      dependencies: ['serviceId'],
      questionTemplate: 'Ở bước 2, bạn muốn giám sát hạng mục nào? Bạn nói loại quan sát, hoặc bấm "Ghim điểm"/"Khoanh item" rồi bấm lên bản đồ nhé.',
      altQuestionTemplate: 'Bạn kiểm tra lại các hạng mục giám sát và báo giá ở bước 2 giúp MiMi nha.',
      targetSelector: '.iq-items, .iq-quote',
      completionStatus: checklistValid ? 'completed' : 'missing',
      confidenceScore: checklistValid ? 1 : 0,
      valueSource: checklistValid ? 'ui' : 'default',
    },
    // Step 4
    {
      fieldId: 'siteContactName',
      fieldName: 'Người liên hệ tại hiện trường',
      fieldType: 'text',
      step: 4,
      currentValue: form.siteContactName,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required'],
      availableOptions: [],
      dependencies: [],
      questionTemplate: 'Cho MiMi xin tên người liên hệ trực tiếp tại hiện trường nha!',
      altQuestionTemplate: 'Ai sẽ là người phối hợp với đội bay tại hiện trường vậy bạn?',
      targetSelector: 'input[name="siteContactName"], #co-site-contact-name',
      completionStatus: form.siteContactName.trim() ? 'completed' : 'missing',
      confidenceScore: form.siteContactName.trim() ? 1 : 0,
      valueSource: form.siteContactName.trim() ? 'ui' : 'default',
    },
    {
      fieldId: 'siteContactPhone',
      fieldName: 'Số điện thoại liên hệ',
      fieldType: 'phone',
      step: 4,
      currentValue: form.siteContactPhone,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required', 'phone_8_to_20_chars'],
      availableOptions: [],
      dependencies: [],
      questionTemplate: 'Bạn đọc số điện thoại của người liên hệ hiện trường giúp MiMi điền luôn nhé!',
      altQuestionTemplate: 'Số điện thoại để đội bay gọi khi đến hiện trường là số nào nè?',
      targetSelector: 'input[name="siteContactPhone"], #co-site-contact-phone',
      completionStatus: phoneValid ? 'completed' : phoneClean ? 'invalid' : 'missing',
      confidenceScore: phoneValid ? 1 : 0,
      valueSource: phoneClean ? 'ui' : 'default',
    },
    {
      fieldId: 'accessNotes',
      fieldName: 'Ghi chú tiếp cận hiện trường',
      fieldType: 'textarea',
      step: 4,
      currentValue: form.accessNotes,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required'],
      availableOptions: [],
      dependencies: [],
      questionTemplate: 'Đội bay cần lưu ý gì khi vào khu vực hiện trường (cổng vào, bảo vệ, giờ mở cửa) hông?',
      altQuestionTemplate: 'Bạn cho MiMi xin ghi chú hướng dẫn vào hiện trường nha.',
      targetSelector: 'textarea[name="accessNotes"], #co-access-notes',
      completionStatus: form.accessNotes.trim() ? 'completed' : 'missing',
      confidenceScore: form.accessNotes.trim() ? 1 : 0,
      valueSource: form.accessNotes.trim() ? 'ui' : 'default',
    },
    {
      fieldId: 'monitoringRelationship',
      fieldName: 'Mối quan hệ với khu vực giám sát',
      fieldType: 'select',
      step: 4,
      currentValue: form.monitoringRelationship,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required'],
      availableOptions: relOptions,
      dependencies: [],
      questionTemplate: 'Bạn là chủ sở hữu, người được ủy quyền, nhà thầu hay quản lý khu vực này nè?',
      altQuestionTemplate: 'Mối quan hệ của bạn với khu vực cần bay là gì vậy?',
      targetSelector: 'select[name="monitoringRelationship"], #co-monitoring-relationship',
      completionStatus: form.monitoringRelationship ? 'completed' : 'missing',
      confidenceScore: form.monitoringRelationship ? 1 : 0,
      valueSource: form.monitoringRelationship ? 'ui' : 'default',
    },
    {
      fieldId: 'monitoringAuthorizationConfirmed',
      fieldName: 'Xác nhận quyền giám sát',
      fieldType: 'checkbox',
      step: 4,
      currentValue: form.monitoringAuthorizationConfirmed,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['must_be_true'],
      availableOptions: [],
      dependencies: ['monitoringRelationship'],
      questionTemplate: 'Bạn xác nhận mình có quyền hợp pháp cho phép bay giám sát tại khu vực này nhé?',
      altQuestionTemplate: 'Mình tick xác nhận quyền giám sát hợp pháp luôn nha bạn?',
      targetSelector: 'input[name="monitoringAuthorizationConfirmed"], #co-auth-confirm',
      completionStatus: form.monitoringAuthorizationConfirmed ? 'completed' : 'missing',
      confidenceScore: form.monitoringAuthorizationConfirmed ? 1 : 0,
      valueSource: form.monitoringAuthorizationConfirmed ? 'ui' : 'default',
    },
    // Step 5
    {
      fieldId: 'preferredDateFrom',
      fieldName: 'Ngày bắt đầu bay mong muốn',
      fieldType: 'date',
      step: 5,
      currentValue: form.preferredDateFrom,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required', 'at_least_7_days_ahead'],
      availableOptions: [],
      dependencies: [],
      questionTemplate: 'Bạn muốn đặt lịch bay từ ngày nào nè?',
      altQuestionTemplate: 'Ngày bắt đầu bay dự kiến của bạn là ngày mấy vậy?',
      targetSelector: 'input[name="preferredDateFrom"], #co-date-from',
      completionStatus: form.preferredDateFrom ? 'completed' : 'missing',
      confidenceScore: form.preferredDateFrom ? 1 : 0,
      valueSource: form.preferredDateFrom ? 'ui' : 'default',
    },
    {
      fieldId: 'preferredTimeId',
      fieldName: 'Khung giờ bay ưu tiên',
      fieldType: 'select',
      step: 5,
      currentValue: form.preferredTimeId,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required'],
      availableOptions: timeOptions,
      dependencies: ['preferredDateFrom'],
      questionTemplate: `Bạn muốn chọn khung giờ bay nào nè (${preferredTimes.map((t) => t.name).join(', ') || 'Buổi sáng / Buổi chiều'})?`,
      altQuestionTemplate: 'Bạn ưu tiên bay buổi sáng hay buổi chiều vậy?',
      targetSelector: '.co-time-slot, #co-preferred-time',
      completionStatus: form.preferredTimeId ? 'completed' : 'missing',
      confidenceScore: form.preferredTimeId ? 1 : 0,
      valueSource: form.preferredTimeId ? 'ui' : 'default',
    },
    // Step 6
    {
      fieldId: 'deliverableTypeId',
      fieldName: 'Hình thức kết quả bàn giao',
      fieldType: 'select',
      step: 6,
      currentValue: form.deliverableTypeId,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['required'],
      availableOptions: [],
      dependencies: [],
      questionTemplate: 'Ở bước cuối, bạn chọn định dạng kết quả bàn giao mong muốn giúp MiMi nhé!',
      altQuestionTemplate: 'Bạn muốn nhận ảnh, video hay báo cáo PDF nè?',
      targetSelector: '.co-deliverables, [data-step="6"]',
      completionStatus: form.deliverableTypeId ? 'completed' : 'missing',
      confidenceScore: form.deliverableTypeId ? 1 : 0,
      valueSource: form.deliverableTypeId ? 'ui' : 'default',
    },
    {
      fieldId: 'termsAccepted',
      fieldName: 'Đồng ý điều khoản dịch vụ',
      fieldType: 'checkbox',
      step: 6,
      currentValue: form.termsAccepted,
      required: true,
      visible: true,
      enabled: true,
      validationRules: ['must_be_true'],
      availableOptions: [],
      dependencies: ['deliverableTypeId'],
      questionTemplate: 'Bạn đồng ý với điều khoản dịch vụ để MiMi mở bảng xác nhận gửi đơn nha?',
      altQuestionTemplate: 'Mình tick đồng ý điều khoản rồi rà soát lần cuối trước khi gửi đơn nghen?',
      targetSelector: 'input[name="termsAccepted"], #co-terms',
      completionStatus: form.termsAccepted ? 'completed' : 'missing',
      confidenceScore: form.termsAccepted ? 1 : 0,
      valueSource: form.termsAccepted ? 'ui' : 'default',
    },
  ]

  return slots
}

// ── Entity & Slot Extractors ─────────────────────────────────────────────────

function inferServiceFromText(
  norm: string,
  services: WorkflowRuntimeContext['services'],
  previousServiceId: string | null,
  currentServiceId: string,
): { service: WorkflowRuntimeContext['services'][number] | null; ambiguous?: boolean } {
  if (!services.length) return { service: null }

  // Contextual positional & price references
  if (/\b(cai dau tien|goi dau tien|so 1|thu nhat|ben trai tren)\b/.test(norm)) {
    return { service: services[0] }
  }
  if (/\b(cai thu hai|goi thu hai|so 2|thu 2)\b/.test(norm) && services.length >= 2) {
    return { service: services[1] }
  }
  if (/\b(cai thu ba|goi thu ba|so 3|thu 3)\b/.test(norm) && services.length >= 3) {
    return { service: services[2] }
  }
  if (/\b(cai thu tu|goi thu tu|so 4|thu 4|cai cuoi)\b/.test(norm) && services.length >= 4) {
    return { service: services[3] }
  }
  if (/\b(re nhat|thap nhat|tiet kiem nhat)\b/.test(norm)) {
    const priced = [...services].filter((s) => typeof s.defaultPrice === 'number' && s.defaultPrice > 0)
    if (priced.length) {
      priced.sort((a, b) => (a.defaultPrice ?? 0) - (b.defaultPrice ?? 0))
      return { service: priced[0] }
    }
  }
  if (/\b(cai luc nay|cai cu|nhu luc nay)\b/.test(norm) && previousServiceId) {
    const prev = services.find((s) => s.id === previousServiceId)
    if (prev) return { service: prev }
  }
  if (/\b(doi sang cai khac|chon cai khac)\b/.test(norm)) {
    return { service: null, ambiguous: true }
  }

  // Exact / semantic Vietnamese keyword matching against REAL available services
  const scored = services
    .map((svc) => {
      const sNorm = normalizeVi(svc.name)
      let score = 0
      if (norm.includes(sNorm)) score += 10
      if (sNorm.includes('nha xuong') && /\b(nha xuong|xuong|mai ton|mai nha xuong|nha may|kho bai|nha suong)\b/.test(norm)) score += 8
      if (sNorm.includes('cong trinh') && /\b(cong trinh|xay dung|thi cong|tien do xay|tien do thi cong|du an xay)\b/.test(norm)) score += 8
      if (sNorm.includes('khu vuc') && /\b(khu vuc|tong the khu|toan khu|dat dai|an ninh khu|mat bang)\b/.test(norm)) score += 8
      if (sNorm.includes('rung') && /\b(rung|lam nghiep|tham thuc vat|cay rung|chay rung)\b/.test(norm)) score += 8
      if (sNorm.includes('mat troi') && /\b(pin mat troi|dien mat troi|solar|tam pin)\b/.test(norm)) score += 8
      if (sNorm.includes('nong nghiep') && /\b(nong nghiep|ruong|vuon|cay trong)\b/.test(norm)) score += 8
      return { svc, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)

  if (scored.length === 1) return { service: scored[0].svc }
  if (scored.length >= 2) {
    // Handle negation ("không muốn giám sát công trình nữa, đổi sang kiểm tra nhà xưởng")
    for (const item of scored) {
      const sNorm = normalizeVi(item.svc.name)
      const negatedRe = new RegExp(`(khong|bo|huy|thoi)[^,.]{0,24}${sNorm.split(' ').slice(-2).join(' ')}`)
      if (!negatedRe.test(norm) && item.svc.id !== currentServiceId) {
        return { service: item.svc }
      }
    }
    return { service: scored[0].svc }
  }

  return { service: null }
}

function inferFlightPurposeFromText(norm: string): FlightPurpose | null {
  if (/\b(tien do|thi cong|xay dung|giam sat cong trinh|theo doi cong trinh)\b/.test(norm)) {
    return 'CONSTRUCTION_MONITORING'
  }
  if (/\b(nha xuong|cong nghiep|nha may|mai ton|co so san xuat|kiem tra xuong)\b/.test(norm)) {
    return 'INDUSTRIAL_INSPECTION'
  }
  if (/\b(nong nghiep|vuon|ruong|cay trong|mua mang)\b/.test(norm)) {
    return 'AGRICULTURE'
  }
  if (/\b(rung|lam nghiep|tham thuc vat|bao ve rung)\b/.test(norm)) {
    return 'FOREST_MONITORING'
  }
  if (/\b(khao sat|do dac|ban do|dia hinh|tren cao|tu tren cao|o tren cao)\b/.test(norm)) {
    return 'SURVEY_MONITORING'
  }
  if (/\b(khu vuc|hien trang|quan sat tong the|toan khu)\b/.test(norm)) {
    return 'AREA_MONITORING'
  }
  if (/\b(muc dich khac|khac)\b/.test(norm)) {
    return 'OTHER'
  }
  return null
}

function extractDescriptionFromText(raw: string, norm: string, lastAskedFieldId: string | null): string | null {
  const explicitMatch = raw.match(/(?:mô tả(?:\s+yêu cầu)?|ghi chú|nội dung(?:\s+giám sát)?|cần drone|muốn drone|muốn quay)\s*(?:là|:)?\s*(.+)/i)
  if (explicitMatch && explicitMatch[1]) {
    const cleaned = explicitMatch[1]
      .replace(/,?\s*(?:không cần|bỏ qua|khỏi)\s*(?:tệp\s*)?đính kèm.*$/i, '')
      .trim()
    if (cleaned.length >= 6) return cleaned.slice(0, 2000)
  }
  const quayMatch = raw.match(/(quay toàn bộ.+)/i)
  if (quayMatch && quayMatch[1]) {
    const cleaned = quayMatch[1]
      .replace(/,?\s*(?:không cần|bỏ qua|khỏi)\s*(?:tệp\s*)?đính kèm.*$/i, '')
      .trim()
    if (cleaned.length >= 6) return cleaned.slice(0, 2000)
  }
  // If MiMi just asked specifically for `description` and user gave a substantive answer
  if (
    lastAskedFieldId === 'description' &&
    raw.trim().length >= 8 &&
    !/^(khong|bo qua|tiep tuc|quay lai|huy|dung|gia bao nhieu)/.test(norm)
  ) {
    return raw.trim().slice(0, 2000)
  }
  return null
}

function extractPhoneFromText(raw: string): string | null {
  const m = raw.match(/(?:\+?84|0)[\d\s.-]{8,14}/)
  if (!m) return null
  const compact = m[0].replace(/[^\d+]/g, '')
  return compact.length >= 9 && compact.length <= 15 ? compact : null
}

function extractContactName(raw: string, lastAskedFieldId: string | null): string | null {
  const m = raw.match(/(?:tên(?:\s+liên hệ)?|liên hệ(?:\s+anh|\s+chị)?|gọi cho)\s*(?:là|:)?\s*([A-ZÀ-Ỹa-zà-ỹ\s]{2,40})/i)
  if (m && m[1]) {
    const name = m[1].replace(/\s+(?:số điện thoại|sdt|sđt|\d+).*$/i, '').trim()
    if (name.length >= 2) return name
  }
  if (lastAskedFieldId === 'siteContactName' && raw.trim().length >= 2 && raw.trim().length <= 45 && !/\d{6,}/.test(raw)) {
    return raw.trim()
  }
  return null
}

function extractRelationship(norm: string): MonitoringRelationship | null {
  if (/\bchu dau tu\b/.test(norm)) return 'INVESTOR'
  if (/\b(chu so huu|chu nha|chu dat)\b/.test(norm)) return 'OWNER'
  if (/\b(uy quyen|duoc uy quyen|dai dien)\b/.test(norm)) return 'AUTHORIZED_PERSON'
  if (/\b(nha thau|thau thi cong)\b/.test(norm)) return 'CONTRACTOR'
  if (/\bdon vi thi cong\b/.test(norm)) return 'CONSTRUCTION_UNIT'
  if (/\b(tu van giam sat|giam sat vien)\b/.test(norm)) return 'SUPERVISION_CONSULTANT'
  if (/\b(don vi quan ly|ban quan ly)\b/.test(norm)) return 'MANAGEMENT_UNIT'
  return null
}

function pickNextQuestionSlot(slots: WorkflowSlot[], currentStep: Step): WorkflowSlot | null {
  // 1. First missing or invalid REQUIRED field on current step
  const reqMissing = slots.find(
    (s) => s.step === currentStep && s.visible && s.required && (s.completionStatus === 'missing' || s.completionStatus === 'invalid'),
  )
  if (reqMissing) return reqMissing

  // 2. On Step 1, proactively ask optional description & attachments once if not filled/skipped
  if (currentStep === 1) {
    const optStep1 = slots.find(
      (s) => s.step === 1 && s.visible && !s.required && s.completionStatus === 'missing',
    )
    if (optStep1) return optStep1
  }

  return null
}

function askQuestionText(slot: WorkflowSlot, memory: ProactiveSessionMemory): string {
  const count = memory.askedCountByField[slot.fieldId] ?? 0
  memory.lastAskedFieldId = slot.fieldId
  memory.askedCountByField[slot.fieldId] = count + 1
  return count % 2 === 0 ? slot.questionTemplate : slot.altQuestionTemplate
}

function computeProgress(slots: WorkflowSlot[]): { completed: number; total: number; percent: number } {
  const req = slots.filter((s) => s.required && s.visible)
  const completed = req.filter((s) => s.completionStatus === 'completed').length
  const total = Math.max(1, req.length)
  return { completed, total, percent: Math.round((completed / total) * 100) }
}

function isReadyForFinalReview(slots: WorkflowSlot[], step: Step): boolean {
  if (step < 6) return false
  return slots
    .filter((s) => s.visible && s.required)
    .every((s) => s.completionStatus === 'completed')
}

function buildStepReadyPrompt(
  slots: WorkflowSlot[],
  currentStep: Step,
  form: FormState,
  services: WorkflowRuntimeContext['services'],
): string {
  if (isReadyForFinalReview(slots, currentStep)) {
    return buildFinalSummary(form, services)
  }
  if (currentStep === 2 || currentStep === 3) {
    return 'Ở bước 2, vị trí và hạng mục giám sát đã đủ. Bạn muốn chỉnh hạng mục hoặc xem lại báo giá bên cạnh không, hay nói "tiếp tục" để sang bước 4 nhập thông tin liên hệ nha?'
  }
  if (currentStep < 6) {
    return `Phần bước ${currentStep} đã đủ thông tin rồi nè. Bạn nói "tiếp tục" để MiMi chuyển sang bước ${nextWizardStep(currentStep)} nha!`
  }
  const missingAny = slots.find(
    (s) => s.visible && s.required && (s.completionStatus === 'missing' || s.completionStatus === 'invalid'),
  )
  if (missingAny) {
    return `Yêu cầu vẫn còn thiếu ${missingAny.fieldName.toLowerCase()} ở bước ${missingAny.step} nên chưa chốt đơn được nha. Bạn quay lại bước ${missingAny.step} hoặc bổ sung giúp MiMi nhé!`
  }
  return buildFinalSummary(form, services)
}

function buildFinalSummary(form: FormState, services: WorkflowRuntimeContext['services']): string {
  const svc = services.find((s) => s.id === form.serviceId)
  const purposeLabel = form.flightPurpose
    ? form.flightPurpose === 'OTHER'
      ? form.otherFlightPurpose || 'Mục đích khác'
      : FLIGHT_PURPOSE_LABELS_VI[form.flightPurpose]
    : 'Chưa chọn'
  const descShort = form.description.trim() ? form.description.trim().slice(0, 80) : 'Không có ghi chú thêm'
  const attachText = form.areaFiles.length > 0 ? `${form.areaFiles.length} tệp` : 'Không đính kèm'
  return `MiMi tổng hợp lại yêu cầu của bạn nha: Dịch vụ ${svc?.name ?? 'chưa chọn'}, mục đích ${purposeLabel}, mô tả "${descShort}", tệp đính kèm: ${attachText}, ${(form.monitoringItems ?? []).length} hạng mục giám sát (chi phí dự kiến xem ở bảng báo giá, quản lý xác nhận báo giá cuối). Bạn muốn chỉnh sửa gì nữa hông, hay nói "xác nhận gửi đơn" để MiMi mở bảng chốt đơn nè?`
}

// ── Main 12-Step Proactive Conversation Engine ───────────────────────────────

export function processProactiveTurn(
  rawUtterance: string,
  ctx: WorkflowRuntimeContext,
): ProactiveTurnResult {
  const spoken = rawUtterance.trim()
  const norm = normalizeVi(spoken)
  const memory = ctx.memory
  // A recommendation can only be confirmed on the next turn.
  const pendingService = memory.recommendedServiceId
  memory.recommendedServiceId = null
  const nextForm: FormState = { ...ctx.form }
  let nextStep: Step = ctx.step
  const uiActions: ExecutedUiChange[] = []
  const extractedSlots: Record<string, unknown> = {}

  const slotsBefore = buildWorkflowSlots(ctx)
  const progressBefore = computeProgress(slotsBefore)

  // Clear stale lastAskedFieldId whenever user has moved to a different step (e.g. manual click to Step 2)
  if (memory.lastAskedFieldId) {
    const askedSlot = slotsBefore.find((s) => s.fieldId === memory.lastAskedFieldId)
    if (askedSlot && askedSlot.step !== nextStep) {
      memory.lastAskedFieldId = null
    }
  }

  // 0. Pause / Stop conversation
  if (/^(dung lai|tam dung|thoi dung|dung hoi thoai|im lang|nghi chut|thoi du roi)$/.test(norm)) {
    memory.conversationState = 'PAUSED'
    return {
      intent: 'PAUSE',
      conversationState: 'PAUSED',
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: 'Dạ, MiMi tạm dừng ở đây nha. Khi nào cần điền tiếp bạn cứ gọi MiMi nghen!',
      nextQuestionFieldId: null,
      highlightSelector: null,
      validationPassed: true,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  // 1. Greeting & Proactive Workflow Start (NEVER falls into "AI server busy"!)
  if (
    /^(xin chao|chao|chao mimi|chao ban|chao em|hello|hi|hey|alo|mimi oi|mi mi oi|oi mimi|bat dau|giup toi tao don|ho tro tao don)(?:\s+(?:mimi|ban|em|oi|nha|nhe|a|hello|hi)){0,3}$/.test(
      norm,
    )
  ) {
    memory.conversationState = 'GREETING'
    const nextSlot = pickNextQuestionSlot(slotsBefore, nextStep)
    const readyReview = !nextSlot && isReadyForFinalReview(slotsBefore, nextStep)
    const followUp = nextSlot
      ? askQuestionText(nextSlot, memory)
      : buildStepReadyPrompt(slotsBefore, nextStep, nextForm, ctx.services)
    memory.conversationState = nextSlot ? 'ASKING_FIELD' : readyReview ? 'REVIEWING_REQUEST' : 'ASKING_FIELD'
    return {
      intent: 'GREETING',
      conversationState: memory.conversationState,
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `Chào bạn nè! MiMi sẽ đồng hành điền từng bước giúp bạn nha. ${followUp}`,
      nextQuestionFieldId: nextSlot?.fieldId ?? null,
      highlightSelector: nextSlot?.targetSelector ?? null,
      validationPassed: true,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  // Changing an existing service requires an explicit selection, not a bare "OK".
  const confirmChange = memory.conversationState === 'ASKING_CLARIFICATION' &&
    /^(?:ok |u |dong y )?(?:chon luon|chon goi do|chon goi nay|lay goi do|lay goi nay)(?: di)?$/.test(norm)
  if (
    ((nextStep === 1 && !nextForm.serviceId) || confirmChange) &&
    pendingService &&
    /^(u|uh|uk|ok|duoc|dong y|chot|chon di|chon luon|chon goi do|chon goi nay|lay goi do|lay goi nay|chon giup minh|chon cai do|chon cai nay|toi chon goi do|toi chon goi nay|em chon goi do|minh chon goi do)\b/.test(
      norm,
    )
  ) {
    const recSvc = ctx.services.find((s) => s.id === pendingService)
    if (recSvc) {
      const previousService = nextForm.serviceId
      if (previousService && previousService !== recSvc.id) {
        memory.previousServiceId = previousService
        nextStep = 1
      }
      nextForm.serviceId = recSvc.id
      extractedSlots.serviceId = recSvc.id
      uiActions.push({
        fieldId: 'serviceId',
        actionType: previousService ? 'CHANGE_SERVICE' : 'SELECT_SERVICE',
        previousValue: previousService,
        newValue: recSvc.id,
        targetSelector: '.co-service-grid, .co-service-card',
        verified: true,
      })
      const slotsAfter = buildWorkflowSlots({ ...ctx, form: nextForm, step: nextStep })
      const progressAfter = computeProgress(slotsAfter)
      const nextSlotAfter = pickNextQuestionSlot(slotsAfter, nextStep)
      memory.lastAskedFieldId = nextSlotAfter?.fieldId ?? 'flightPurpose'
      memory.conversationState = 'ASKING_FIELD'
      const followUp = nextSlotAfter
        ? askQuestionText(nextSlotAfter, memory)
        : 'Tiếp theo mình chọn mục đích chuyến bay để ghi vào hồ sơ xin phép bay nha!'
      return {
        intent: 'SELECT_RECOMMENDED_SERVICE',
        conversationState: 'ASKING_FIELD',
        extractedSlots,
        uiActions,
        nextForm,
        nextStep,
        reply: `Dạ, MiMi đã chọn gói ${recSvc.name} rồi nè! ${followUp}`,
        nextQuestionFieldId: nextSlotAfter?.fieldId ?? 'flightPurpose',
        highlightSelector: nextSlotAfter?.targetSelector ?? '#co-flight-purpose',
        validationPassed: true,
        progressPercent: progressAfter.percent,
        completedRequiredCount: progressAfter.completed,
        totalRequiredCount: progressAfter.total,
      }
    }
  }

  // 2b. Undecided / Needs Consultation / Need-Based Recommendation (NEVER auto-ticks without confirmation!)
  const isConsultationCue =
    /(khong biet chon|chua biet chon|nen chon|tu van|goi y|goi nao|dich vu nao|phu hop|ban chon giup|de xuat dich vu|gioi thieu cac goi|co may goi|co nhung dich vu nao|re nhat|mac nhat|dat nhat|so sanh|khac nhau)/.test(
      norm,
    ) ||
    (nextStep === 1 &&
      !nextForm.serviceId &&
      /\?/.test(spoken) &&
      !/(gia bao nhieu|chi phi)/.test(norm))

  if (isConsultationCue) {
    const nextSlot = pickNextQuestionSlot(slotsBefore, nextStep)
    memory.conversationState = 'ASKING_CLARIFICATION'

    // Cheapest / most expensive inquiry
    if (/(re nhat|thap nhat|tiet kiem)/.test(norm) && ctx.services.length > 0) {
      const sorted = [...ctx.services]
        .filter((s) => typeof s.defaultPrice === 'number' && s.defaultPrice > 0)
        .sort((a, b) => (a.defaultPrice ?? 0) - (b.defaultPrice ?? 0))
      const cheapest = sorted[0]
      memory.recommendedServiceId = cheapest?.id ?? null
      return {
        intent: 'CONSULTATION',
        conversationState: 'ASKING_CLARIFICATION',
        extractedSlots,
        uiActions,
        nextForm,
        nextStep,
        reply: !cheapest
          ? 'MiMi chưa có giá tham khảo để so sánh các gói. Bạn muốn xem danh sách dịch vụ không?'
          : `Gói có giá tham khảo tốt nhất hiện tại là ${cheapest.name} (${formatVnd(cheapest.defaultPrice)})${cheapest.description ? ` — ${cheapest.description}` : ''}. Bạn muốn MiMi chọn gói ${cheapest.name} này cho bạn luôn không?`,
        nextQuestionFieldId: 'serviceId',
        highlightSelector: '.co-service-grid',
        validationPassed: true,
        progressPercent: progressBefore.percent,
        completedRequiredCount: progressBefore.completed,
        totalRequiredCount: progressBefore.total,
      }
    }

    // Need-based recommendation: infer best-fit service from user's described need WITHOUT auto-selecting
    const suggested = inferServiceFromText(norm, ctx.services, memory.previousServiceId, nextForm.serviceId).service
    if (suggested && !/(so sanh|khac nhau|co may goi|co nhung dich vu nao|gioi thieu cac goi)/.test(norm)) {
      memory.recommendedServiceId = suggested.id
      const priceStr = typeof suggested.defaultPrice === 'number' && suggested.defaultPrice > 0
        ? ` (giá tham khảo ${formatVnd(suggested.defaultPrice)})`
        : ''
      const descStr = suggested.description ? ` — ${suggested.description}` : ''
      return {
        intent: 'CONSULTATION',
        conversationState: 'ASKING_CLARIFICATION',
        extractedSlots,
        uiActions,
        nextForm,
        nextStep,
        reply: `Với nhu cầu của bạn, MiMi gợi ý gói ${suggested.name}${priceStr}${descStr}. Bạn muốn MiMi chọn gói ${suggested.name} này cho bạn luôn không?`,
        nextQuestionFieldId: 'serviceId',
        highlightSelector: '.co-service-grid',
        validationPassed: true,
        progressPercent: progressBefore.percent,
        completedRequiredCount: progressBefore.completed,
        totalRequiredCount: progressBefore.total,
      }
    }

    const catalogSummary = ctx.services.length > 0
      ? ctx.services
          .map((s) => `${s.name}${typeof s.defaultPrice === 'number' && s.defaultPrice > 0 ? ` (${formatVnd(s.defaultPrice)})` : ''}`)
          .join('; ')
      : 'Kiểm tra nhà xưởng, Giám sát khu vực, Giám sát rừng, Giám sát công trình'

    return {
      intent: 'CONSULTATION',
      conversationState: 'ASKING_CLARIFICATION',
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `Hiện hệ thống có ${ctx.services.length || 4} gói: ${catalogSummary}. MiMi gợi ý nhanh nha: kiểm tra mái/kết cấu thì chọn Kiểm tra nhà xưởng; theo dõi tiến độ xây dựng thì chọn Giám sát công trình; quan sát tổng thể mặt bằng thì chọn Giám sát khu vực; theo dõi cây xanh/lâm nghiệp thì chọn Giám sát rừng. Bạn đang muốn bay để làm gì để MiMi tư vấn sát hơn nha?`,
      nextQuestionFieldId: nextSlot?.fieldId ?? 'serviceId',
      highlightSelector: '.co-service-grid',
      validationPassed: true,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  // 3. Off-topic / FAQ / Price / Comparison questions (answers from REAL data + resumes pending field!)
  const v10 = analyzeUtteranceV10(spoken, {
    workflow: 'create_order',
    currentStep: nextStep,
    availableServices: ctx.services.map((s) => ({ id: s.id, name: s.name })),
    selectedServiceId: nextForm.serviceId,
    selectedServiceName: ctx.services.find((s) => s.id === nextForm.serviceId)?.name,
    previousServiceId: memory.previousServiceId ?? undefined,
  })

  if (
    v10.intent === 'ASK_PRICE' ||
    /(gia bao nhieu|chi phi|khac nhau cho nao|so sanh|co.*quay video|quay video khong|co the sua yeu cau|drone hoat dong nhu the nao|gom nhung gi)/.test(
      norm,
    )
  ) {
    let answer: string
    if (/(gia bao nhieu|chi phi)/.test(norm) || v10.intent === 'ASK_PRICE') {
      const mentioned = inferServiceFromText(norm, ctx.services, memory.previousServiceId, nextForm.serviceId).service
      const target = mentioned ?? ctx.services.find((s) => s.id === nextForm.serviceId)
      answer = `${target ? `Dịch vụ ${target.name} không có giá cố định. ` : ''}Chi phí được tính theo từng hạng mục bạn thêm ở bước 2 (phí triển khai, diện tích, loại quan sát, chiều cao, ảnh, clip) và hiện ngay ở bảng báo giá; quản lý xác nhận báo giá cuối trước khi thanh toán.`
    } else if (/(khac nhau cho nao|so sanh)/.test(norm)) {
      answer =
        'Kiểm tra nhà xưởng tập trung vào mái và kết cấu công nghiệp, Giám sát công trình theo dõi tiến độ thi công, Giám sát khu vực quan sát tổng thể mặt bằng, còn Giám sát rừng theo dõi thảm thực vật và điểm bất thường.'
    } else if (/quay video/.test(norm)) {
      answer = 'Có nha bạn, ở bước 2 bạn đặt số ảnh và clip video cho từng hạng mục, còn ở bước 6 bạn chọn sản phẩm bàn giao.'
    } else if (/sua yeu cau/.test(norm)) {
      answer = 'Được chứ bạn! Bất cứ lúc nào bạn muốn đổi dịch vụ, sửa mô tả hoặc quay lại bước trước cứ nói với MiMi nha.'
    } else if (/drone hoat dong/.test(norm)) {
      answer = 'Đội bay sẽ khảo sát đúng phạm vi bạn khoanh trên bản đồ, xin phép bay theo quy định rồi bàn giao ảnh/video trực tiếp trên hệ thống.'
    } else {
      answer = 'Mỗi dịch vụ gồm bay drone theo các hạng mục bạn thêm ở bước 2 và bàn giao dữ liệu trực tiếp trên cổng khách hàng.'
    }

    const pendingSlot = pickNextQuestionSlot(slotsBefore, nextStep)
    const resumeText = pendingSlot ? ` Quay lại bước hiện tại nhé: ${askQuestionText(pendingSlot, memory)}` : ''
    memory.conversationState = pendingSlot ? 'ASKING_FIELD' : 'REVIEWING_REQUEST'
    return {
      intent: 'OFF_TOPIC_QA',
      conversationState: memory.conversationState,
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `${answer}${resumeText}`,
      nextQuestionFieldId: pendingSlot?.fieldId ?? null,
      highlightSelector: pendingSlot?.targetSelector ?? null,
      validationPassed: true,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  // 4. Explicit Navigation Back / Step Control
  if (v10.intent === 'PREVIOUS_STEP' || /^(quay lai|lui lai|ve buoc truoc)/.test(norm)) {
    const prevStep = Math.max(1, nextStep - 1) as Step
    nextStep = prevStep
    uiActions.push({
      fieldId: 'step',
      actionType: 'PREVIOUS_STEP',
      previousValue: ctx.step,
      newValue: prevStep,
      targetSelector: `[data-step="${prevStep}"]`,
      verified: true,
    })
    const slotsAfter = buildWorkflowSlots({ ...ctx, form: nextForm, step: nextStep })
    const prog = computeProgress(slotsAfter)
    memory.conversationState = 'CORRECTING_FIELD'
    return {
      intent: 'PREVIOUS_STEP',
      conversationState: 'CORRECTING_FIELD',
      extractedSlots: { step: prevStep },
      uiActions,
      nextForm,
      nextStep,
      reply: `MiMi quay lại bước ${prevStep} cho bạn rồi nè, dữ liệu đã nhập vẫn giữ nguyên. Bạn muốn chỉnh mục nào ở bước này?`,
      nextQuestionFieldId: pickNextQuestionSlot(slotsAfter, nextStep)?.fieldId ?? null,
      highlightSelector: `[data-step="${prevStep}"]`,
      validationPassed: true,
      progressPercent: prog.percent,
      completedRequiredCount: prog.completed,
      totalRequiredCount: prog.total,
    }
  }

  // 5. Explicit Final Confirmation (NEVER auto-submits without explicit user confirmation!)
  if (
    /(xac nhan gui don|gui yeu cau ngay|chot don|dat don ngay|dong y gui don)/.test(norm) ||
    (v10.intent === 'CONFIRM' && /(dat don|gui don|chot don|gui yeu cau)/.test(norm))
  ) {
    const missingSteps = ([1, 2, 3, 4, 5, 6] as Step[]).filter((s) => !ctx.stepValidity[s])
    if (missingSteps.length > 0 && !(missingSteps.length === 1 && missingSteps[0] === 6 && nextForm.termsAccepted)) {
      const targetStep = missingSteps[0]
      nextStep = targetStep
      const slotsMissing = buildWorkflowSlots({ ...ctx, form: nextForm, step: targetStep })
      const firstSlot = pickNextQuestionSlot(slotsMissing, targetStep)
      const q = firstSlot ? askQuestionText(firstSlot, memory) : `Bạn hoàn thiện thêm bước ${targetStep} giúp MiMi nha.`
      memory.conversationState = 'ASKING_FIELD'
      return {
        intent: 'CONFIRM_BLOCKED_INCOMPLETE',
        conversationState: 'ASKING_FIELD',
        extractedSlots,
        uiActions,
        nextForm,
        nextStep,
        reply: `Khoan gửi nha bạn, đơn hàng còn thiếu thông tin ở bước ${missingSteps.join(', ')}. MiMi chuyển tới bước ${targetStep} trước nè. ${q}`,
        nextQuestionFieldId: firstSlot?.fieldId ?? null,
        highlightSelector: firstSlot?.targetSelector ?? null,
        validationPassed: false,
        progressPercent: progressBefore.percent,
        completedRequiredCount: progressBefore.completed,
        totalRequiredCount: progressBefore.total,
      }
    }
    memory.conversationState = 'WAITING_FINAL_CONFIRMATION'
    return {
      intent: 'FINAL_CONFIRM',
      conversationState: 'WAITING_FINAL_CONFIRMATION',
      extractedSlots,
      uiActions: [
        {
          fieldId: 'submitModal',
          actionType: 'OPEN_FINAL_CONFIRM',
          previousValue: false,
          newValue: true,
          targetSelector: '.co-submit-btn',
          verified: true,
        },
      ],
      nextForm,
      nextStep: 6,
      reply: 'MiMi đã mở bảng xác nhận gửi yêu cầu rồi nè! Bạn kiểm tra lại lần cuối rồi bấm xác nhận để gửi đơn nha.',
      nextQuestionFieldId: null,
      highlightSelector: '.co-submit-btn',
      validationPassed: true,
      openFinalConfirmModal: true,
      progressPercent: 100,
      completedRequiredCount: progressBefore.total,
      totalRequiredCount: progressBefore.total,
    }
  }

  // 6. Optional Attachment Handling (Upload prompt vs Skip)
  if (/(tai tep|upload|dinh kem file|gui kem anh|gui ban ve|chon tep)/.test(norm) && !/(khong can|bo qua|khoi)/.test(norm)) {
    memory.lastConfirmedUploadPrompted = true
    memory.conversationState = 'WAITING_FOR_ANSWER'
    return {
      intent: 'OPEN_UPLOAD',
      conversationState: 'WAITING_FOR_ANSWER',
      extractedSlots: { openUpload: true },
      uiActions: [
        {
          fieldId: 'areaFiles',
          actionType: 'OPEN_UPLOAD_PICKER',
          previousValue: nextForm.areaFiles.length,
          newValue: 'prompted',
          targetSelector: '.co-upload-dropzone, input[type="file"]',
          verified: true,
        },
      ],
      nextForm,
      nextStep,
      reply: 'MiMi mở phần chọn tệp đính kèm cho bạn rồi nè, bạn chọn ảnh hoặc bản vẽ trên máy nhé! Xong rồi nói "tiếp tục" để mình sang bước kế tiếp nha.',
      nextQuestionFieldId: 'areaFiles',
      highlightSelector: '.co-upload-dropzone, input[type="file"]',
      validationPassed: true,
      openUploadDialog: true,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  // 7. Multi-Field Extraction & Direct Form Mutation
  const confirmations: string[] = []
  const isCorrection = /(thoi|doi sang|doi lai|doi dich vu|chuyen sang|chon lai|sua|khong muon|khong chon|khong lay|bo )/.test(norm)

  // 7a. Skip optional fields (attachments or description)
  if (/(khong can dinh kem|bo qua tep|khong co tep|khong gui kem|khong can gui kem|khoi dinh kem|khong can gi het)/.test(norm)) {
    memory.skippedFields.add('areaFiles')
    extractedSlots.areaFiles = 'SKIPPED'
    confirmations.push('bỏ qua tệp đính kèm')
  } else if (
    memory.lastAskedFieldId === 'areaFiles' &&
    /^(khong|khong co|khong can|bo qua|khoi|thoi|tiep tuc)/.test(norm)
  ) {
    memory.skippedFields.add('areaFiles')
    extractedSlots.areaFiles = 'SKIPPED'
    confirmations.push('bỏ qua tệp đính kèm')
  } else if (
    memory.lastAskedFieldId === 'description' &&
    /^(khong|khong co|khong can|bo qua|khoi)/.test(norm)
  ) {
    memory.skippedFields.add('description')
    extractedSlots.description = 'SKIPPED'
    confirmations.push('bỏ qua mô tả thêm')
  }

  // 7b. Service inference & selection
  const inferredSvc = inferServiceFromText(norm, ctx.services, memory.previousServiceId, nextForm.serviceId)
  if (inferredSvc.ambiguous) {
    memory.conversationState = 'ASKING_CLARIFICATION'
    return {
      intent: 'ASK_CLARIFICATION',
      conversationState: 'ASKING_CLARIFICATION',
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `Bạn muốn đổi sang dịch vụ nào trong các gói: ${ctx.services.map((s) => s.name).join(', ')} nè?`,
      nextQuestionFieldId: 'serviceId',
      highlightSelector: '.co-service-grid',
      validationPassed: true,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  if (inferredSvc.service && inferredSvc.service.id !== nextForm.serviceId) {
    const prevId = nextForm.serviceId
    if (prevId) memory.previousServiceId = prevId
    nextForm.serviceId = inferredSvc.service.id
    extractedSlots.serviceId = inferredSvc.service.id
    uiActions.push({
      fieldId: 'serviceId',
      actionType: prevId ? 'CHANGE_SERVICE' : 'SELECT_SERVICE',
      previousValue: prevId,
      newValue: inferredSvc.service.id,
      targetSelector: '.co-service-grid, .co-service-card',
      verified: nextForm.serviceId === inferredSvc.service.id,
    })
    confirmations.push(`${prevId ? 'đổi sang' : 'chọn'} gói ${inferredSvc.service.name}`)
    if (nextStep > 1 && isCorrection) {
      nextStep = 1
    }
  }

  // 7c. Flight purpose extraction (explicit OR contextual when asking flightPurpose on Step 1)
  const inferredPurpose = inferFlightPurposeFromText(norm)
  const mentionsPurpose = /(muc dich|phuc vu|de theo doi|de kiem tra|de khao sat|de giam sat|thi cong|nha xuong|khao sat|nong nghiep|rung|khu vuc|tren cao)/.test(norm)
  if (
    inferredPurpose &&
    (mentionsPurpose || (nextStep === 1 && memory.lastAskedFieldId === 'flightPurpose') || !nextForm.flightPurpose)
  ) {
    // Only auto-set flightPurpose when user explicitly spoke about purpose OR answered flightPurpose question on Step 1
    const explicitPurposeCue =
      (nextStep === 1 && memory.lastAskedFieldId === 'flightPurpose') ||
      /(muc dich|phuc vu|de theo doi|de kiem tra|de khao sat|de giam sat|khao sat|do dac|nong nghiep|tren cao)/.test(norm)
    if (explicitPurposeCue && inferredPurpose !== nextForm.flightPurpose) {
      const prevPurpose = nextForm.flightPurpose
      nextForm.flightPurpose = inferredPurpose
      if (inferredPurpose !== 'OTHER') nextForm.otherFlightPurpose = ''
      extractedSlots.flightPurpose = inferredPurpose
      uiActions.push({
        fieldId: 'flightPurpose',
        actionType: 'SELECT_FLIGHT_PURPOSE',
        previousValue: prevPurpose,
        newValue: inferredPurpose,
        targetSelector: '#co-flight-purpose, select[aria-label*="Mục đích"]',
        verified: nextForm.flightPurpose === inferredPurpose,
      })
      confirmations.push(`chọn mục đích ${FLIGHT_PURPOSE_LABELS_VI[inferredPurpose]}`)
    }
  } else if (
    nextStep === 1 &&
    memory.lastAskedFieldId === 'flightPurpose' &&
    !inferredPurpose &&
    confirmations.length === 0 &&
    !/^(tiep tuc|qua buoc|chon roi|xong roi)/.test(norm)
  ) {
    // User answered flightPurpose with something not in the 7 valid options — never invent fake option!
    memory.conversationState = 'ASKING_CLARIFICATION'
    return {
      intent: 'INVALID_FLIGHT_PURPOSE',
      conversationState: 'ASKING_CLARIFICATION',
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `Hiện hệ thống hỗ trợ các mục đích: ${FLIGHT_PURPOSES.map((p) => FLIGHT_PURPOSE_LABELS_VI[p]).join(', ')}. Bạn muốn chọn mục đích nào gần nhất nè?`,
      nextQuestionFieldId: 'flightPurpose',
      highlightSelector: '#co-flight-purpose, select[aria-label*="Mục đích"]',
      validationPassed: false,
      progressPercent: progressBefore.percent,
      completedRequiredCount: progressBefore.completed,
      totalRequiredCount: progressBefore.total,
    }
  }

  // 7d. Description extraction (add / replace)
  const extractedDesc = extractDescriptionFromText(spoken, norm, memory.lastAskedFieldId)
  if (extractedDesc) {
    const prevDesc = nextForm.description
    const isAppend = /^(them |bo sung )/.test(norm) && Boolean(prevDesc.trim())
    nextForm.description = isAppend ? `${prevDesc.trim()}. ${extractedDesc}`.slice(0, 2000) : extractedDesc
    extractedSlots.description = nextForm.description
    uiActions.push({
      fieldId: 'description',
      actionType: isAppend ? 'APPEND_DESCRIPTION' : 'FILL_DESCRIPTION',
      previousValue: prevDesc,
      newValue: nextForm.description,
      targetSelector: 'textarea',
      verified: nextForm.description.length > 0,
    })
    confirmations.push(isAppend ? 'bổ sung mô tả yêu cầu' : 'điền mô tả yêu cầu')
  }

  // 7e. Step 4 fields (contact name, phone, relationship, authorization, access notes)
  const contactName = extractContactName(spoken, memory.lastAskedFieldId)
  if (contactName) {
    const prev = nextForm.siteContactName
    nextForm.siteContactName = contactName
    extractedSlots.siteContactName = contactName
    uiActions.push({
      fieldId: 'siteContactName',
      actionType: 'FILL_CONTACT_NAME',
      previousValue: prev,
      newValue: contactName,
      targetSelector: 'input[name="siteContactName"], #co-site-contact-name',
      verified: true,
    })
    confirmations.push(`điền người liên hệ ${contactName}`)
  }

  const contactPhone = extractPhoneFromText(spoken)
  if (contactPhone) {
    const prev = nextForm.siteContactPhone
    nextForm.siteContactPhone = contactPhone
    extractedSlots.siteContactPhone = contactPhone
    uiActions.push({
      fieldId: 'siteContactPhone',
      actionType: 'FILL_CONTACT_PHONE',
      previousValue: prev,
      newValue: contactPhone,
      targetSelector: 'input[name="siteContactPhone"], #co-site-contact-phone',
      verified: PHONE_RE.test(contactPhone),
    })
    confirmations.push(`điền số điện thoại ${contactPhone}`)
  }

  const rel = extractRelationship(norm)
  if (rel) {
    const prev = nextForm.monitoringRelationship
    nextForm.monitoringRelationship = rel
    extractedSlots.monitoringRelationship = rel
    uiActions.push({
      fieldId: 'monitoringRelationship',
      actionType: 'SELECT_RELATIONSHIP',
      previousValue: prev,
      newValue: rel,
      targetSelector: 'select[name="monitoringRelationship"]',
      verified: true,
    })
    confirmations.push(`chọn vai trò ${MONITORING_RELATIONSHIP_LABELS_VI[rel]}`)
  }

  if (memory.lastAskedFieldId === 'monitoringAuthorizationConfirmed' && /^(co|dong y|xac nhan|ok|duoc|tick)/.test(norm)) {
    nextForm.monitoringAuthorizationConfirmed = true
    extractedSlots.monitoringAuthorizationConfirmed = true
    uiActions.push({
      fieldId: 'monitoringAuthorizationConfirmed',
      actionType: 'CONFIRM_AUTHORIZATION',
      previousValue: false,
      newValue: true,
      targetSelector: 'input[name="monitoringAuthorizationConfirmed"]',
      verified: true,
    })
    confirmations.push('xác nhận quyền giám sát')
  }

  if (memory.lastAskedFieldId === 'termsAccepted' && /^(co|dong y|xac nhan|ok|duoc|tick)/.test(norm)) {
    nextForm.termsAccepted = true
    extractedSlots.termsAccepted = true
    uiActions.push({
      fieldId: 'termsAccepted',
      actionType: 'ACCEPT_TERMS',
      previousValue: false,
      newValue: true,
      targetSelector: 'input[name="termsAccepted"]',
      verified: true,
    })
    confirmations.push('đồng ý điều khoản dịch vụ')
  }

  // 7f. Preferred Time (Step 5)
  const matchedTime = ctx.preferredTimes.find((t) => {
    const label = normalizeVi(preferredTimeLabel(t))
    return label.length > 0 && norm.includes(label)
  })
  if (matchedTime) {
    const prev = nextForm.preferredTimeId
    nextForm.preferredTimeId = matchedTime.id
    extractedSlots.preferredTimeId = matchedTime.id
    uiActions.push({
      fieldId: 'preferredTimeId',
      actionType: 'SELECT_PREFERRED_TIME',
      previousValue: prev,
      newValue: matchedTime.id,
      targetSelector: '.co-time-slot, #co-preferred-time',
      verified: true,
    })
    confirmations.push(`chọn khung giờ ${matchedTime.name}`)
  }

  // 8. Re-read Form State & Evaluate Step Completion / Automatic Step Progression
  const slotsAfter = buildWorkflowSlots({ ...ctx, form: nextForm, step: nextStep })
  const progressAfter = computeProgress(slotsAfter)

  const wantsAdvance =
    /^(tiep tuc|qua buoc|buoc tiep theo|sang buoc|next|di tiep|xong|xong roi|da xong|xong nha|xong nhe|xong ne|xong buoc nay|chon roi|da chon|ve roi|khoanh roi|dien roi|duoc roi|ok|oke|okie|chot buoc nay|hoan thanh buoc nay|sang buoc sau|qua buoc sau)\b/.test(
      norm,
    )
  const step1RequiredOk = Boolean(nextForm.serviceId) && Boolean(nextForm.flightPurpose) && (nextForm.flightPurpose !== 'OTHER' || Boolean(nextForm.otherFlightPurpose.trim()))
  const currentStepRequiredOk =
    nextStep === 1
      ? step1RequiredOk
      : slotsAfter
          .filter((s) => s.step === nextStep && s.visible && s.required)
          .every((s) => s.completionStatus === 'completed')

  // Check if user wants to advance OR current step is completely done (including Step 1 optional slots handled)
  const nextSlotCurrentStep = pickNextQuestionSlot(slotsAfter, nextStep)

  if ((wantsAdvance || (memory.autoAdvance && !nextSlotCurrentStep && confirmations.length > 0)) && currentStepRequiredOk && nextStep < 6) {
    const prevStep = nextStep
    nextStep = nextWizardStep(nextStep)
    uiActions.push({
      fieldId: 'step',
      actionType: 'ADVANCE_STEP',
      previousValue: prevStep,
      newValue: nextStep,
      targetSelector: `[data-step="${nextStep}"]`,
      verified: true,
    })
    const slotsNextStep = buildWorkflowSlots({ ...ctx, form: nextForm, step: nextStep })
    const firstNextSlot = pickNextQuestionSlot(slotsNextStep, nextStep)
    const nextQ = firstNextSlot
      ? askQuestionText(firstNextSlot, memory)
      : buildStepReadyPrompt(slotsNextStep, nextStep, nextForm, ctx.services)
    memory.conversationState = 'ADVANCING_STEP'
    const prefix = confirmations.length > 0 ? `MiMi đã ${confirmations.join(', ')} rồi nè. ` : ''
    return {
      intent: wantsAdvance ? 'NEXT_STEP' : 'MULTI_FIELD_AND_ADVANCE',
      conversationState: 'ADVANCING_STEP',
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `${prefix}Phần bước ${prevStep} đủ thông tin rồi, mình qua bước ${nextStep} nghen! ${nextQ}`,
      nextQuestionFieldId: firstNextSlot?.fieldId ?? null,
      highlightSelector: firstNextSlot?.targetSelector ?? null,
      validationPassed: true,
      progressPercent: progressAfter.percent,
      completedRequiredCount: progressAfter.completed,
      totalRequiredCount: progressAfter.total,
    }
  }

  // Blocked advance when required fields are still missing
  if (wantsAdvance && !currentStepRequiredOk) {
    const missingReq = pickNextQuestionSlot(slotsAfter, nextStep)
    const q = missingReq ? askQuestionText(missingReq, memory) : ''
    memory.conversationState = 'ASKING_FIELD'
    return {
      intent: 'ADVANCE_BLOCKED',
      conversationState: 'ASKING_FIELD',
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `Bước ${nextStep} còn thiếu ${missingReq?.fieldName ?? 'thông tin bắt buộc'} nên chưa qua bước sau được nha. ${q}`,
      nextQuestionFieldId: missingReq?.fieldId ?? null,
      highlightSelector: missingReq?.targetSelector ?? null,
      validationPassed: false,
      progressPercent: progressAfter.percent,
      completedRequiredCount: progressAfter.completed,
      totalRequiredCount: progressAfter.total,
    }
  }

  // 9. Actions executed -> Confirm briefly & immediately ask next missing field!
  if (confirmations.length > 0) {
    if (nextSlotCurrentStep) {
      const nextQ = askQuestionText(nextSlotCurrentStep, memory)
      memory.conversationState = isCorrection ? 'CORRECTING_FIELD' : 'ASKING_FIELD'
      return {
        intent: Object.keys(extractedSlots).length > 1 ? 'MULTI_FIELD_FILL' : isCorrection ? 'CORRECT_FIELD' : 'FILL_FIELD',
        conversationState: memory.conversationState,
        extractedSlots,
        uiActions,
        nextForm,
        nextStep,
        reply: `MiMi đã ${confirmations.join(', ')} rồi nè. ${nextQ}`,
        nextQuestionFieldId: nextSlotCurrentStep.fieldId,
        highlightSelector: nextSlotCurrentStep.targetSelector,
        validationPassed: true,
        progressPercent: progressAfter.percent,
        completedRequiredCount: progressAfter.completed,
        totalRequiredCount: progressAfter.total,
      }
    }

    // Only announce final review when on step 6 AND all required fields across steps 1..6 are complete
    const readyReview = isReadyForFinalReview(slotsAfter, nextStep)
    memory.conversationState = readyReview ? 'REVIEWING_REQUEST' : 'ASKING_FIELD'
    return {
      intent: readyReview ? 'REVIEW_READY' : 'FILL_FIELD',
      conversationState: memory.conversationState,
      extractedSlots,
      uiActions,
      nextForm,
      nextStep,
      reply: `MiMi đã ${confirmations.join(', ')} rồi nè. ${buildStepReadyPrompt(slotsAfter, nextStep, nextForm, ctx.services)}`,
      nextQuestionFieldId: null,
      highlightSelector: readyReview ? '.co-submit-btn' : `[data-step="${nextWizardStep(nextStep)}"]`,
      validationPassed: true,
      progressPercent: progressAfter.percent,
      completedRequiredCount: progressAfter.completed,
      totalRequiredCount: progressAfter.total,
    }
  }

  // 10. Ambiguous / Unmatched utterance -> Clarify gently OR delegate complex consultation to LLM
  const pendingSlot = pickNextQuestionSlot(slotsAfter, nextStep)
  const isComplexQuestion = /\?|nhu the nao|tai sao|bao lau|chinh sach|quy dinh|phap ly|nghi dinh/.test(norm) || spoken.length > 45
  memory.conversationState = 'ASKING_CLARIFICATION'
  const fallbackPrompt = pendingSlot
    ? `MiMi chưa nhận ra thông tin cần điền cho mục này. ${askQuestionText(pendingSlot, memory)}`
    : buildStepReadyPrompt(slotsAfter, nextStep, nextForm, ctx.services)

  return {
    intent: isComplexQuestion ? 'COMPLEX_CONSULTATION' : 'AMBIGUOUS',
    conversationState: 'ASKING_CLARIFICATION',
    extractedSlots,
    uiActions,
    nextForm,
    nextStep,
    reply: fallbackPrompt,
    nextQuestionFieldId: pendingSlot?.fieldId ?? null,
    highlightSelector: pendingSlot?.targetSelector ?? null,
    validationPassed: true,
    needsLlmFallback: isComplexQuestion,
    progressPercent: progressAfter.percent,
    completedRequiredCount: progressAfter.completed,
    totalRequiredCount: progressAfter.total,
  }
}

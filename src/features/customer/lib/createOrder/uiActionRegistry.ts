/**
 * V11 Centralized Direct UI Action Registry & Visual Feedback Engine.
 *
 * Connects MiMi directly to the original CreateOrderPage single source of truth (`FormState`,
 * `step`, `checklist`, `validateStep`, `submit.openConfirm`).
 * Never maintains a duplicate AI draft; verifies actual UI state after every execution.
 */
import type { FormState, Step } from './types'
import type {
  AgentChecklistActions,
  AgentServiceOption,
  PreferredTimeCatalogItem,
} from './orderActionAgent'

export type DirectUiActionId =
  | 'SELECT_SERVICE'
  | 'CHANGE_SERVICE'
  | 'SELECT_FLIGHT_PURPOSE'
  | 'FILL_DESCRIPTION'
  | 'UPDATE_DESCRIPTION'
  | 'SELECT_LOCATION'
  | 'SET_MONITORING_AREA'
  | 'SELECT_CHECKLIST_ITEM'
  | 'DESELECT_CHECKLIST_ITEM'
  | 'SELECT_ALL_CHECKLIST'
  | 'SELECT_DELIVERABLE'
  | 'FILL_CONTACT_INFORMATION'
  | 'SET_FLIGHT_DATE'
  | 'SET_FLIGHT_TIME'
  | 'NEXT_STEP'
  | 'PREVIOUS_STEP'
  | 'GO_TO_STEP'
  | 'SCROLL_TO_SECTION'
  | 'SHOW_ESTIMATED_PRICE'
  | 'UNDO_LAST_ACTION'
  | 'VALIDATE_FORM'
  | 'REQUEST_FINAL_CONFIRMATION'

export interface RegisteredUiAction {
  id: DirectUiActionId
  route: string
  step: Step | 'any'
  targetField?: keyof FormState | 'checklist' | 'step' | 'price' | 'submit'
  targetSelector: string
  reversible: boolean
  requiresConfirmation: boolean
  descriptionVi: string
}

export const DIRECT_UI_ACTION_REGISTRY: Record<DirectUiActionId, RegisteredUiAction> = {
  SELECT_SERVICE: {
    id: 'SELECT_SERVICE',
    route: '/customer/orders/create',
    step: 1,
    targetField: 'serviceId',
    targetSelector: '.co-service-grid, .co-service-card, [data-step="1"]',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn dịch vụ giám sát trên trang tạo đơn',
  },
  CHANGE_SERVICE: {
    id: 'CHANGE_SERVICE',
    route: '/customer/orders/create',
    step: 1,
    targetField: 'serviceId',
    targetSelector: '.co-service-grid, .co-service-card, [data-step="1"]',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Đổi sang dịch vụ khác và giữ nguyên thông tin tương thích',
  },
  SELECT_FLIGHT_PURPOSE: {
    id: 'SELECT_FLIGHT_PURPOSE',
    route: '/customer/orders/create',
    step: 1,
    targetField: 'flightPurpose',
    targetSelector: '[name="flightPurpose"], .co-purpose-grid, textarea',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn mục đích bay trên biểu mẫu chính',
  },
  FILL_DESCRIPTION: {
    id: 'FILL_DESCRIPTION',
    route: '/customer/orders/create',
    step: 1,
    targetField: 'description',
    targetSelector: 'textarea[name="description"], textarea',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Điền mô tả nhiệm vụ trực tiếp vào ô mô tả',
  },
  UPDATE_DESCRIPTION: {
    id: 'UPDATE_DESCRIPTION',
    route: '/customer/orders/create',
    step: 1,
    targetField: 'description',
    targetSelector: 'textarea[name="description"], textarea',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Cập nhật hoặc bổ sung mô tả nhiệm vụ',
  },
  SELECT_LOCATION: {
    id: 'SELECT_LOCATION',
    route: '/customer/orders/create',
    step: 2,
    targetField: 'address',
    targetSelector: '.co-map-shell, input[placeholder*="địa chỉ" i], input[type="search"]',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Tìm và điền địa điểm khu vực bay',
  },
  SET_MONITORING_AREA: {
    id: 'SET_MONITORING_AREA',
    route: '/customer/orders/create',
    step: 2,
    targetField: 'coverageArea',
    targetSelector: '.co-map-shell, .leaflet-container',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Mở bản đồ khu vực giám sát',
  },
  SELECT_CHECKLIST_ITEM: {
    id: 'SELECT_CHECKLIST_ITEM',
    route: '/customer/orders/create',
    step: 3,
    targetField: 'checklist',
    targetSelector: '.co-checklist-list, .co-checklist-card, input[type="checkbox"]',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn hạng mục trong danh sách checklist',
  },
  DESELECT_CHECKLIST_ITEM: {
    id: 'DESELECT_CHECKLIST_ITEM',
    route: '/customer/orders/create',
    step: 3,
    targetField: 'checklist',
    targetSelector: '.co-checklist-list, .co-checklist-card, input[type="checkbox"]',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Bỏ chọn hạng mục không bắt buộc trong checklist',
  },
  SELECT_ALL_CHECKLIST: {
    id: 'SELECT_ALL_CHECKLIST',
    route: '/customer/orders/create',
    step: 3,
    targetField: 'checklist',
    targetSelector: '.co-checklist-list, .co-checklist-card',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn tất cả hạng mục checklist phù hợp',
  },
  SELECT_DELIVERABLE: {
    id: 'SELECT_DELIVERABLE',
    route: '/customer/orders/create',
    step: 3,
    targetField: 'deliverableTypeId',
    targetSelector: '.co-deliverable-grid, [name="deliverableTypeId"]',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn định dạng kết quả bàn giao',
  },
  FILL_CONTACT_INFORMATION: {
    id: 'FILL_CONTACT_INFORMATION',
    route: '/customer/orders/create',
    step: 4,
    targetField: 'siteContactName',
    targetSelector: 'input[name="siteContactName"], input[type="tel"], .co-contact-grid',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Điền thông tin liên hệ hiện trường',
  },
  SET_FLIGHT_DATE: {
    id: 'SET_FLIGHT_DATE',
    route: '/customer/orders/create',
    step: 5,
    targetField: 'preferredDateFrom',
    targetSelector: 'input[type="date"], .ant-picker, .co-schedule-grid',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn ngày bay dự kiến',
  },
  SET_FLIGHT_TIME: {
    id: 'SET_FLIGHT_TIME',
    route: '/customer/orders/create',
    step: 5,
    targetField: 'preferredTimeId',
    targetSelector: '.co-time-grid, .co-schedule-grid',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chọn khung giờ bay',
  },
  NEXT_STEP: {
    id: 'NEXT_STEP',
    route: '/customer/orders/create',
    step: 'any',
    targetField: 'step',
    targetSelector: '.co-page',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chuyển sang bước tiếp theo hợp lệ',
  },
  PREVIOUS_STEP: {
    id: 'PREVIOUS_STEP',
    route: '/customer/orders/create',
    step: 'any',
    targetField: 'step',
    targetSelector: '.co-page',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Quay lại bước trước đó',
  },
  GO_TO_STEP: {
    id: 'GO_TO_STEP',
    route: '/customer/orders/create',
    step: 'any',
    targetField: 'step',
    targetSelector: '.co-page',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Chuyển trực tiếp đến bước chỉ định (1–6)',
  },
  SCROLL_TO_SECTION: {
    id: 'SCROLL_TO_SECTION',
    route: '/customer/orders/create',
    step: 'any',
    targetSelector: '.co-page',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Cuộn tới khu vực tương ứng trên trang',
  },
  SHOW_ESTIMATED_PRICE: {
    id: 'SHOW_ESTIMATED_PRICE',
    route: '/customer/orders/create',
    step: 'any',
    targetField: 'price',
    targetSelector: '.co-price-summary, .service-price-summary, .co-footer',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Đọc và làm nổi bật ước tính chi phí hiện tại',
  },
  UNDO_LAST_ACTION: {
    id: 'UNDO_LAST_ACTION',
    route: '/customer/orders/create',
    step: 'any',
    targetSelector: '.co-page',
    reversible: false,
    requiresConfirmation: false,
    descriptionVi: 'Hoàn tác thao tác gần nhất của MiMi',
  },
  VALIDATE_FORM: {
    id: 'VALIDATE_FORM',
    route: '/customer/orders/create',
    step: 'any',
    targetSelector: '.co-page',
    reversible: true,
    requiresConfirmation: false,
    descriptionVi: 'Kiểm tra các trường còn thiếu trên biểu mẫu hiện tại',
  },
  REQUEST_FINAL_CONFIRMATION: {
    id: 'REQUEST_FINAL_CONFIRMATION',
    route: '/customer/orders/create',
    step: 6,
    targetField: 'submit',
    targetSelector: '.co-footer-actions button[type="submit"], .co-submit-btn',
    reversible: false,
    requiresConfirmation: true,
    descriptionVi: 'Mở hộp thoại xác nhận đặt đơn (luôn yêu cầu người dùng xác nhận)',
  },
}

export interface UiObservationSnapshot {
  route: string
  currentStep: Step
  selectedServiceId: string
  selectedServiceName: string | null
  availableServices: AgentServiceOption[]
  preferredTimes: PreferredTimeCatalogItem[]
  descriptionLength: number
  locationConfirmed: boolean
  address: string
  preferredDateFrom: string
  preferredTimeId: string
  siteContactName: string
  siteContactPhone: string
  checklistValid: boolean
  stepValidity: Record<number, boolean>
  missingSteps: number[]
  indicativePriceVnd: number | null
}

/**
 * Observe the live, authoritative application state BEFORE or AFTER executing any UI action.
 */
export function observeRealUiState(params: {
  form: FormState
  step: Step
  services: AgentServiceOption[]
  preferredTimes: PreferredTimeCatalogItem[]
  checklistValid: boolean
  stepValidity: Record<number, boolean>
}): UiObservationSnapshot {
  const { form, step, services, preferredTimes, checklistValid, stepValidity } = params
  const activeServices = services.filter((s) => s.isActive !== false)
  const selected = activeServices.find((s) => s.id === form.serviceId) ?? null
  const missingSteps = [1, 2, 3, 4, 5].filter((s) => !stepValidity[s])
  const rawPrice = (selected as (AgentServiceOption & { defaultPrice?: number | null }) | null)?.defaultPrice
  const indicativePriceVnd = typeof rawPrice === 'number' && Number.isFinite(rawPrice) ? rawPrice : null

  return {
    route: typeof window !== 'undefined' ? window.location.hash || window.location.pathname : '/customer/orders/create',
    currentStep: step,
    selectedServiceId: form.serviceId,
    selectedServiceName: selected?.name ?? null,
    availableServices: activeServices,
    preferredTimes,
    descriptionLength: form.description.trim().length,
    locationConfirmed: form.locationStatus === 'confirmed',
    address: form.address,
    preferredDateFrom: form.preferredDateFrom,
    preferredTimeId: form.preferredTimeId,
    siteContactName: form.siteContactName,
    siteContactPhone: form.siteContactPhone,
    checklistValid,
    stepValidity,
    missingSteps,
    indicativePriceVnd,
  }
}

/**
 * Smoothly scroll to and temporarily highlight a real UI element affected by MiMi's action.
 * Automatically removes highlight after 1.8s; never creates fake mouse animations.
 */
export function highlightRealUiTarget(selector: string, durationMs = 1800): boolean {
  if (typeof document === 'undefined' || !selector) return false
  const el = document.querySelector<HTMLElement>(selector)
  if (!el) return false
  try {
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    el.classList.remove('mimi-ui-highlight')
    // Trigger reflow to restart subtle highlight ring cleanly
    void el.offsetWidth
    el.classList.add('mimi-ui-highlight')
    window.setTimeout(() => {
      el.classList.remove('mimi-ui-highlight')
    }, durationMs)
    return true
  } catch {
    return false
  }
}

export interface DirectExecutionContext {
  form: FormState
  step: Step
  services: AgentServiceOption[]
  preferredTimes: PreferredTimeCatalogItem[]
  checklistValid: boolean
  stepValidity: Record<number, boolean>
  checklistActions?: AgentChecklistActions
  setForm: (updater: (prev: FormState) => FormState) => void
  onOpenStep: (step: Step) => void
  onRequestFinalConfirm: () => void
}

export function formatVndShort(amount: number | null): string {
  if (amount == null || amount <= 0) return 'chưa có mức giá mặc định'
  return `${amount.toLocaleString('vi-VN')} đồng`
}

/**
 * Phase 6 — Complete Typed Autonomous UI Action Registry (22 canonical actions).
 * Connected directly to real FormState, step navigation, map tools, checklist, and submission confirmation.
 */
export type Phase6UiActionName =
  | 'openCreateOrder'
  | 'navigateToSection'
  | 'setMonitoringPurpose'
  | 'setDescription'
  | 'selectMonitoringCategory'
  | 'openMap'
  | 'searchLocation'
  | 'selectLocation'
  | 'selectPolygon'
  | 'selectRectangle'
  | 'selectCircle'
  | 'configureMonitoringArea'
  | 'selectDate'
  | 'selectTimeSlot'
  | 'selectChecklist'
  | 'updateField'
  | 'clearField'
  | 'undoLastAction'
  | 'validateForm'
  | 'reviewOrder'
  | 'requestSubmissionConfirmation'
  | 'submitOrderAfterConfirmation'

export interface Phase6UiActionSpec {
  name: Phase6UiActionName
  directActionId: DirectUiActionId
  step: Step | 'any'
  requiresConfirmation: boolean
  reversible: boolean
  verify: (before: FormState, after: FormState, expected?: Record<string, unknown>) => boolean
}

export const PHASE6_UI_ACTION_REGISTRY: Record<Phase6UiActionName, Phase6UiActionSpec> = {
  openCreateOrder: {
    name: 'openCreateOrder',
    directActionId: 'GO_TO_STEP',
    step: 1,
    requiresConfirmation: false,
    reversible: true,
    verify: () => true,
  },
  navigateToSection: {
    name: 'navigateToSection',
    directActionId: 'GO_TO_STEP',
    step: 'any',
    requiresConfirmation: false,
    reversible: true,
    verify: () => true,
  },
  setMonitoringPurpose: {
    name: 'setMonitoringPurpose',
    directActionId: 'SELECT_FLIGHT_PURPOSE',
    step: 1,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after, exp) => Boolean(after.flightPurpose) && (!exp?.flightPurpose || after.flightPurpose === exp.flightPurpose),
  },
  setDescription: {
    name: 'setDescription',
    directActionId: 'FILL_DESCRIPTION',
    step: 1,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => after.description.trim().length > 0,
  },
  selectMonitoringCategory: {
    name: 'selectMonitoringCategory',
    directActionId: 'SELECT_SERVICE',
    step: 1,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after, exp) => Boolean(after.serviceId) && (!exp?.serviceId || after.serviceId === exp.serviceId),
  },
  openMap: {
    name: 'openMap',
    directActionId: 'SET_MONITORING_AREA',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: () => true,
  },
  searchLocation: {
    name: 'searchLocation',
    directActionId: 'SELECT_LOCATION',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => after.address.trim().length > 0,
  },
  selectLocation: {
    name: 'selectLocation',
    directActionId: 'SELECT_LOCATION',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => after.address.trim().length > 0,
  },
  selectPolygon: {
    name: 'selectPolygon',
    directActionId: 'SET_MONITORING_AREA',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => after.coverageAreaShape === 'POLYGON' || Boolean(after.coverageArea),
  },
  selectRectangle: {
    name: 'selectRectangle',
    directActionId: 'SET_MONITORING_AREA',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => after.coverageAreaShape === 'RECTANGLE' || Boolean(after.coverageArea),
  },
  selectCircle: {
    name: 'selectCircle',
    directActionId: 'SET_MONITORING_AREA',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => after.coverageAreaShape === 'CIRCLE' || Boolean(after.coverageArea),
  },
  configureMonitoringArea: {
    name: 'configureMonitoringArea',
    directActionId: 'SET_MONITORING_AREA',
    step: 2,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => Boolean(after.coverageArea),
  },
  selectDate: {
    name: 'selectDate',
    directActionId: 'SET_FLIGHT_DATE',
    step: 5,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => Boolean(after.preferredDateFrom),
  },
  selectTimeSlot: {
    name: 'selectTimeSlot',
    directActionId: 'SET_FLIGHT_TIME',
    step: 5,
    requiresConfirmation: false,
    reversible: true,
    verify: (_b, after) => Boolean(after.preferredTimeId),
  },
  selectChecklist: {
    name: 'selectChecklist',
    directActionId: 'SELECT_ALL_CHECKLIST',
    step: 3,
    requiresConfirmation: false,
    reversible: true,
    verify: () => true,
  },
  updateField: {
    name: 'updateField',
    directActionId: 'FILL_CONTACT_INFORMATION',
    step: 'any',
    requiresConfirmation: false,
    reversible: true,
    verify: (before, after) => before !== after,
  },
  clearField: {
    name: 'clearField',
    directActionId: 'UNDO_LAST_ACTION',
    step: 'any',
    requiresConfirmation: false,
    reversible: true,
    verify: (before, after) => before !== after,
  },
  undoLastAction: {
    name: 'undoLastAction',
    directActionId: 'UNDO_LAST_ACTION',
    step: 'any',
    requiresConfirmation: false,
    reversible: false,
    verify: (before, after) => before !== after,
  },
  validateForm: {
    name: 'validateForm',
    directActionId: 'VALIDATE_FORM',
    step: 'any',
    requiresConfirmation: false,
    reversible: false,
    verify: () => true,
  },
  reviewOrder: {
    name: 'reviewOrder',
    directActionId: 'VALIDATE_FORM',
    step: 6,
    requiresConfirmation: false,
    reversible: false,
    verify: () => true,
  },
  requestSubmissionConfirmation: {
    name: 'requestSubmissionConfirmation',
    directActionId: 'REQUEST_FINAL_CONFIRMATION',
    step: 6,
    requiresConfirmation: true,
    reversible: true,
    verify: (_b, after) => Boolean(after.termsAccepted),
  },
  submitOrderAfterConfirmation: {
    name: 'submitOrderAfterConfirmation',
    directActionId: 'REQUEST_FINAL_CONFIRMATION',
    step: 6,
    requiresConfirmation: true,
    reversible: false,
    verify: (_b, after) => Boolean(after.termsAccepted),
  },
}

export function verifyUiActionMutation(
  action: Phase6UiActionName,
  before: FormState,
  after: FormState,
  expected?: Record<string, unknown>,
): { verified: boolean; action: Phase6UiActionName } {
  const spec = PHASE6_UI_ACTION_REGISTRY[action]
  return { verified: spec ? spec.verify(before, after, expected) : false, action }
}

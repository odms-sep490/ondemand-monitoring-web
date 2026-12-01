/**
 * MiMi AI V22 — Intent Registry, Strict Tool Routing & Field Mutation Guard
 *
 * Prevents critical production bugs such as:
 *   - "Khoanh hình chữ nhật" triggering UPDATE_FLIGHT_DATE ("Chủ Nhật"!)
 *   - Date/phone/number parsers mutating fields when intent is geometry/location/question
 *   - Hallucinated tools or out-of-scope field mutations
 *   - Stale stateVersion overwrites
 */
import type { FormState } from '../types'

export const INTENT_REGISTRY_V22 = [
  'GREETING',
  'GENERAL_CONSULTATION',
  'SELECT_SERVICE',
  'CHANGE_SERVICE',
  'SELECT_FLIGHT_PURPOSE',
  'UPDATE_DESCRIPTION',
  'SKIP_OPTIONAL_FIELD',
  'ATTACH_FILE',
  'SEARCH_LOCATION',
  'REFINE_LOCATION',
  'SELECT_LOCATION',
  'CHANGE_LOCATION',
  'SELECT_GEOMETRY',
  'DRAW_RECTANGLE',
  'DRAW_CIRCLE',
  'DRAW_POLYGON',
  'RESIZE_GEOMETRY',
  'UPDATE_AREA',
  'CLEAR_GEOMETRY',
  'UNDO_ACTION',
  'REDO_ACTION',
  'NAVIGATE_NEXT',
  'NAVIGATE_BACK',
  'EDIT_PREVIOUS_FIELD',
  'UPDATE_FLIGHT_DATE',
  'UPDATE_FLIGHT_TIME',
  'UPDATE_CONTACT',
  'ASK_PRICE',
  'ASK_EXPLANATION',
  'CONFIRM',
  'REJECT',
  'CORRECT_PREVIOUS_ANSWER',
  'CANCEL_ACTION',
  'RESUME_WORKFLOW',
] as const

export type MimiIntentV22 = (typeof INTENT_REGISTRY_V22)[number]

export interface ToolRoutingPolicyV22 {
  allowedTools: string[]
  allowedMutationFields: Array<keyof FormState>
  forbiddenMutationFields: Array<keyof FormState>
}

export const STRICT_TOOL_ROUTING_V22: Record<MimiIntentV22, ToolRoutingPolicyV22> = {
  GREETING: { allowedTools: ['get_form_state'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  GENERAL_CONSULTATION: { allowedTools: ['get_available_services', 'get_form_state'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  SELECT_SERVICE: { allowedTools: ['select_service', 'get_available_services'], allowedMutationFields: ['serviceId'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'address', 'coverageArea', 'siteContactPhone'] },
  CHANGE_SERVICE: { allowedTools: ['select_service', 'get_available_services'], allowedMutationFields: ['serviceId'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'address', 'coverageArea', 'siteContactPhone'] },
  SELECT_FLIGHT_PURPOSE: { allowedTools: ['select_flight_purpose', 'get_flight_purposes'], allowedMutationFields: ['flightPurpose', 'otherFlightPurpose'], forbiddenMutationFields: ['serviceId', 'preferredDateFrom', 'preferredTimeId', 'address', 'coverageArea'] },
  UPDATE_DESCRIPTION: { allowedTools: ['update_description', 'fill_description', 'append_description'], allowedMutationFields: ['description'], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'preferredDateFrom', 'preferredTimeId', 'address', 'coverageArea'] },
  SKIP_OPTIONAL_FIELD: { allowedTools: ['skip_optional_field', 'go_next_step', 'get_form_state'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  ATTACH_FILE: { allowedTools: ['open_attachment_picker'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'preferredDateFrom', 'preferredTimeId'] },
  SEARCH_LOCATION: { allowedTools: ['search_location', 'select_location', 'center_map', 'zoom_to_location'], allowedMutationFields: ['address', 'normalizedAddress', 'latitude', 'longitude', 'locationStatus', 'locationSource', 'locationConfirmedAt'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose', 'siteContactPhone'] },
  REFINE_LOCATION: { allowedTools: ['search_location', 'resolve_location_candidate', 'select_location', 'center_map'], allowedMutationFields: ['address', 'normalizedAddress', 'latitude', 'longitude', 'locationStatus', 'locationSource', 'locationConfirmedAt'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose', 'siteContactPhone'] },
  SELECT_LOCATION: { allowedTools: ['select_location', 'center_map', 'zoom_to_location'], allowedMutationFields: ['address', 'normalizedAddress', 'latitude', 'longitude', 'locationStatus', 'locationSource', 'locationConfirmedAt'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'siteContactPhone'] },
  CHANGE_LOCATION: { allowedTools: ['search_location', 'select_location', 'center_map'], allowedMutationFields: ['address', 'normalizedAddress', 'latitude', 'longitude', 'locationStatus', 'locationSource', 'locationConfirmedAt', 'coverageArea'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'siteContactPhone'] },
  SELECT_GEOMETRY: { allowedTools: ['select_geometry_shape', 'get_current_map_state'], allowedMutationFields: ['coverageAreaShape'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose', 'siteContactPhone'] },
  DRAW_RECTANGLE: { allowedTools: ['select_geometry_shape', 'draw_rectangle', 'calculate_area', 'validate_geometry', 'fit_map_bounds'], allowedMutationFields: ['coverageAreaShape', 'coverageArea', 'coverageAreaCenter'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose', 'siteContactPhone'] },
  DRAW_CIRCLE: { allowedTools: ['select_geometry_shape', 'draw_circle', 'calculate_area', 'validate_geometry', 'fit_map_bounds'], allowedMutationFields: ['coverageAreaShape', 'coverageArea', 'coverageAreaCenter', 'radiusM'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose', 'siteContactPhone'] },
  DRAW_POLYGON: { allowedTools: ['select_geometry_shape', 'draw_polygon', 'draw_boundary', 'calculate_area', 'validate_geometry'], allowedMutationFields: ['coverageAreaShape', 'coverageArea', 'coverageAreaCenter'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose', 'siteContactPhone'] },
  RESIZE_GEOMETRY: { allowedTools: ['resize_area', 'calculate_area', 'validate_geometry', 'fit_map_bounds'], allowedMutationFields: ['coverageArea', 'radiusM'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'address'] },
  UPDATE_AREA: { allowedTools: ['draw_area_by_hectares', 'resize_area', 'calculate_area', 'validate_geometry'], allowedMutationFields: ['coverageArea', 'coverageAreaShape', 'coverageAreaCenter', 'radiusM'], forbiddenMutationFields: ['preferredDateFrom', 'preferredTimeId', 'serviceId', 'flightPurpose'] },
  CLEAR_GEOMETRY: { allowedTools: ['clear_area'], allowedMutationFields: ['coverageArea', 'coverageAreaCenter'], forbiddenMutationFields: ['address', 'preferredDateFrom', 'preferredTimeId', 'serviceId'] },
  UNDO_ACTION: { allowedTools: ['undo_snapshot'], allowedMutationFields: ['serviceId', 'flightPurpose', 'description', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId', 'siteContactPhone'], forbiddenMutationFields: [] },
  REDO_ACTION: { allowedTools: ['redo_snapshot'], allowedMutationFields: ['serviceId', 'flightPurpose', 'description', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId', 'siteContactPhone'], forbiddenMutationFields: [] },
  NAVIGATE_NEXT: { allowedTools: ['validate_current_step', 'go_next_step'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  NAVIGATE_BACK: { allowedTools: ['go_previous_step', 'navigate_step'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  EDIT_PREVIOUS_FIELD: { allowedTools: ['navigate_step', 'update_field'], allowedMutationFields: ['serviceId', 'flightPurpose', 'description', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId', 'siteContactPhone', 'siteContactName'], forbiddenMutationFields: [] },
  UPDATE_FLIGHT_DATE: { allowedTools: ['update_schedule'], allowedMutationFields: ['preferredDateFrom', 'preferredDateTo'], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'coverageAreaShape'] },
  UPDATE_FLIGHT_TIME: { allowedTools: ['update_schedule'], allowedMutationFields: ['preferredTimeId'], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom'] },
  UPDATE_CONTACT: { allowedTools: ['update_field'], allowedMutationFields: ['siteContactName', 'siteContactPhone', 'accessNotes'], forbiddenMutationFields: ['serviceId', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  ASK_PRICE: { allowedTools: ['get_available_services'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  ASK_EXPLANATION: { allowedTools: ['get_form_state'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  CONFIRM: { allowedTools: ['validate_current_step', 'go_next_step', 'confirm_submission'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  REJECT: { allowedTools: ['get_form_state'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  CORRECT_PREVIOUS_ANSWER: { allowedTools: ['update_field', 'undo_snapshot'], allowedMutationFields: ['serviceId', 'flightPurpose', 'description', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId', 'siteContactPhone'], forbiddenMutationFields: [] },
  CANCEL_ACTION: { allowedTools: ['stop_tts', 'cancel_pending_submission'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
  RESUME_WORKFLOW: { allowedTools: ['resume_workflow', 'navigate_step'], allowedMutationFields: [], forbiddenMutationFields: ['serviceId', 'flightPurpose', 'address', 'coverageArea', 'preferredDateFrom', 'preferredTimeId'] },
}

export interface MutationGuardResultV22 {
  allowed: boolean
  violations: string[]
  blockedFields: Array<keyof FormState>
}

/**
 * Deterministic Guard verifying tool authorization, field mutation scope, and stateVersion freshness.
 * Must pass BEFORE any FormState update is committed!
 */
export function verifyMutationGuardV22(params: {
  intent: MimiIntentV22
  proposedTool: string
  beforeForm: FormState
  afterForm: FormState
  currentStateVersion: number
  expectedStateVersion: number
}): MutationGuardResultV22 {
  const { intent, proposedTool, beforeForm, afterForm, currentStateVersion, expectedStateVersion } = params
  const policy = STRICT_TOOL_ROUTING_V22[intent]
  const violations: string[] = []
  const blockedFields: Array<keyof FormState> = []

  if (expectedStateVersion !== currentStateVersion) {
    violations.push(`STALE_STATE_VERSION:${expectedStateVersion}!=${currentStateVersion}`)
  }

  if (!policy) {
    violations.push(`UNREGISTERED_INTENT:${intent}`)
    return { allowed: false, violations, blockedFields }
  }

  if (proposedTool && !policy.allowedTools.includes(proposedTool)) {
    violations.push(`FORBIDDEN_TOOL_FOR_INTENT:${intent}->${proposedTool}`)
  }

  for (const field of Object.keys(beforeForm) as Array<keyof FormState>) {
    if (JSON.stringify(beforeForm[field]) !== JSON.stringify(afterForm[field])) {
      if (policy.forbiddenMutationFields.includes(field)) {
        violations.push(`FORBIDDEN_FIELD_MUTATION:${intent}->${field}`)
        blockedFields.push(field)
      } else if (policy.allowedMutationFields.length > 0 && !policy.allowedMutationFields.includes(field)) {
        violations.push(`OUT_OF_SCOPE_FIELD_MUTATION:${intent}->${field}`)
        blockedFields.push(field)
      }
    }
  }

  return {
    allowed: violations.length === 0,
    violations,
    blockedFields,
  }
}

/** Hard-negative guard: returns true if the utterance refers to geometry ("hình chữ nhật", "khoanh", "hecta"), NEVER Sunday! */
export function isGeometryRectangleNotSundayV22(rawOrNormalized: string): boolean {
  const norm = rawOrNormalized
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (/\bhinh\s+chu\s+nh[au]t\b/.test(norm)) return true
  if (/\bchu\s+nh[au]t\b/.test(norm) && /\b(khoan|khoanh|ve|hinh|vung|khau|khu|ban do|hecta|ha|m2|vuong|tron)\b/.test(norm)) {
    return true
  }
  return false
}

/**
 * MiMi AI V16 — Cross-Field Protection & State Diff Verifier
 *
 * Guarantees zero wrong-field mutations:
 *   1. Pre-execution: computes `forbiddenTools` for every (intent, targetField, guard flags)
 *      and blocks any tool call outside the permitted field scope.
 *   2. Post-execution: computes actual FormState diff and rejects/rolls back any mutation
 *      that touched a field outside the tool's declared writable scope.
 */
import type { FormState } from '../types'
import type { IntentDetectionResultV16 } from './intentEngineV16'

export type MimiToolName =
  | 'get_current_page'
  | 'get_current_step'
  | 'get_form_state'
  | 'get_visible_fields'
  | 'get_missing_fields'
  | 'get_active_field'
  | 'get_available_services'
  | 'get_flight_purposes'
  | 'select_service'
  | 'select_flight_purpose'
  | 'fill_description'
  | 'append_description'
  | 'clear_field'
  | 'resolve_option_by_index'
  | 'resolve_option_by_name'
  | 'validate_current_step'
  | 'find_next_missing_field'
  | 'go_next_step'
  | 'go_previous_step'
  | 'update_field'
  | 'review_request'
  | 'confirm_submission'

export const MUTATION_TOOLS: ReadonlySet<MimiToolName> = new Set([
  'select_service',
  'select_flight_purpose',
  'fill_description',
  'append_description',
  'clear_field',
  'go_next_step',
  'go_previous_step',
  'update_field',
  'confirm_submission',
])

export const TOOL_WRITABLE_FIELDS: Record<MimiToolName, readonly (keyof FormState)[]> = {
  get_current_page: [],
  get_current_step: [],
  get_form_state: [],
  get_visible_fields: [],
  get_missing_fields: [],
  get_active_field: [],
  get_available_services: [],
  get_flight_purposes: [],
  resolve_option_by_index: [],
  resolve_option_by_name: [],
  validate_current_step: [],
  find_next_missing_field: [],
  review_request: [],
  go_next_step: [],
  go_previous_step: [],
  confirm_submission: [],
  select_service: ['serviceId'],
  select_flight_purpose: ['flightPurpose', 'otherFlightPurpose'],
  fill_description: ['description'],
  append_description: ['description'],
  clear_field: [
    'serviceId',
    'flightPurpose',
    'otherFlightPurpose',
    'description',
    'address',
    'siteContactName',
    'siteContactPhone',
    'preferredDateFrom',
    'preferredTimeId',
  ],
  update_field: [
    'title',
    'flightPurpose',
    'otherFlightPurpose',
    'description',
    'address',
    'siteContactName',
    'siteContactPhone',
    'accessNotes',
    'monitoringRelationship',
    'preferredDateFrom',
    'preferredDateTo',
    'preferredTimeId',
  ],
}

export function computeForbiddenTools(
  detection: IntentDetectionResultV16,
  currentStep: number,
  awaitingSubmitConfirmation: boolean,
): MimiToolName[] {
  const forbidden = new Set<MimiToolName>()

  // Never submit unless explicitly at Step 6 AND awaiting confirmation AND intent === CONFIRM
  if (currentStep !== 6 || !awaitingSubmitConfirmation || detection.intent !== 'CONFIRM') {
    forbidden.add('confirm_submission')
  }

  // Status statements, questions, negations, KEEP_SELECTION, REJECT, UNKNOWN: forbid ALL form mutations!
  if (
    detection.isStatusStatement ||
    detection.isQuestion ||
    detection.isNegated ||
    detection.intent === 'CONTEXT_STATEMENT' ||
    detection.intent === 'ASK_INFORMATION' ||
    detection.intent === 'LIST_FLIGHT_PURPOSES' ||
    detection.intent === 'KEEP_SELECTION' ||
    detection.intent === 'REJECT' ||
    detection.intent === 'UNKNOWN'
  ) {
    for (const tool of MUTATION_TOOLS) forbidden.add(tool)
    return [...forbidden]
  }

  // Strict field-scope isolation
  if (detection.targetField === 'flightPurpose' || detection.intent === 'SELECT_FLIGHT_PURPOSE') {
    forbidden.add('select_service')
    forbidden.add('fill_description')
    forbidden.add('append_description')
  }

  if (
    detection.targetField === 'description' ||
    detection.intent === 'SET_DESCRIPTION' ||
    detection.intent === 'APPEND_DESCRIPTION' ||
    detection.intent === 'CLEAR_DESCRIPTION'
  ) {
    forbidden.add('select_service')
    forbidden.add('select_flight_purpose')
  }

  if (detection.targetField === 'serviceId' || detection.intent === 'SELECT_SERVICE') {
    forbidden.add('select_flight_purpose')
    forbidden.add('fill_description')
    forbidden.add('append_description')
  }

  return [...forbidden]
}

export interface CrossFieldCheckResult {
  allowed: boolean
  reason?: string
}

export function checkPreExecutionGuard(
  tool: MimiToolName,
  forbiddenTools: readonly MimiToolName[],
  targetField: string | null,
  args: Record<string, unknown>,
): CrossFieldCheckResult {
  if (forbiddenTools.includes(tool)) {
    return {
      allowed: false,
      reason: `Blocked forbidden tool "${tool}" for targetField="${targetField ?? 'none'}"`,
    }
  }
  if (tool === 'clear_field' || tool === 'update_field') {
    const requestedField = typeof args.field === 'string' ? args.field : null
    if (targetField && requestedField && requestedField !== targetField) {
      return {
        allowed: false,
        reason: `Cross-field mutation blocked: tool="${tool}" tried to modify "${requestedField}" while targetField="${targetField}"`,
      }
    }
  }
  return { allowed: true }
}

export interface StateDiffEntry {
  before: unknown
  after: unknown
}

export interface PostExecutionVerification {
  verified: boolean
  actualDiff: Record<string, StateDiffEntry>
  unexpectedFields: string[]
}

export function verifyPostExecutionDiff(
  tool: MimiToolName,
  beforeForm: FormState,
  afterForm: FormState,
  explicitAllowedField?: string | null,
): PostExecutionVerification {
  const allowedKeys = new Set<string>(
    explicitAllowedField && (tool === 'clear_field' || tool === 'update_field')
      ? [explicitAllowedField]
      : TOOL_WRITABLE_FIELDS[tool],
  )
  const actualDiff: Record<string, StateDiffEntry> = {}
  const unexpectedFields: string[] = []

  const allKeys = new Set([
    ...Object.keys(beforeForm),
    ...Object.keys(afterForm),
  ]) as Set<keyof FormState>

  for (const key of allKeys) {
    const prevVal = beforeForm[key]
    const nextVal = afterForm[key]
    if (prevVal !== nextVal) {
      actualDiff[key] = { before: prevVal, after: nextVal }
      if (!allowedKeys.has(key)) {
        unexpectedFields.push(key)
      }
    }
  }

  return {
    verified: unexpectedFields.length === 0,
    actualDiff,
    unexpectedFields,
  }
}

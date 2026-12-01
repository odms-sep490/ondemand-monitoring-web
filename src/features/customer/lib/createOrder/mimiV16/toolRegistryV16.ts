/**
 * MiMi AI V16 — Typed Runtime Tool Registry (22 Tools)
 *
 * Every tool validates its arguments, executes against the real FormState / step handlers,
 * and returns structured output. Mutation tools are always verified by `crossFieldGuardV16`.
 */
import { FLIGHT_PURPOSES, type FlightPurpose, type FormState, type Step } from '../types'
import uiFieldRegistry from './knowledge/ui-field-registry.json'
import workflowMap from './knowledge/workflow-map.json'
import serviceCatalog from './knowledge/service-catalog.json'
import {
  computeMissingFieldsV16,
  type ActiveFieldContextV16,
  type AllowedOptionItem,
} from './activeFieldContextV16'
import {
  checkPreExecutionGuard,
  verifyPostExecutionDiff,
  type MimiToolName,
  type PostExecutionVerification,
} from './crossFieldGuardV16'
import { semanticSimilarity, stripDiacritics } from './intentEngineV16'

export interface ToolRuntimeEnv {
  form: FormState
  currentStep: Step
  context: ActiveFieldContextV16
  services: Array<{ id: string; name: string; description?: string; basePrice?: number }>
  preferredTimes?: Array<{ id: string; name?: string; label?: string }>
  checklistValid?: boolean
  onNavigateStep?: (step: Step) => void
  onSubmitOrder?: () => void
}

export interface ToolExecutionResult {
  ok: boolean
  tool: MimiToolName
  data?: Record<string, unknown>
  nextForm?: FormState
  nextStep?: Step
  verification?: PostExecutionVerification
  error?: string
  blockedByGuard?: boolean
}

export const REGISTERED_TOOL_NAMES: readonly MimiToolName[] = [
  'get_current_page',
  'get_current_step',
  'get_form_state',
  'get_visible_fields',
  'get_missing_fields',
  'get_active_field',
  'get_available_services',
  'get_flight_purposes',
  'select_service',
  'select_flight_purpose',
  'fill_description',
  'append_description',
  'clear_field',
  'resolve_option_by_index',
  'resolve_option_by_name',
  'validate_current_step',
  'find_next_missing_field',
  'go_next_step',
  'go_previous_step',
  'update_field',
  'review_request',
  'confirm_submission',
] as const

function validateStepFields(
  step: Step,
  form: FormState,
  checklistValid = false,
): { valid: boolean; missing: string[] } {
  const wf = workflowMap.workflows[0]
  const stepDef = wf.steps.find((s) => s.step === step)
  if (!stepDef) return { valid: false, missing: ['unknown_step'] }
  const missing: string[] = []
  for (const req of stepDef.requiredFields) {
    if (req === 'serviceId' && !form.serviceId) missing.push('serviceId')
    else if (
      req === 'flightPurpose' &&
      (!form.flightPurpose || (form.flightPurpose === 'OTHER' && !form.otherFlightPurpose.trim()))
    ) {
      missing.push('flightPurpose')
    } else if (req === 'description' && !form.description.trim()) missing.push('description')
    else if (req === 'address' && !form.address.trim()) missing.push('address')
    else if (req === 'locationStatus' && form.locationStatus !== 'confirmed') {
      missing.push('locationStatus')
    } else if (req === 'coverageArea' && (!form.coverageAreaShape || !form.coverageArea)) {
      missing.push('coverageArea')
    } else if (req === 'checklist' && !checklistValid) missing.push('checklist')
    else if (req === 'resultFormats' && (!form.resultFormats || form.resultFormats.length === 0)) {
      missing.push('resultFormats')
    } else if (req === 'siteContactName' && !form.siteContactName.trim()) missing.push('siteContactName')
    else if (req === 'siteContactPhone' && !form.siteContactPhone.trim()) missing.push('siteContactPhone')
    else if (req === 'monitoringRelationship' && !form.monitoringRelationship) {
      missing.push('monitoringRelationship')
    } else if (req === 'preferredDateFrom' && !form.preferredDateFrom) missing.push('preferredDateFrom')
    else if (req === 'preferredTimeId' && !form.preferredTimeId) missing.push('preferredTimeId')
  }
  return { valid: missing.length === 0, missing }
}

export function executeToolV16(
  tool: MimiToolName,
  args: Record<string, unknown>,
  env: ToolRuntimeEnv,
  guardOptions?: {
    forbiddenTools?: readonly MimiToolName[]
    targetField?: string | null
  },
): ToolExecutionResult {
  // 1. Pre-execution cross-field & forbidden-tool guard
  if (guardOptions?.forbiddenTools) {
    const check = checkPreExecutionGuard(
      tool,
      guardOptions.forbiddenTools,
      guardOptions.targetField ?? null,
      args,
    )
    if (!check.allowed) {
      return {
        ok: false,
        tool,
        blockedByGuard: true,
        error: check.reason,
      }
    }
  }

  const beforeForm = env.form
  let nextForm: FormState | undefined
  let nextStep: Step | undefined
  let data: Record<string, unknown> = {}

  switch (tool) {
    case 'get_current_page':
      data = { page: env.context.currentPage, workflow: env.context.currentWorkflow }
      break

    case 'get_current_step': {
      const stepDef = workflowMap.workflows[0].steps.find((s) => s.step === env.currentStep)
      data = { step: env.currentStep, id: stepDef?.id, titleVi: stepDef?.titleVi }
      break
    }

    case 'get_form_state':
      data = {
        serviceId: beforeForm.serviceId,
        flightPurpose: beforeForm.flightPurpose,
        otherFlightPurpose: beforeForm.otherFlightPurpose,
        description: beforeForm.description,
        address: beforeForm.address,
        locationStatus: beforeForm.locationStatus,
        siteContactName: beforeForm.siteContactName,
        siteContactPhone: beforeForm.siteContactPhone,
        monitoringRelationship: beforeForm.monitoringRelationship,
        preferredDateFrom: beforeForm.preferredDateFrom,
        preferredTimeId: beforeForm.preferredTimeId,
      }
      break

    case 'get_visible_fields': {
      const fields = uiFieldRegistry.fields.filter((f) => f.step === env.currentStep)
      data = { step: env.currentStep, fields: fields.map((f) => ({ field: f.field, labelVi: f.labelVi, required: f.required })) }
      break
    }

    case 'get_missing_fields': {
      const missing = computeMissingFieldsV16(beforeForm, env.checklistValid)
      data = { missingFields: missing, count: missing.length }
      break
    }

    case 'get_active_field':
      data = {
        activeField: env.context.activeField,
        allowedOptions: env.context.allowedOptions,
        lastQuestion: env.context.lastQuestion,
      }
      break

    case 'get_available_services':
      data = {
        services: env.services.map((s, idx) => ({ index: idx + 1, id: s.id, name: s.name, basePrice: s.basePrice })),
      }
      break

    case 'get_flight_purposes':
      data = {
        flightPurposes: serviceCatalog.flightPurposes,
      }
      break

    case 'select_service': {
      const serviceId = typeof args.serviceId === 'string' ? args.serviceId : ''
      const svc = env.services.find((s) => s.id === serviceId)
      if (!svc) {
        return { ok: false, tool, error: `Invalid serviceId "${serviceId}" not found in live services` }
      }
      nextForm = { ...beforeForm, serviceId: svc.id }
      data = { serviceId: svc.id, serviceName: svc.name }
      break
    }

    case 'select_flight_purpose': {
      const purpose = typeof args.purpose === 'string' ? args.purpose : ''
      if (!FLIGHT_PURPOSES.includes(purpose as FlightPurpose)) {
        return { ok: false, tool, error: `Invalid flightPurpose "${purpose}"` }
      }
      const otherText = typeof args.otherText === 'string' ? args.otherText.trim() : undefined
      nextForm = {
        ...beforeForm,
        flightPurpose: purpose as FlightPurpose,
        otherFlightPurpose: purpose === 'OTHER' && otherText !== undefined ? otherText : beforeForm.otherFlightPurpose,
      }
      const label =
        serviceCatalog.flightPurposes.find((fp) => fp.code === purpose)?.labelVi ?? purpose
      data = { flightPurpose: purpose, labelVi: label }
      break
    }

    case 'fill_description': {
      const text = typeof args.text === 'string' ? args.text.trim() : ''
      if (!text) return { ok: false, tool, error: 'Description text cannot be empty' }
      nextForm = { ...beforeForm, description: text }
      data = { description: text }
      break
    }

    case 'append_description': {
      const text = typeof args.text === 'string' ? args.text.trim() : ''
      if (!text) return { ok: false, tool, error: 'Append description text cannot be empty' }
      const existing = beforeForm.description.trim()
      const merged = existing ? `${existing}. ${text}` : text
      nextForm = { ...beforeForm, description: merged }
      data = { description: merged, appended: text }
      break
    }

    case 'clear_field': {
      const field = typeof args.field === 'string' ? args.field : ''
      if (!field) return { ok: false, tool, error: 'Missing field name for clear_field' }
      if (field === 'description') nextForm = { ...beforeForm, description: '' }
      else if (field === 'flightPurpose') nextForm = { ...beforeForm, flightPurpose: '', otherFlightPurpose: '' }
      else if (field === 'serviceId') nextForm = { ...beforeForm, serviceId: '' }
      else if (field === 'address') nextForm = { ...beforeForm, address: '', normalizedAddress: '' }
      else if (field === 'siteContactName') nextForm = { ...beforeForm, siteContactName: '' }
      else if (field === 'siteContactPhone') nextForm = { ...beforeForm, siteContactPhone: '' }
      else if (field === 'preferredDateFrom') nextForm = { ...beforeForm, preferredDateFrom: '' }
      else if (field === 'preferredTimeId') nextForm = { ...beforeForm, preferredTimeId: '' }
      else return { ok: false, tool, error: `Field "${field}" cannot be cleared` }
      data = { clearedField: field }
      break
    }

    case 'resolve_option_by_index': {
      const idx = Number(args.index)
      const options: AllowedOptionItem[] = Array.isArray(args.options)
        ? (args.options as AllowedOptionItem[])
        : env.context.allowedOptions
      const found = options.find((o) => o.index === idx) ?? null
      if (!found) {
        return { ok: false, tool, error: `Option index ${idx} out of range (1..${options.length})` }
      }
      data = { option: found }
      break
    }

    case 'resolve_option_by_name': {
      const query = typeof args.name === 'string' ? args.name.trim() : ''
      const options: AllowedOptionItem[] = Array.isArray(args.options)
        ? (args.options as AllowedOptionItem[])
        : env.context.allowedOptions
      if (!query || options.length === 0) {
        return { ok: false, tool, error: 'Missing query or options for resolve_option_by_name' }
      }
      const scored = options
        .map((opt) => ({
          opt,
          score: Math.max(
            semanticSimilarity(query, opt.label),
            stripDiacritics(opt.label).includes(stripDiacritics(query)) ? 0.9 : 0,
          ),
        }))
        .sort((a, b) => b.score - a.score)
      if (scored[0].score < 0.62) {
        return { ok: false, tool, error: `No option matched "${query}" with sufficient confidence` }
      }
      data = { option: scored[0].opt, score: scored[0].score }
      break
    }

    case 'validate_current_step': {
      const step = (Number(args.step) || env.currentStep) as Step
      const result = validateStepFields(step, beforeForm, env.checklistValid)
      data = { step, valid: result.valid, missing: result.missing }
      break
    }

    case 'find_next_missing_field': {
      const missing = computeMissingFieldsV16(beforeForm, env.checklistValid)
      const nextField = missing[0] ?? null
      const fieldMeta = uiFieldRegistry.fields.find((f) => f.field === nextField)
      data = {
        nextMissingField: nextField,
        labelVi: fieldMeta?.labelVi ?? null,
        step: fieldMeta?.step ?? 6,
        allMissing: missing,
      }
      break
    }

    case 'go_next_step': {
      const check = validateStepFields(env.currentStep, beforeForm, env.checklistValid)
      if (!check.valid) {
        return {
          ok: false,
          tool,
          data: { valid: false, missing: check.missing },
          error: `Step ${env.currentStep} still missing: ${check.missing.join(', ')}`,
        }
      }
      const target = Math.min(6, env.currentStep + 1) as Step
      nextStep = target
      env.onNavigateStep?.(target)
      data = { previousStep: env.currentStep, currentStep: target }
      break
    }

    case 'go_previous_step': {
      const target = Math.max(1, env.currentStep - 1) as Step
      nextStep = target
      env.onNavigateStep?.(target)
      data = { previousStep: env.currentStep, currentStep: target }
      break
    }

    case 'update_field': {
      const field = typeof args.field === 'string' ? args.field : ''
      const value = args.value
      const allowed = new Set<string>([
        'title',
        'address',
        'siteContactName',
        'siteContactPhone',
        'accessNotes',
        'monitoringRelationship',
        'preferredDateFrom',
        'preferredDateTo',
        'preferredTimeId',
        'otherFlightPurpose',
      ])
      if (!allowed.has(field)) {
        return { ok: false, tool, error: `Field "${field}" is not writable via update_field` }
      }
      nextForm = { ...beforeForm, [field]: value }
      data = { field, value }
      break
    }

    case 'review_request': {
      const missing = computeMissingFieldsV16(beforeForm, env.checklistValid)
      const svc = env.services.find((s) => s.id === beforeForm.serviceId)
      const fp = serviceCatalog.flightPurposes.find((p) => p.code === beforeForm.flightPurpose)
      data = {
        serviceName: svc?.name ?? null,
        flightPurposeLabel: fp?.labelVi ?? null,
        description: beforeForm.description,
        address: beforeForm.address,
        siteContactName: beforeForm.siteContactName,
        siteContactPhone: beforeForm.siteContactPhone,
        preferredDateFrom: beforeForm.preferredDateFrom,
        missingFields: missing,
        readyToSubmit: missing.length === 0,
      }
      break
    }

    case 'confirm_submission': {
      const missing = computeMissingFieldsV16(beforeForm, env.checklistValid)
      if (env.currentStep !== 6 || !env.context.awaitingSubmitConfirmation) {
        return {
          ok: false,
          tool,
          blockedByGuard: true,
          error: 'Explicit user confirmation at Step 6 is required before submitting',
        }
      }
      if (missing.length > 0) {
        return {
          ok: false,
          tool,
          error: `Cannot submit: missing fields ${missing.join(', ')}`,
        }
      }
      env.onSubmitOrder?.()
      data = { submitted: true }
      break
    }
  }

  // 2. Post-execution state verification for any mutation
  if (nextForm) {
    const explicitField =
      (tool === 'clear_field' || tool === 'update_field') && typeof args.field === 'string'
        ? args.field
        : null
    const verification = verifyPostExecutionDiff(tool, beforeForm, nextForm, explicitField)
    if (!verification.verified) {
      // Rollback automatically if unexpected cross-field mutation occurred!
      return {
        ok: false,
        tool,
        nextForm: beforeForm,
        verification,
        blockedByGuard: true,
        error: `Rolled back unexpected field mutation: ${verification.unexpectedFields.join(', ')}`,
      }
    }
    return { ok: true, tool, data, nextForm, nextStep, verification }
  }

  return { ok: true, tool, data, nextStep }
}

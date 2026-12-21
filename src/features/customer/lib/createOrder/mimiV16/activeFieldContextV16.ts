/**
 * MiMi AI V16 — Active Field Context Manager
 *
 * Maintains live conversation state so anaphoric/ordinal references ("cái thứ hai",
 * "mục đó", "cái vừa nãy") resolve strictly against the currently active field and
 * option list — never leaking across fields (e.g. flightPurpose -> serviceId).
 */
import type { FormState, Step } from '../types'
import serviceCatalog from './knowledge/service-catalog.json'

export interface AllowedOptionItem {
  index: number
  id: string
  label: string
  field: string
}

export interface CorrectionRecord {
  timestamp: string
  utterance: string
  previousField: string | null
  correctedTo: string | null
}

export interface LastSuccessfulAction {
  tool: string
  targetField: string | null
  value: unknown
  timestamp: string
}

export interface ActiveFieldContextV16 {
  currentPage: string
  currentWorkflow: string
  currentStep: Step
  lastQuestion: string
  activeField: string
  dropdownOpen: boolean
  allowedOptions: AllowedOptionItem[]
  currentFormValues: Partial<FormState>
  missingFields: string[]
  pendingUserIntent: string | null
  recentCorrections: CorrectionRecord[]
  recentUtterances: string[]
  lastSuccessfulAction: LastSuccessfulAction | null
  awaitingSubmitConfirmation: boolean
}

export const STEP_FIELDS_V16: Record<Step, readonly string[]> = {
  1: ['serviceId', 'flightPurpose', 'otherFlightPurpose', 'description'],
  2: ['address', 'coverageArea', 'monitoringItems'],
  3: [],
  4: ['siteContactName', 'siteContactPhone', 'monitoringRelationship'],
  5: ['preferredDateFrom', 'preferredTimeId'],
  6: ['reviewConfirm'],
}

export function computeMissingFieldsV16(
  form: FormState,
  checklistValid = false,
): string[] {
  const missing: string[] = []
  if (!form.serviceId) missing.push('serviceId')
  if (!form.flightPurpose) {
    missing.push('flightPurpose')
  } else if (form.flightPurpose === 'OTHER' && !form.otherFlightPurpose.trim()) {
    missing.push('otherFlightPurpose')
  }
  if (!form.description.trim()) missing.push('description')
  if (form.locationStatus !== 'confirmed' || !form.address.trim()) missing.push('address')
  if (!form.coverageAreaShape || !form.coverageArea) missing.push('coverageArea')
  if (!checklistValid) missing.push('monitoringItems')
  if (!form.siteContactName.trim()) missing.push('siteContactName')
  if (!form.siteContactPhone.trim()) missing.push('siteContactPhone')
  if (!form.monitoringRelationship) missing.push('monitoringRelationship')
  if (!form.preferredDateFrom) missing.push('preferredDateFrom')
  if (!form.preferredTimeId) missing.push('preferredTimeId')
  return missing
}

export function buildAllowedOptionsForField(
  field: string,
  services: Array<{ id: string; name: string }> = [],
  preferredTimes: Array<{ id: string; name?: string; label?: string }> = [],
): AllowedOptionItem[] {
  if (field === 'flightPurpose') {
    return serviceCatalog.flightPurposes.map((fp) => ({
      index: fp.index,
      id: fp.code,
      label: fp.labelVi,
      field: 'flightPurpose',
    }))
  }
  if (field === 'serviceId') {
    return services.map((s, idx) => ({
      index: idx + 1,
      id: s.id,
      label: s.name,
      field: 'serviceId',
    }))
  }
  if (field === 'preferredTimeId') {
    return preferredTimes.map((pt, idx) => ({
      index: idx + 1,
      id: pt.id,
      label: pt.label || pt.name || pt.id,
      field: 'preferredTimeId',
    }))
  }
  return []
}

export function createInitialActiveFieldContext(
  form: FormState,
  currentStep: Step = 1,
  services: Array<{ id: string; name: string }> = [],
): ActiveFieldContextV16 {
  const missingFields = computeMissingFieldsV16(form)
  const activeField = missingFields[0] || 'reviewConfirm'
  return {
    currentPage: 'CreateOrderPage',
    currentWorkflow: 'create_order',
    currentStep,
    lastQuestion: '',
    activeField,
    dropdownOpen: activeField === 'flightPurpose',
    allowedOptions: buildAllowedOptionsForField(activeField, services),
    currentFormValues: { ...form },
    missingFields,
    pendingUserIntent: null,
    recentCorrections: [],
    recentUtterances: [],
    lastSuccessfulAction: null,
    awaitingSubmitConfirmation: false,
  }
}

export function syncActiveFieldContext(
  prev: ActiveFieldContextV16,
  form: FormState,
  currentStep: Step,
  services: Array<{ id: string; name: string }>,
  preferredTimes: Array<{ id: string; name?: string; label?: string }> = [],
  checklistValid = false,
  explicitActiveField?: string,
): ActiveFieldContextV16 {
  const missingFields = computeMissingFieldsV16(form, checklistValid)
  const activeField = explicitActiveField || prev.activeField || missingFields[0] || 'reviewConfirm'
  const allowedOptions = buildAllowedOptionsForField(activeField, services, preferredTimes)
  return {
    ...prev,
    currentStep,
    activeField,
    allowedOptions,
    currentFormValues: { ...form },
    missingFields,
  }
}

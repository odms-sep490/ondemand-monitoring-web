import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

import {
  validateStep,
  type LocationCheck,
  type ValidationMessages,
} from '../../../lib/createOrder/validators'
import type {
  FormErrors,
  FormState,
  Step,
} from '../../../lib/createOrder/types'

type Options = {
  step: Step
  setStep: Dispatch<SetStateAction<Step>>
  form: FormState
  setErrors: (errors: FormErrors) => void
  location: LocationCheck
  messages: ValidationMessages
  /** Extra gate on leaving a step (e.g. the monitoring-content list must be valid). */
  canAdvance?: (step: Step) => boolean
}

const errorFieldIds: Partial<Record<keyof FormErrors, string>> = {
  serviceId: 'co-service',
  flightPurpose: 'co-flight-purpose',
  otherFlightPurpose: 'co-other-flight-purpose',
  address: 'co-address',
  coverageArea: 'co-area-region-title',
  preferredDateFrom: 'co-from',
  preferredDateTo: 'co-to',
  preferredTimeId: 'co-time',
  deliverableTypeId: 'co-deliv',
}

/** After a failed validation, bring the exact invalid field into view and focus it. */
function revealFirstError(errors: FormErrors) {
  const targetId = (Object.keys(errors) as Array<keyof FormErrors>)
    .map((key) => errorFieldIds[key])
    .find(Boolean)
  window.setTimeout(() => {
    const target = targetId ? document.getElementById(targetId) : null
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' })
      target.focus({ preventScroll: true })
      return
    }
    const error = document.querySelector('.ui-field-error')
    if (!error) return
    error.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const field = error
      .closest('.ui-form-field, fieldset, section, .ui-card')
      ?.querySelector<HTMLElement>('input, select, textarea')
    field?.focus({ preventScroll: true })
  }, 50)
}

const stepTwoErrors: Array<keyof FormErrors> = [
  'address',
  'coverageArea',
  'latitude',
  'longitude',
]

const stepFourErrors: Array<keyof FormErrors> = [
  'altitudeM',
  'siteContactName',
  'siteContactPhone',
  'accessNotes',
  'permitStatus',
  'permitNumber',
  'permitDocuments',
  'permitExpiresOn',
  'monitoringRelationship',
  'monitoringAuthorizationConfirmed',
  'monitoringAuthorizationDocuments',
]

// Keep existing semantic step IDs for the voice agent, saved drafts and review links.
export function stepPosition(step: Step): Step {
  return step === 2 ? 1 : step === 1 ? 2 : step
}

function firstInvalidStep(errors: FormErrors): Step {
  if (stepTwoErrors.some((key) => Boolean(errors[key]))) return 2
  if (
    errors.serviceId ||
    errors.flightPurpose ||
    errors.otherFlightPurpose
  )
    return 1
  if (stepFourErrors.some((key) => Boolean(errors[key]))) return 4
  if (
    errors.preferredDateFrom ||
    errors.preferredDateTo ||
    errors.preferredTimeId
  )
    return 5
  return 6
}

/** Step navigation: validate the current step before moving forward. */
export function useWizard(o: Options) {
  // The furthest step the customer has reached: tabs up to it stay clickable after going back.
  const position = stepPosition(o.step)
  const [reached, setReached] = useState<Step>(position)
  useEffect(() => {
    setReached((current) => (position > current ? position : current))
  }, [position])

  function showErrors(errors: FormErrors) {
    o.setErrors(errors)
    const invalidStep = firstInvalidStep(errors)
    if (invalidStep !== o.step) o.setStep(invalidStep)
    revealFirstError(errors)
  }

  function validate(target: Step) {
    const errors = validateStep(stepPosition(target), o.form, o.location, o.messages, true)
    o.setErrors(errors)
    const valid = Object.keys(errors).length === 0
    if (!valid) showErrors(errors)
    return valid
  }

  return {
    validate,
    showErrors,
    next: () => {
      if (validate(o.step) && (o.canAdvance?.(o.step) ?? true))
        o.setStep(stepPosition(Math.min(6, position + 1) as Step))
    },
    back: () => o.setStep(stepPosition(Math.max(1, position - 1) as Step)),
    position,
    reached,
    /** Back is always allowed; forward only to a reached step, and only if every step in between is still valid. */
    goTo: (target: Step) => {
      if (target === o.step) return
      if (stepPosition(target) < position) return o.setStep(target)
      if (stepPosition(target) > reached) return
      for (let current = position; current < stepPosition(target); current++) {
        if (!validate(stepPosition(current as Step))) return
        if (!(o.canAdvance?.(stepPosition(current as Step)) ?? true)) return
      }
      o.setStep(target)
    },
  }
}

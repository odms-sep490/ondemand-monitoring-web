import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'

import {
  createDefaultForm,
  isStep,
} from '../../../lib/createOrder/draftStorage'
import { normalizeStep } from '../../../lib/createOrder/steps'
import type {
  FormErrors,
  FormState,
  MapPoint,
  Step,
  StoredCreateOrderDraft,
} from '../../../lib/createOrder/types'

/** Wizard form state (fields, errors, step, map point) seeded from a stored draft. */
export function useCreateOrderForm(stored: StoredCreateOrderDraft | null) {
  // A draft saved past step 1 without a purpose restarts on the purpose step.
  const [step, setRawStep] = useState<Step>(
    isStep(stored?.step) && stored.form?.flightPurpose ? normalizeStep(stored.step) : 1,
  )
  // The retired "items" screen (id 3) lives inside step 2 now; anything that still opens it lands there.
  const setStep: Dispatch<SetStateAction<Step>> = useCallback(
    (value) =>
      setRawStep((current) =>
        normalizeStep(typeof value === 'function' ? value(current) : value),
      ),
    [],
  )
  const [form, setForm] = useState<FormState>(() => ({
    ...createDefaultForm(),
    ...(stored?.form ?? {}),
    // Customers no longer choose a service: one saved in an older draft is ignored.
    serviceId: '',
    // Consent must be an explicit action in this request session, never restored from a draft.
    termsAccepted: false,
    policyConsent: undefined,
    // New wizard requests must explicitly choose a purpose; saved drafts retain theirs.
    flightPurpose: stored?.form?.flightPurpose ?? '',
  }))
  const [errors, setErrors] = useState<FormErrors>({})
  const [mapPoint, setMapPoint] = useState<MapPoint>(
    stored?.mapPoint ?? { x: 50, y: 50 },
  )
  const [submitError, setSubmitError] = useState<string | null>(null)

  const update = useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => {
      setForm((current) => {
        return { ...current, [key]: value }
      })
      setErrors((current) => ({ ...current, [key]: undefined }))
      setSubmitError(null)
    },
    [],
  )

  return {
    step,
    setStep,
    form,
    setForm,
    errors,
    setErrors,
    mapPoint,
    setMapPoint,
    submitError,
    setSubmitError,
    update,
  }
}


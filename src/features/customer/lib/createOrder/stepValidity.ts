import type { FormState, Step } from './types'
import { validateStep, type ValidationMessages } from './validators'

export const ALL_STEPS: readonly Step[] = [1, 2, 3, 4, 5, 6]

/**
 * Validity per step as the assistant sees it. Step 1 is the form alone; step 2 (and the retired step 3) and every
 * later step also need a valid item list, because the items live on step 2.
 */
export function buildStepValidity(
  form: FormState,
  itemsValid: boolean,
  messages: ValidationMessages,
): Record<number, boolean> {
  const location = { monitoringValid: form.locationStatus === 'confirmed' }
  return Object.fromEntries(
    ALL_STEPS.map((target) => [
      target,
      Object.keys(validateStep(target, form, location, messages)).length === 0 &&
        (target === 1 || itemsValid),
    ]),
  )
}

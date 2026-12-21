import { STEPS, type Step } from './types'

/**
 * The wizard has five screens: purpose (1), area + service + items (2), site details (4), schedule (5) and
 * review (6). Id 3 belonged to the retired items-only screen; the ids of the other steps stay stable so
 * the assistant and saved drafts keep pointing at the right screen.
 */
export function normalizeStep(step: Step): Step {
  return step === 3 ? 2 : step
}

export function nextStep(step: Step): Step {
  const current = normalizeStep(step)
  return STEPS.find((candidate) => candidate > current) ?? STEPS[STEPS.length - 1]
}

export function previousStep(step: Step): Step {
  const current = normalizeStep(step)
  return [...STEPS].reverse().find((candidate) => candidate < current) ?? STEPS[0]
}

/** 1-based position shown to the customer ("Bước 3/5"). */
export function stepPosition(step: Step): number {
  return STEPS.indexOf(normalizeStep(step)) + 1
}

/**
 * Where a request for `requested` should land from `current`. Retired step 3 (items only) is part of step 2:
 * moving forward from step 2 means the next screen, anything else means step 2 itself.
 */
export function resolveRequestedStep(requested: Step, current: Step): Step {
  if (requested !== 3) return requested
  return current === 2 ? nextStep(2) : 2
}

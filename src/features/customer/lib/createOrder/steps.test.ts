import { describe, expect, it } from 'vitest'

import { nextStep, resolveRequestedStep } from './steps'
import type { Step } from './types'

describe('resolveRequestedStep', () => {
  it('keeps every real step as requested', () => {
    for (const step of [1, 2, 4, 5, 6] as Step[]) expect(resolveRequestedStep(step, 2)).toBe(step)
  })

  it('maps retired step 3: forward from step 2 means the next screen, from anywhere else step 2', () => {
    expect(resolveRequestedStep(3, 2)).toBe(nextStep(2))
    expect(resolveRequestedStep(3, 2)).toBe(4)
    expect(resolveRequestedStep(3, 1)).toBe(2)
    expect(resolveRequestedStep(3, 3)).toBe(2)
    expect(resolveRequestedStep(3, 4)).toBe(2)
    expect(resolveRequestedStep(3, 6)).toBe(2)
  })
})

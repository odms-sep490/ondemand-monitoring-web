import { describe, expect, it } from 'vitest'

import { createOrderPageMessages } from '../../pages/CreateOrder/CreateOrderPage.messages'
import { createDefaultForm } from './draftStorage'
import { buildStepValidity } from './stepValidity'
import { circleCoverageArea } from './coverageGeometry'

const messages = createOrderPageMessages.vi.validation
const center: [number, number] = [106.6912, 10.6402]
const readyForm = () => ({
  ...createDefaultForm(),
  description: 'Theo dõi mái',
  serviceId: 's',
  address: 'Test site',
  locationStatus: 'confirmed' as const,
  locationConfirmedAt: 'confirmed',
  coverageArea: circleCoverageArea(center, 100),
  coverageAreaShape: 'CIRCLE' as const,
  coverageAreaCenter: center,
  radiusM: 100,
})

describe('buildStepValidity', () => {
  it('makes step 2 (and 3) depend on the items, while step 1 does not', () => {
    const without = buildStepValidity(readyForm(), false, messages)
    const withItems = buildStepValidity(readyForm(), true, messages)
    expect(without[2]).toBe(false)
    expect(without[3]).toBe(false)
    expect(without[1]).toBe(withItems[1])
    expect(withItems[2]).toBe(true)
    expect(withItems[3]).toBe(true)
  })

  it('stays invalid when the form part of step 2 is invalid even with valid items', () => {
    const withoutService = buildStepValidity({ ...readyForm(), locationStatus: 'unconfirmed' }, true, messages)
    expect(withoutService[1]).toBe(true)
    expect(withoutService[2]).toBe(false)
  })
})

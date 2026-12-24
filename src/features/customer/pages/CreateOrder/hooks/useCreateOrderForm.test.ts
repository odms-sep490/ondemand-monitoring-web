import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { useCreateOrderForm } from './useCreateOrderForm'

describe('policy consent in restored order drafts', () => {
  it('keeps request data but requires renewed explicit agreement even when the stored policy reference is current', () => {
    const { result } = renderHook(() =>
      useCreateOrderForm({
        step: 6,
        form: {
          ...createDefaultForm(),
          address: 'Saved site',
          termsAccepted: true,
          policyConsent: {
            version: '2026-12-06',
            contentHash: 'a'.repeat(64),
            locale: 'vi',
          },
        },
        mapPoint: { x: 50, y: 50 },
      }),
    )
    expect(result.current.form.address).toBe('Saved site')
    expect(result.current.form.termsAccepted).toBe(false)
    expect(result.current.form.policyConsent).toBeUndefined()
  })
})

describe('restored draft step', () => {
  const restore = (flightPurpose: 'AREA_MONITORING' | '') =>
    renderHook(() =>
      useCreateOrderForm({
        step: 2,
        form: { ...createDefaultForm(), serviceId: 'svc-old', flightPurpose },
        mapPoint: { x: 50, y: 50 },
      }),
    ).result.current

  it('returns to the purpose step when a later-step draft has no purpose', () => {
    expect(restore('').step).toBe(1)
    expect(restore('AREA_MONITORING').step).toBe(2)
  })

  it('ignores the service saved in an older draft', () => {
    expect(restore('AREA_MONITORING').form.serviceId).toBe('')
  })
})

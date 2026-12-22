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
  const restore = (serviceId: string) =>
    renderHook(() =>
      useCreateOrderForm({
        step: 2,
        form: { ...createDefaultForm(), serviceId },
        mapPoint: { x: 50, y: 50 },
      }),
    ).result.current.step

  it('returns to the service step when a later-step draft has no service', () => {
    expect(restore('')).toBe(1)
    expect(restore('svc-1')).toBe(2)
  })
})

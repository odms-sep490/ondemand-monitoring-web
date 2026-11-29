import { describe, expect, it } from 'vitest'
import { reworkFlightStartAllowed, reworkMinimumStartInput, REWORK_PERMIT_LEAD_MS } from './reworkFlightSchedule'
const now = Date.parse('2026-11-29T12:00:00Z')
describe('permit lead time for both rework origins', () => {
  it('rejects less than 7 full days and accepts the exact boundary', () => {
    expect(reworkFlightStartAllowed(new Date(now + REWORK_PERMIT_LEAD_MS - 1).toISOString(), null, now)).toBe(false)
    expect(reworkFlightStartAllowed(new Date(now + REWORK_PERMIT_LEAD_MS).toISOString(), null, now)).toBe(true)
    expect(reworkFlightStartAllowed(null, null, now)).toBe(false)
    expect(reworkFlightStartAllowed('invalid', null, now)).toBe(false)
  })
  it('rechecks delayed finalization and preserves a persisted anchor when rescheduling', () => {
    const start = new Date(now + REWORK_PERMIT_LEAD_MS).toISOString()
    expect(reworkFlightStartAllowed(start, null, now + 1000)).toBe(false)
    expect(reworkFlightStartAllowed(start, new Date(now).toISOString(), now + 86400000)).toBe(true)
  })
  it('rounds the earliest input up to a selectable minute', () => {
    const min = reworkMinimumStartInput(null, now + 1000)
    expect(new Date(min).getTime()).toBe(now + REWORK_PERMIT_LEAD_MS + 60000)
  })
})

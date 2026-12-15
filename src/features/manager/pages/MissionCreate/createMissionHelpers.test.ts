import { expect, it } from 'vitest'
import type { OrderMissionBrief } from '../../types/orders'
import { forecastTimeFromBrief, scheduleFromBrief } from './createMissionHelpers'

const brief = (preferredTimeName: string) =>
  ({
    preferredDateFrom: '2026-12-15',
    preferredDateTo: '2026-12-18',
    preferredTimeName,
  }) as OrderMissionBrief

it("fills the flight with the customer's own start and end time", () => {
  expect(scheduleFromBrief(brief('21:00–23:59'))).toEqual({
    start: '2026-12-15T21:00',
    end: '2026-12-15T23:59',
  })
  expect(forecastTimeFromBrief(brief('21:00–23:59'))).toBe('21:00')
})

it('falls back to a one hour slot when there is no time window', () => {
  expect(scheduleFromBrief(brief(''))).toEqual({
    start: '2026-12-15T08:00',
    end: '2026-12-15T09:00',
  })
})

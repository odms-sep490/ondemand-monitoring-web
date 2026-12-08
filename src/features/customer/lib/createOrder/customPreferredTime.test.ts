import { describe, expect, it } from 'vitest'
import { customPreferredTimeOption, customPreferredTimeParts } from './customPreferredTime'

describe('custom preferred time', () => {
  it('uses the existing preferredTimeId to carry a valid range', () => {
    expect(customPreferredTimeParts('CUSTOM:09:15-10:45')).toEqual({ start: '09:15', end: '10:45' })
    expect(customPreferredTimeOption('CUSTOM:09:15-10:45')).toMatchObject({
      startTime: '09:15', endTime: '10:45',
    })
  })

  it('rejects incomplete, malformed, and reversed ranges', () => {
    expect(customPreferredTimeOption('CUSTOM:09:15-')).toBeUndefined()
    expect(customPreferredTimeOption('CUSTOM:25:00-26:00')).toBeUndefined()
    expect(customPreferredTimeOption('CUSTOM:10:45-09:15')).toBeUndefined()
  })
})

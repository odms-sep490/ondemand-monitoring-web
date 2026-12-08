import type { PreferredTimeOption } from '../../api/customerApi'

const CUSTOM_TIME = /^CUSTOM:([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/

export const isCustomPreferredTime = (id: string) => id.startsWith('CUSTOM:')

export function customPreferredTimeParts(id: string) {
  const [start = '', end = ''] = id.startsWith('CUSTOM:')
    ? id.slice(7).split('-', 2)
    : []
  return { start, end }
}

export function customPreferredTimeOption(id: string): PreferredTimeOption | undefined {
  const match = CUSTOM_TIME.exec(id)
  if (!match) return undefined
  const startTime = `${match[1]}:${match[2]}`
  const endTime = `${match[3]}:${match[4]}`
  if (endTime <= startTime) return undefined
  return { id, name: `${startTime}–${endTime}`, startTime, endTime }
}

/** "HH:mm–HH:mm" for an order's start/end; empty when either is missing. */
export const timeWindowLabel = (start?: string | null, end?: string | null) =>
  start && end ? `${start.slice(0, 5)}–${end.slice(0, 5)}` : ''

/** Picker value for an order's start/end; empty when either is missing. */
export const timeWindowId = (start?: string | null, end?: string | null) =>
  start && end ? `CUSTOM:${start.slice(0, 5)}-${end.slice(0, 5)}` : ''

export const suggestedTimeWindows = [
  { id: 'CUSTOM:07:00-11:00', code: 'MORNING', name: 'Morning', startTime: '07:00', endTime: '11:00' },
  { id: 'CUSTOM:13:00-17:00', code: 'AFTERNOON', name: 'Afternoon', startTime: '13:00', endTime: '17:00' },
  { id: 'CUSTOM:17:30-20:30', code: 'EVENING', name: 'Evening', startTime: '17:30', endTime: '20:30' },
  { id: 'CUSTOM:21:00-23:59', code: 'NIGHT', name: 'Night', startTime: '21:00', endTime: '23:59' },
]

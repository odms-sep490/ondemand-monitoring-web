import type { OrderMissionBrief } from '../../types/orders'
import type { WeatherForecast } from '../../../customer/api/customerApi'

export const DAY_MS = 86_400_000

export function isoDatePart(value?: string | null) {
  if (!value) return ''
  const match = value.match(/\d{4}-\d{2}-\d{2}/)
  return match?.[0] ?? ''
}

export function timePart(value?: string | null) {
  if (!value) return ''
  const match = value.match(/T(\d{2}):(\d{2})/)
  return match ? `${match[1]}:${match[2]}` : ''
}

/** The customer's "HH:mm–HH:mm" window, or null when the brief carries none. */
export function timeWindowFromBrief(brief: OrderMissionBrief) {
  const match = /(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/.exec(
    brief.preferredTimeName,
  )
  if (!match) return null
  return {
    start: `${match[1].padStart(2, '0')}:${match[2]}`,
    end: `${match[3].padStart(2, '0')}:${match[4]}`,
  }
}

export function forecastTimeFromBrief(brief: OrderMissionBrief) {
  const window = timeWindowFromBrief(brief)
  if (window) return window.start
  const fromTime = timePart(brief.preferredDateFrom)
  if (fromTime) return fromTime
  const normalized = brief.preferredTimeName.toLowerCase()
  if (normalized.includes('chiều') || normalized.includes('afternoon'))
    return '15:00'
  if (normalized.includes('tối') || normalized.includes('evening'))
    return '19:00'
  return '08:00'
}

export function formatDateLabel(iso: string) {
  return iso.split('-').reverse().join('/')
}

export function dateRangeFromBrief(brief: OrderMissionBrief) {
  const start =
    isoDatePart(brief.preferredDateFrom) || isoDatePart(brief.preferredDate)
  const end = isoDatePart(brief.preferredDateTo) || start
  if (!start) return []
  const startMs = Date.parse(`${start}T00:00:00Z`)
  const endMs = Date.parse(`${end}T00:00:00Z`)
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return [start]
  }
  const dates: string[] = []
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    dates.push(new Date(ms).toISOString().slice(0, 10))
  }
  return dates
}

/**
 * Flight start/end (datetime-local values) on the customer's first date, using
 * their window; without a window, one hour from the guessed start.
 */
export function scheduleFromBrief(brief: OrderMissionBrief) {
  const first = dateRangeFromBrief(brief)[0]
  if (!first) return null
  const start = new Date(`${first}T${forecastTimeFromBrief(brief)}`)
  if (Number.isNaN(start.getTime())) return null
  const window = timeWindowFromBrief(brief)
  return {
    start: toLocalInput(start),
    end: window
      ? `${first}T${window.end}`
      : toLocalInput(new Date(start.getTime() + 60 * 60 * 1000)),
  }
}

export function suitabilityTone(forecast?: WeatherForecast) {
  const suitability = forecast?.suitability ?? 'GOOD'
  if (suitability === 'POOR') return 'is-poor'
  if (suitability === 'CAUTION') return 'is-caution'
  return 'is-good'
}

export function pad2(n: number) {
  return String(n).padStart(2, '0')
}

export function toLocalInput(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function formatLocalInput(value: string) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function weatherMetric(value: number | undefined, suffix: string) {
  return value == null ? '–' : `${Math.round(value)}${suffix}`
}

export type RainOutlook =
  | 'unknown'
  | 'dry'
  | 'unlikely'
  | 'possible'
  | 'likely'
  | 'mixed'

/**
 * Plain-language reading of the rain figures. "mixed" covers a forecast that
 * reports rain (amount or weather code) while the probability is near zero.
 */
export function rainOutlook(forecast: {
  precipitationProbabilityPercent?: number
  precipitationMm?: number
  weatherCode?: number
}): RainOutlook {
  const chance = forecast.precipitationProbabilityPercent
  if (chance == null) return 'unknown'
  if (chance >= 60) return 'likely'
  if (chance >= 30) return 'possible'
  const showsRain =
    (forecast.precipitationMm ?? 0) > 0 || (forecast.weatherCode ?? 0) >= 51
  if (showsRain) return 'mixed'
  return chance < 10 ? 'dry' : 'unlikely'
}

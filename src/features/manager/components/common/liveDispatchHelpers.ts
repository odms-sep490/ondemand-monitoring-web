import { timeWindowLabel } from '../../../customer/lib/createOrder/customPreferredTime'
import { getLanguage } from '../../../../shared/i18n'
import { liveDispatchPageMessages } from './LiveDispatchPage.messages'
import type { AvailableOperator } from '../../../staff/api/operatorApi'

const localeNow = () => (getLanguage() === 'en' ? 'en-US' : 'vi-VN')

export function fmtDate(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(localeNow())
}

export function fmtDateTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(localeNow(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function missionStatusLabel(
  status: string,
  labels: (typeof liveDispatchPageMessages)['vi']['missionStatuses'],
) {
  return labels[status as keyof typeof labels] ?? status
}

export function requestedWindow(current: {
  orderPreferredDateFrom?: string | null
  orderPreferredDateTo?: string | null
  orderPreferredTimeStart?: string | null
  orderPreferredTimeEnd?: string | null
}) {
  const from = fmtDate(current.orderPreferredDateFrom)
  const to = fmtDate(current.orderPreferredDateTo)
  const dateText = from === to ? from : `${from} → ${to}`
  const timeLabel = timeWindowLabel(current.orderPreferredTimeStart, current.orderPreferredTimeEnd)
  return timeLabel ? `${dateText} · ${timeLabel}` : dateText
}

export function fmtRadius(value?: number | null) {
  if (value == null || Number.isNaN(value)) return '—'
  return `${Number.isInteger(value) ? value : value.toFixed(1)} m`
}

export function staffInitials(staff: AvailableOperator) {
  const source = staff.fullName || staff.email || '?'
  const parts = source.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2)
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

/** Contact line for a staff option; hides placeholder addresses such as "null@odms.vn". */
export function staffContact(staff: AvailableOperator) {
  const email = (staff.email ?? '').trim()
  return /^(null|undefined)?@/i.test(email) ? '' : email
}

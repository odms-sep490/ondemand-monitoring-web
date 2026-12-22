import { ApiError } from '../api/httpClient'
import { getLanguage } from '../i18n'
import { expandedAreaMessages } from './expandedArea.messages'

/** The server sends one error code for every variant; its message says which one applies. */
export function expandedAreaText(error: unknown): string {
  const raw = error instanceof Error ? error.message : ''
  const messages = expandedAreaMessages[getLanguage()]
  if (raw.includes('bị từ chối')) return messages.rejected
  if (raw.includes('chờ giấy phép')) return messages.permitPending
  return messages.blocked
}

export function isExpandedAreaText(message: string): boolean {
  const { blocked, permitPending, rejected } = expandedAreaMessages[getLanguage()]
  return [blocked, permitPending, rejected].includes(message)
}

export function isExpandedAreaError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'EXPANDED_AREA_NOT_REVIEWED'
}

/** Hash query that asks the Order page to show the area legal review. */
export const AREA_REVIEW_FOCUS = 'focus=area-review'

export function isAreaReviewFocus(hash: string): boolean {
  return (hash.split('?', 2)[1] ?? '').split('&').includes(AREA_REVIEW_FOCUS)
}

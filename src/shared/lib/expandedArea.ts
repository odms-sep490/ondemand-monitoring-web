import { ApiError } from '../api/httpClient'
import { getLanguage } from '../i18n'
import { expandedAreaMessages } from './expandedArea.messages'

export const expandedAreaText = () => expandedAreaMessages[getLanguage()].blocked

export function isExpandedAreaError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'EXPANDED_AREA_NOT_REVIEWED'
}

/** Hash query that asks the Order page to show the area legal review. */
export const AREA_REVIEW_FOCUS = 'focus=area-review'

export function isAreaReviewFocus(hash: string): boolean {
  return (hash.split('?', 2)[1] ?? '').split('&').includes(AREA_REVIEW_FOCUS)
}

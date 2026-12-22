/** Hash query that asks the Order page to show the area legal review. */
export const AREA_REVIEW_FOCUS = 'focus=area-review'

export function isAreaReviewFocus(hash: string): boolean {
  return (hash.split('?', 2)[1] ?? '').split('&').includes(AREA_REVIEW_FOCUS)
}

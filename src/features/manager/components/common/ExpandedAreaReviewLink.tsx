import { useI18n } from '../../../../shared/i18n'
import { AREA_REVIEW_FOCUS, expandedAreaText } from '../../../../shared/lib/expandedArea'
import { expandedAreaMessages } from '../../../../shared/lib/expandedArea.messages'
import { managerHref } from '../../routes'

/** Renders only beside the "expanded area not reviewed" message. */
export function ExpandedAreaReviewLink({ message, orderId }: { message: string; orderId: string }) {
  const { t } = useI18n(expandedAreaMessages)
  if (message !== expandedAreaText()) return null
  return <a href={`${managerHref({ screen: 'orderReview', orderId })}?${AREA_REVIEW_FOCUS}`}>{t.link}</a>
}

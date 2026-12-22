import { useI18n } from '../../../../shared/i18n'
import { AREA_REVIEW_FOCUS, isExpandedAreaText } from '../../../../shared/lib/expandedArea'
import { expandedAreaMessages } from '../../../../shared/lib/expandedArea.messages'
import { managerHref } from '../../routes'

/** Renders only beside the "expanded area not cleared" messages. */
export function ExpandedAreaReviewLink({ message, orderId }: { message: string; orderId: string }) {
  const { t } = useI18n(expandedAreaMessages)
  if (!isExpandedAreaText(message)) return null
  return <a href={`${managerHref({ screen: 'orderReview', orderId })}?${AREA_REVIEW_FOCUS}`}>{t.link}</a>
}

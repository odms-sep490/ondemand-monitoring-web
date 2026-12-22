import { useEffect, useRef } from 'react'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import { isAreaReviewFocus } from '../../../../../shared/lib/expandedArea'
import { managerSupplementaryApi } from '../../../../supplementary/api'
import type { OrderDetail } from '../../../types/orders'
import { orderReviewPageMessages } from '../OrderReviewPage.messages'
import { OrderAreaCheck } from './OrderAreaCheck'
import { expandedAreaReviewMessages } from './ExpandedAreaReviewSection.messages'

/** Legal review of the monitoring area after the Order has been approved. */
export function ExpandedAreaReviewSection({
  order,
  onReviewed,
}: {
  order: OrderDetail
  onReviewed: () => void
}) {
  const { t } = useI18n(expandedAreaReviewMessages)
  const { t: tp } = useI18n(orderReviewPageMessages)
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const focus = () => {
      if (isAreaReviewFocus(window.location.hash)) ref.current?.scrollIntoView?.({ block: 'start' })
    }
    focus()
    window.addEventListener('hashchange', focus)
    return () => window.removeEventListener('hashchange', focus)
  }, [])

  return (
    <section ref={ref} id="area-legal-review" aria-label={t.section}>
      {order.expansionReviewPending ? (
        <div className="odm-planning-notice" role="alert">
          <strong>{t.banner}</strong>
          <AreaChange orderId={order.id} />
        </div>
      ) : null}
      <OrderAreaCheck order={order} t={tp} onReviewSaved={onReviewed} />
    </section>
  )
}

/** Old and new size from the latest applied quote that expanded the area; silent when unavailable. */
function AreaChange({ orderId }: { orderId: string }) {
  const { t, locale } = useI18n(expandedAreaReviewMessages)
  const query = useApiQuery((signal) => managerSupplementaryApi.list(orderId, signal), [orderId])
  const expansion = (query.data ?? [])
    .filter((quote) => quote.applied && quote.areaExpansion)
    .sort((a, b) => b.number - a.number)[0]?.areaExpansion
  if (!expansion) return null
  const format = (value: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)
  return <p>{t.areaChange(format(expansion.previousAreaHa), format(expansion.areaHa))}</p>
}

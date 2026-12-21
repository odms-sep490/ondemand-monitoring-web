import { ReadOnlyScope } from './ReadOnlyScope'
import { useState } from 'react'
import { ManagerPricingPanel } from '../../../../finance/ManagerPricing'
import { ReviewStageActions } from './ReviewStageActions'
import type { OrderDetail } from '../../../types/orders'
import type { UseApiQueryState } from '../../../../../shared/hooks/useApiQuery'
import type { OrderReadiness } from '../../../types/readiness'
import type { ReviewStep } from '../reviewTypes'
import { useI18n } from '../../../../../shared/i18n'
import { reviewStagePricingMessages } from './ReviewStagePricing.messages'
import { ItemPricingSection } from './itemPricing/ItemPricingSection'

export function ReviewStagePricing({
  readOnly,
  order,
  handleApproved,
  readinessQuery,
  approveBlockedReason,
  goToStep,
}: {
  readOnly: boolean
  order: OrderDetail
  handleApproved: () => void
  readinessQuery: UseApiQueryState<OrderReadiness>
  approveBlockedReason: string | null
  goToStep: (step: ReviewStep) => void
}) {
  const { t } = useI18n(reviewStagePricingMessages)
  const [preparingContract, setPreparingContract] = useState(false)
  const [editRequest, setEditRequest] = useState(0)
  const [pricingReload, setPricingReload] = useState(0)
  const itemBased = Boolean(order.itemPricing)
  const orderClosed = order.status === 'CANCELLED' || order.status === 'REJECTED'
  const effectiveReadOnly = readOnly || orderClosed
  return (
    <div
      className="odm-or-review-stage odm-or-pricing-stage"
      aria-label={t.checklistAndQuote}
    >
      <ReadOnlyScope on={effectiveReadOnly}>
        {itemBased ? (
          <section className="odm-or-review-section">
            <ItemPricingSection
              order={order}
              readOnly={effectiveReadOnly}
              onPricingChanged={() => setPricingReload((value) => value + 1)}
            />
          </section>
        ) : null}
        <section className="odm-or-review-section">
          <ManagerPricingPanel
            itemBased={itemBased}
            reloadSignal={pricingReload}
            orderId={order.id}
            orderStatus={order.status}
            readOnly={effectiveReadOnly}
            onPreparationChange={setPreparingContract}
            editRequest={editRequest}
            onApproved={handleApproved}
            onChecklistReviewChanged={readinessQuery.reload}
            approveBlockedReason={approveBlockedReason}
          />
        </section>
      </ReadOnlyScope>
      <ReviewStageActions
        onBack={() => preparingContract ? setEditRequest((value) => value + 1) : goToStep(3)}
      />
    </div>
  )
}

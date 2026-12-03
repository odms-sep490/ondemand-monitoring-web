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
  const orderClosed = order.status === 'CANCELLED' || order.status === 'REJECTED'
  const effectiveReadOnly = readOnly || orderClosed
  return (
    <div
      className="odm-or-review-stage odm-or-pricing-stage"
      aria-label={t.checklistAndQuote}
    >
      <ReadOnlyScope on={effectiveReadOnly}>
        <section className="odm-or-review-section">
          <ManagerPricingPanel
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
        step={preparingContract ? 5 : 4}
        onBack={() => preparingContract ? setEditRequest((value) => value + 1) : goToStep(3)}
      />
    </div>
  )
}

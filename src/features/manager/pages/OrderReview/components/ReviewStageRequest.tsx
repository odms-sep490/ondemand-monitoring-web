import { OrderCustomerRequestDetails } from '../../../components/common/OrderCustomerRequestDetails'
import { ReviewStageActions } from './ReviewStageActions'
import { OrderLocationCard } from './OrderLocationCard'
import { orderReviewPageMessages } from '../OrderReviewPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import { reviewStageRequestMessages } from './ReviewStageRequest.messages'
import type { OrderDetail } from '../../../types/orders'
import type { ReviewStep } from '../reviewTypes'
import {
  ManagerObjectScopeCard,
  type ManagerScopeSnapshot,
} from './ManagerObjectScopeCard'

export function ReviewStageRequest({
  readOnly,
  canContinueHistory = false,
  order,
  scopeSnapshot = null,
  goToStep,
  startingReview,
  startReviewError,
}: {
  readOnly: boolean
  canContinueHistory?: boolean
  order: OrderDetail
  scopeSnapshot?: ManagerScopeSnapshot | null
  goToStep: (step: ReviewStep) => void | Promise<void>
  startingReview: boolean
  startReviewError: string | null
}) {
  const { t } = useI18n(orderReviewPageMessages)
  const { t: tr } = useI18n(reviewStageRequestMessages)
  return (
    <div className="odm-or-review-stage" aria-label={tr.orderInfo}>
      <div className="mgr-intake-location">
        <OrderLocationCard
          order={order}
          t={t}
          overview
          scopeSnapshot={scopeSnapshot}
        />
      </div>
      <div className="mgr-intake-request" style={{ display: 'grid', gap: 16 }}>
        {scopeSnapshot && (
          <ManagerObjectScopeCard scope={scopeSnapshot} mode="overview" />
        )}
        <OrderCustomerRequestDetails order={order} t={t} includeAttachments />
      </div>
      <ReviewStageActions
        onNext={() => void goToStep(2)}
        nextDisabled={startingReview || (readOnly && !canContinueHistory)}
        hint={readOnly ? null : startReviewError}
      />
    </div>
  )
}

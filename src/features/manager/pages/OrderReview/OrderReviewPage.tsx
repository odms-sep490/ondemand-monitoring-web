import { ShotChecklist, shotsApi } from '../../../media/shots'
import { ContractTemplateDownload } from '../../../contract/ContractTemplateDownload'
import { CancelledOrderContractPanel } from '../../../contract/CancelledOrderContractPanel'
import { OrderCancellationNotice } from '../../../contract/OrderCancellationNotice'
import { CancelledOrderRefundStatus } from './components/CancelledOrderRefundStatus'
import { useEffect, useRef, useState } from 'react'

import { ApiError, apiRequest } from '../../../../shared/api/httpClient'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../shared/i18n'
import { ordersApi } from '../../api/ordersApi'
import { readinessApi } from '../../api/readinessApi'
import { managerHref } from '../../routes'
import {
  OrderMissionPlanningSection,
  type PlanningWorkflowInfo,
} from './components/OrderMissionPlanningSection'
import {
  orderProgress,
  orderStageToReviewStep,
  type OrderStage,
} from '../../components/common/workflowModel'
import { orderReviewPageMessages } from './OrderReviewPage.messages'
import { orderPlanningMessages } from './orderPlanning.messages'
import '../../manager.css'
import './orderReview.scss'
import type { LegalReviewStatus } from '../../types/orders'
import { type ReviewStep } from './reviewTypes'
import { ReviewSkeleton } from './components/ReviewSkeleton'
import { AssignmentWizardView } from './components/AssignmentWizardView'
import { ReviewLoadError } from './components/ReviewLoadError'
import { ReviewTop } from './components/ReviewTop'
import { ReadonlyBanner } from './components/ReadonlyBanner'
import { ReviewStageRequest } from './components/ReviewStageRequest'
import { ReviewStageArea } from './components/ReviewStageArea'
import { ReviewStageReadiness } from './components/ReviewStageReadiness'
import { ReviewStagePricing } from './components/ReviewStagePricing'
import { ExpandedAreaReviewSection } from './components/ExpandedAreaReviewSection'
import { isAreaReviewFocus } from '../../../../shared/lib/expandedArea'
import { SupplementaryQuotesManager } from './components/itemPricing/SupplementaryQuotesManager'
import { ReviewLayout } from './components/ReviewLayout'
import { OrderIcon } from '../../components/common/OrderIcon'
import '../../components/layout/mgrLayout.css'

const REVIEW_STEP_STORAGE_PREFIX = 'odm.manager.order-review-step.'

function readRequestedReviewStep(): ReviewStep | null {
  try {
    const query = window.location.hash.split('?', 2)[1] ?? ''
    const step = new URLSearchParams(query).get('step')
    if (step === '1' || step === '2' || step === '3' || step === '4') {
      return Number(step) as ReviewStep
    }
  } catch {
    // Ignore malformed hash query parameters.
  }
  return null
}

function readSavedReviewStep(orderId: string): ReviewStep {
  try {
    const value = window.localStorage.getItem(
      `${REVIEW_STEP_STORAGE_PREFIX}${encodeURIComponent(orderId)}`,
    )
    if (value === '2' || value === '3' || value === '4') {
      return Number(value) as ReviewStep
    }
  } catch {
    // Keep the review page usable when browser storage is unavailable.
  }
  return 1
}

function saveReviewStep(orderId: string, step: ReviewStep) {
  try {
    window.localStorage.setItem(
      `${REVIEW_STEP_STORAGE_PREFIX}${encodeURIComponent(orderId)}`,
      String(step),
    )
  } catch {
    // The step still works in memory if browser storage is unavailable.
  }
}

function clearSavedReviewStep(orderId: string) {
  try {
    window.localStorage.removeItem(
      `${REVIEW_STEP_STORAGE_PREFIX}${encodeURIComponent(orderId)}`,
    )
  } catch {
    // Clearing saved UI state must not block order approval.
  }
}

function resolveCurrentReviewStep(
  savedStep: ReviewStep,
  order: {
    status: string
    legalReviewStatus?: LegalReviewStatus | null
    informationSubmittedAt?: string | null
  },
  readiness: {
    canApprove: boolean
    criteria: Array<{
      code: string
      type: string
      required: boolean
      result: string
      note?: string | null
    }>
  } | null,
): ReviewStep {
  if (order.status !== 'UNDER_REVIEW' && order.status !== 'NEEDS_INFO') {
    return savedStep
  }

  const areaDone =
    order.legalReviewStatus === 'APPROVED' ||
    order.legalReviewStatus === 'NOT_REQUIRED'

  // If the area review is not complete (or was reset after customer updated location),
  // keep or return the manager to step 2 instead of step 1 or an unreachable later step.
  if (!areaDone) {
    return 2
  }

  const manualRequired =
    readiness?.criteria.filter(
      (c) =>
        c.code !== 'CAPABILITY' &&
        c.code !== 'REQUESTED_SCOPE_FEASIBLE' &&
        c.type === 'MANUAL' &&
        c.required,
    ) ?? []
  const hasReadinessProgress =
    Boolean(order.informationSubmittedAt) ||
    manualRequired.some(
      (c) => c.result === 'PASS' || c.result === 'FAIL' || Boolean(c.note?.trim()),
    )
  const allReadinessPassed =
    readiness != null &&
    readiness.canApprove &&
    manualRequired.every((c) => c.result === 'PASS')

  // If a previously saved step 4 now has an unconfirmed/reopened readiness criterion,
  // return directly to step 3 so the manager can re-verify it.
  if (savedStep === 4 && readiness != null && !allReadinessPassed) {
    return 3
  }

  if (savedStep >= 2) {
    return savedStep
  }

  // No local saved step (e.g. another browser/session or cleared storage):
  // infer the furthest active review step from real server state.
  if (allReadinessPassed && hasReadinessProgress) {
    return 4
  }
  if (hasReadinessProgress) {
    return 3
  }
  return 2
}

export function OrderReviewPage({ orderId }: { orderId: string }) {
  const { t } = useI18n(orderReviewPageMessages)
  const { t: pm } = useI18n(orderPlanningMessages)
  const orderQuery = useApiQuery(
    (signal) => ordersApi.getOrder(orderId, signal),
    [orderId],
  )
  const readinessQuery = useApiQuery(
    (signal) => readinessApi.get(orderId, signal),
    [orderId],
  )

  const [navigateHome, setNavigateHome] = useState(false)
  const [assignStep, setAssignStep] = useState<6 | 7 | 8 | 9>(6)
  const [savedReviewStep, setReviewStepState] = useState<ReviewStep>(
    () => readRequestedReviewStep() ?? readSavedReviewStep(orderId),
  )
  const [previousReviewStep, setPreviousReviewStep] = useState<ReviewStep | null>(null)
  const updateReviewStep = (step: ReviewStep) => {
    setReviewStepState(step)
    saveReviewStep(orderId, step)
  }
  useEffect(() => {
    const applyHashStep = () => {
      const requested = readRequestedReviewStep()
      if (requested != null) {
        setReviewStepState(requested)
        saveReviewStep(orderId, requested)
        setViewStage(null)
        setPreviousReviewStep(null)
      }
    }
    applyHashStep()
    window.addEventListener('hashchange', applyHashStep)
    return () => window.removeEventListener('hashchange', applyHashStep)
  }, [orderId])
  // A blocked planning step links here: leave history and fetch the current review state.
  const reloadOrder = orderQuery.reload
  useEffect(() => {
    const showAreaReview = () => {
      if (!isAreaReviewFocus(window.location.hash)) return
      setViewStage(null)
      setPreviousReviewStep(null)
      reloadOrder()
    }
    window.addEventListener('hashchange', showAreaReview)
    return () => window.removeEventListener('hashchange', showAreaReview)
  }, [reloadOrder])
  const [startingReview, setStartingReview] = useState(false)
  const [startReviewError, setStartReviewError] = useState<string | null>(null)
  const [reviewStartedLocally, setReviewStartedLocally] = useState(false)
  const [areaReviewStatus, setAreaReviewStatus] =
    useState<LegalReviewStatus | null>(null)
  // A completed Order stage reopened read-only; null = the live (current) screen.
  const [viewStage, setViewStage] = useState<OrderStage | null>(null)
  const [planning, setPlanning] = useState<PlanningWorkflowInfo | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const [assigningMissionId, setAssigningMissionId] = useState<string | null>(
    null,
  )
  useEffect(() => {
    setAreaReviewStatus(orderQuery.data?.legalReviewStatus ?? null)
  }, [orderQuery.data])
  useEffect(() => {
    setReviewStartedLocally(false)
  }, [orderId])
  useEffect(() => {
    if (orderQuery.data?.status === 'UNDER_REVIEW') {
      setReviewStartedLocally(false)
    }
  }, [orderQuery.data?.status])

  if (navigateHome) {
    window.location.hash = managerHref({ screen: 'orderQueue' })
    return null
  }

  if (assigningMissionId && orderQuery.data)
    return (
      <AssignmentWizardView
        planning={planning}
        assigningMissionId={assigningMissionId}
        assignStep={assignStep}
        orderQuery={orderQuery}
        orderData={orderQuery.data}
        orderId={orderId}
        setAssignStep={setAssignStep}
        setAssigningMissionId={setAssigningMissionId}
      />
    )
  if (orderQuery.loading && !orderQuery.data) return <ReviewSkeleton orderId={orderId} t={t} />

  if (orderQuery.error) {
    const is409 =
      orderQuery.error instanceof ApiError && orderQuery.error.status === 409
    return <ReviewLoadError orderId={orderId} is409={is409} />
  }

  const orderData = orderQuery.data
  if (!orderData) return null
  const order =
    reviewStartedLocally && orderData.status === 'PENDING'
      ? { ...orderData, status: 'UNDER_REVIEW' as const }
      : orderData
  const readiness = readinessQuery.data
  const showExecutionPlan = ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(
    order.status,
  )
  const currentReviewStep: ReviewStep = resolveCurrentReviewStep(
    savedReviewStep,
    {
      ...order,
      legalReviewStatus: areaReviewStatus ?? order.legalReviewStatus,
    },
    readiness ?? null,
  )

  // Keep planning locked until the invoice and contract have been checked.
  const stepperProgress = orderProgress({
    status: order.status,
    depositPaid: planning?.depositPaid ?? false,
    reviewStep: currentReviewStep,
    planFinalized: planning?.isFinalized,
  })
  const reviewable = ['PENDING', 'UNDER_REVIEW'].includes(order.status)
  const viewingHistory = viewStage !== null || previousReviewStep !== null
  const canContinueHistory = (step: ReviewStep) =>
    viewingHistory && (showExecutionPlan || step <= currentReviewStep)
  const reviewStep = previousReviewStep ??
    (viewStage ? orderStageToReviewStep(viewStage) : null) ??
    currentReviewStep
  const readOnly = showExecutionPlan || !reviewable || viewingHistory
  const waitingForCustomerInfo = order.status === 'NEEDS_INFO'
  const reviewing = !showExecutionPlan || previousReviewStep !== null ||
    (viewStage !== null && viewStage !== 'deposit')
  const openStage = (stage: OrderStage) => {
    setPreviousReviewStep(null)
    if (stage === 'deposit') {
      setViewStage(stage)
      pageRef.current?.scrollIntoView?.({ block: 'start' })
      return
    }
    if (stage === 'planning') {
      setViewStage(null)
      pageRef.current?.scrollIntoView?.({ block: 'start' })
      return
    }
    const step = orderStageToReviewStep(stage)
    if (!step) return
    setViewStage(stage)
    pageRef.current?.scrollIntoView?.({ block: 'start' })
  }

  const goToStep = async (step: ReviewStep) => {
    if (viewingHistory) {
      if (!showExecutionPlan && step > currentReviewStep) return
      setViewStage(null)
      setPreviousReviewStep(!showExecutionPlan && step === currentReviewStep ? null : step)
      pageRef.current?.scrollIntoView?.({ block: 'start' })
      return
    }
    if (step < currentReviewStep) {
      setPreviousReviewStep(step)
      pageRef.current?.scrollIntoView?.({ block: 'start' })
      return
    }
    if (reviewStep === 1 && step === 2 && order.status === 'PENDING') {
      setStartingReview(true)
      setStartReviewError(null)
      try {
        await ordersApi.startReview(order.id)
        setReviewStartedLocally(true)
        orderQuery.reload()
      } catch (error) {
        setStartReviewError(
          error instanceof Error
            ? error.message
            : 'Không thể bắt đầu duyệt đơn.',
        )
        return
      } finally {
        setStartingReview(false)
      }
    }
    updateReviewStep(step)
    // Each step is a long page; start the next one from the top.
    pageRef.current?.scrollIntoView?.({ block: 'start' })
  }

  const handleApproved = () => {
    clearSavedReviewStep(order.id)
    // Approval enters Order planning. A legacy missionId must not skip checklist/finalization.
    orderQuery.reload()
    readinessQuery.reload()
  }

  // The backend enforces the same criteria; this only keeps the button honest.
  const approveBlockedReason =
    order.status === 'UNDER_REVIEW' && readiness && !readiness.canApprove
      ? pm.approveBlocked(readiness.blockingReasons.join('; '))
      : null
  const pendingRequired =
    readiness?.criteria.filter(
      (c) =>
        c.code !== 'CAPABILITY' &&
        c.code !== 'REQUESTED_SCOPE_FEASIBLE' &&
        c.type === 'MANUAL' &&
        c.required &&
        c.result === 'PENDING',
    ).length ?? 0

  return (
    <div className="odm-or odm-or-review-page mgr-view mgr-or" ref={pageRef}>
      <ReviewTop
        showExecutionPlan={showExecutionPlan}
        stepperProgress={stepperProgress}
        order={order}
        viewStage={viewStage}
        openStage={openStage}
        onHoursUpdated={orderQuery.reload}
        onCancelOrder={async (reason) => {
          await apiRequest(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
            method: 'POST',
            body: { reason },
          })
          orderQuery.reload()
        }}
      />
      {!showExecutionPlan && order.status !== 'CANCELLED' && order.status !== 'REJECTED' && (
        <ContractTemplateDownload key={order.id} orderId={order.id} />
      )}
      {order.status === 'CANCELLED' && (
        <>
          <OrderCancellationNotice
            orderId={order.id}
            note={order.cancellationNote}
          />
          <CancelledOrderRefundStatus key={order.id} orderId={order.id} />
          <CancelledOrderContractPanel
            orderId={order.id}
            onUpdated={orderQuery.reload}
          />
        </>
      )}
      {waitingForCustomerInfo ? (
        <div
          className="odm-or-customer-info-lock"
          role="status"
          aria-live="polite"
        >
          <span className="odm-or-customer-info-lock-icon" aria-hidden="true">
            <OrderIcon name="lock" size={18} />
          </span>
          <div>
            <strong>{t.customerInfoPendingTitle}</strong>
            <span>{t.customerInfoPendingBody}</span>
          </div>
        </div>
      ) : null}
      {!reviewing && (order.status === 'APPROVED' || order.status === 'IN_PROGRESS') &&
        (order.expansionReviewPending || order.expansionPermitPending || order.expansionRejected ||
          order.legalReviewStatus === 'PENDING_PERMIT') && (
          <ExpandedAreaReviewSection key={order.id} order={order} onReviewed={orderQuery.reload} />
        )}
      {/* The main quote is approved: extra work goes through supplementary quotes. */}
      {showExecutionPlan && order.itemPricing && <SupplementaryQuotesManager key={order.id} order={order} />}
      {showExecutionPlan && order.itemPricing && (
        <ShotChecklist key={`shots-${order.id}`} load={(signal) => shotsApi.forOrder(order.id, signal)} revision={order.id} />
      )}
      {showExecutionPlan && (
        // Stays mounted while history is open so unsaved planning drafts survive.
        <div hidden={reviewing}>
          <OrderMissionPlanningSection
            orderId={order.id}
            initialOrder={order}
            viewingDeposit={viewStage === 'deposit'}
            onAssignResources={setAssigningMissionId}
            onWorkflowInfo={setPlanning}
            onOrderUpdated={orderQuery.reload}
          />
        </div>
      )}
      {viewingHistory && order.status !== 'CANCELLED' && (
        <ReadonlyBanner onReturn={() => {
          setViewStage(null)
          setPreviousReviewStep(null)
          pageRef.current?.scrollIntoView?.({ block: 'start' })
        }} />
      )}
      {reviewing ? (
        <ReviewLayout
          order={order}
          wide={reviewStep !== 1}
          reviewStep={reviewStep}
        >
          {reviewing && reviewStep === 1 ? (
            <ReviewStageRequest
              readOnly={readOnly}
              canContinueHistory={canContinueHistory(2)}
              order={order}
              goToStep={goToStep}
              startingReview={startingReview}
              startReviewError={startReviewError}
            />
          ) : null}

          {reviewing && reviewStep === 2 ? (
            <ReviewStageArea
              readOnly={readOnly}
              canContinueHistory={canContinueHistory(3)}
              order={order}
              setAreaReviewStatus={setAreaReviewStatus}
              goToStep={goToStep}
              areaReviewStatus={areaReviewStatus}
            />
          ) : null}

          {reviewing && reviewStep === 3 ? (
            <ReviewStageReadiness
              readOnly={readOnly}
              canContinueHistory={canContinueHistory(4)}
              order={order}
              readinessQuery={readinessQuery}
              setNavigateHome={setNavigateHome}
              goToStep={goToStep}
              pendingRequired={pendingRequired}
            />
          ) : null}

          {reviewing && reviewStep === 4 ? (
            <ReviewStagePricing
              readOnly={readOnly}
              order={order}
              handleApproved={handleApproved}
              readinessQuery={readinessQuery}
              approveBlockedReason={approveBlockedReason}
              goToStep={goToStep}
            />
          ) : null}
        </ReviewLayout>
      ) : null}
    </div>
  )
}

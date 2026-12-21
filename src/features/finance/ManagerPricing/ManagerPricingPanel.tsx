import { Button, Modal } from 'antd'
import { QuoteContractPreparation } from '../../contract/QuoteContractPreparation'
import type { Quote } from '../types'
import { ChecklistGuidanceEditor } from './components/ChecklistGuidanceEditor'
import { guidanceMessages } from './guidance.messages'
import { needsGuidance } from './guidanceHelpers'
import { useEffect, useRef, useState } from 'react'

import { ApiError } from '../../../shared/api/httpClient'
import { useApiQuery } from '../../../shared/hooks/useApiQuery'
import { useToast } from '../../../shared/components/ui'
import { useI18n } from '../../../shared/i18n'
import { ordersApi } from '../../manager/api/ordersApi'
import { managerHref } from '../../manager/routes'
import { financeApi } from '../api'
import { pricingFeedbackMessages } from './pricingFeedback.messages'
import { pricingMessages } from './pricing.messages'
import type { ChecklistReviewStatus, PricingChecklistItem } from '../types'
import '../finance.css'
import {
  type Draft,
  emptyDraft,
  liveSystemPrice,
  initialManagerPrice,
  amount,
  approvedPrices,
  priceLimits,
  isOutsidePriceRange,
  isManagerPriced,
  errorMessage,
  MIN_REASON_LENGTH,
} from './pricingHelpers'
import { ChecklistReview } from './components/ChecklistReview'
import { QuoteSummary } from './components/QuoteSummary'
import { PricingLoading } from './components/PricingLoading'
import { PricingLoadError } from './components/PricingLoadError'

export function ManagerPricingPanel({
  orderId,
  orderStatus,
  readOnly = false,
  onApproved,
  onChecklistReviewChanged,
  onPreparationChange,
  editRequest = 0,
  approveBlockedReason,
  itemBased = false,
  reloadSignal = 0,
}: {
  orderId: string
  orderStatus?: string
  readOnly?: boolean
  onApproved?: () => void
  onChecklistReviewChanged?: () => void
  onPreparationChange?: (preparing: boolean) => void
  editRequest?: number
  /** Why approving is not allowed yet (approval criteria not met); null/undefined = allowed. */
  approveBlockedReason?: string | null
  /** Item-priced order: the checklist pricing UI is hidden; the item section is rendered by the caller. */
  itemBased?: boolean
  /** Bump to reload the quote after the item prices changed elsewhere. */
  reloadSignal?: number
}) {
  const query = useApiQuery(
    (signal) => financeApi.getPricingReview(orderId, signal),
    [orderId],
  )
  const { t: fb } = useI18n(pricingFeedbackMessages)
  const { t, lang } = useI18n(pricingMessages)
  const { t: g } = useI18n(guidanceMessages)
  const [guidanceItem, setGuidanceItem] = useState<PricingChecklistItem | null>(
    null,
  )
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectingOrder, setRejectingOrder] = useState(false)
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<
    'all' | 'pending' | 'reviewed' | 'additional'
  >('all')
  const [openNote, setOpenNote] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [approvalSucceeded, setApprovalSucceeded] = useState(false)
  const [preparedQuote, setPreparedQuote] = useState<Quote | null>(null)
  const [editingQuote, setEditingQuote] = useState(false)
  useEffect(() => {
    if (editRequest > 0) {
      setEditingQuote(true)
      setPreparedQuote(null)
    }
  }, [editRequest])
  useEffect(() => {
    if (reloadSignal > 0) {
      setApprovalSucceeded(false)
      setPreparedQuote(null)
      query.reload()
    }
  }, [reloadSignal, query.reload])
  const isClosedOrder = orderStatus === 'CANCELLED' || orderStatus === 'REJECTED'
  const isReadOnly = readOnly || isClosedOrder
  const activeQuote = preparedQuote ?? query.data?.currentQuote
  const preparingContract = Boolean(
    !isClosedOrder &&
    !editingQuote &&
    activeQuote &&
    ['DRAFT', 'APPROVED'].includes(activeQuote.status),
  )
  useEffect(() => {
    onPreparationChange?.(preparingContract)
  }, [onPreparationChange, preparingContract])
  const dirtyPriceIds = useRef(new Set<string>())
  const dirtyPriceReasonIds = useRef(new Set<string>())
  const initializedQuoteKey = useRef<string | null>(null)

  useEffect(() => {
    setApprovalSucceeded(false)
    setPreparedQuote(null)
    setEditingQuote(false)
    setGuidanceItem(null)
    dirtyPriceIds.current.clear()
    dirtyPriceReasonIds.current.clear()
    initializedQuoteKey.current = null
    setDraft(emptyDraft)
  }, [orderId])

  useEffect(() => {
    const quote = query.data?.currentQuote
    if (!query.data) return
    const quoteKey = quote
      ? `${quote.id}:${quote.pricingRevision ?? quote.version}`
      : `new:${orderId}`
    setDraft((state) => {
      const prices = { ...state.prices }
      const priceReasons = { ...state.priceReasons }
      for (const item of query.data!.checklistItems) {
        if (!dirtyPriceReasonIds.current.has(item.id)) {
          priceReasons[item.id] = item.managerPriceAdjustmentReason ?? ''
        }
        if (item.sourceType === 'SERVICE_TEMPLATE') continue
        if (dirtyPriceIds.current.has(item.id)) continue
        prices[item.id] = String(
          initialManagerPrice(
            item,
            liveSystemPrice(item, query.data!.systemCalculation?.items),
          ),
        )
      }
      const firstLoad = initializedQuoteKey.current !== quoteKey
      initializedQuoteKey.current = quoteKey
      if (!firstLoad) return { ...state, prices, priceReasons }
      return {
        ...state,
        packagePrice: String(
          quote?.packagePrice ??
            query.data!.systemCalculation?.systemCalculatedAmount ??
            query.data!.basePackagePrice,
        ),
        discountAmount: String(quote?.discountAmount ?? 0),
        adjustmentAmount: '0',
        managerNote: quote?.managerNote ?? '',
        adjustmentReason: quote?.adjustmentReason ?? '',
        adjustmentType: quote?.adjustmentType ?? 'CORRECTION',
        approvalNote: '',
        prices,
        priceReasons,
      }
    })
  }, [orderId, query.data])

  const pendingReviewCount = (query.data?.checklistItems ?? []).filter(
    (item) =>
      item.sourceType !== 'SERVICE_TEMPLATE' &&
      (!item.reviewStatus || item.reviewStatus === 'PENDING'),
  ).length
  const pendingCustomCount = (query.data?.checklistItems ?? []).filter(
    (item) =>
      (!item.reviewStatus || item.reviewStatus === 'PENDING') &&
      item.sourceType === 'CUSTOMER_CUSTOM',
  ).length
  const checklistCount = query.data?.checklistItems.length ?? 0
  const reviewedCount = checklistCount - pendingReviewCount
  const rejectedItems = (query.data?.checklistItems ?? []).filter(
    (item) => item.reviewStatus === 'REJECTED',
  )
  const reviewComplete = pendingReviewCount === 0
  const systemPrice =
    query.data?.systemCalculation?.systemCalculatedAmount ??
    amount(draft.packagePrice)
  // Until the draft prices are initialised an item is at its own starting price, i.e. not adjusted.
  const startingPrices = approvedPrices(
    query.data?.checklistItems ?? [],
    draft,
    query.data?.systemCalculation?.items,
  )
  const priceRange = (system: number) =>
    priceLimits(
      system,
      query.data?.managerMaxDiscountPercent,
      query.data?.managerMaxMarkupPercent,
    )
  const outOfRangeItems = (query.data?.checklistItems ?? []).filter((item) => {
    if (!isManagerPriced(item)) return false
    const system = liveSystemPrice(item, query.data?.systemCalculation?.items)
    const range = priceRange(system)
    const price = startingPrices[item.id]
    return isOutsidePriceRange(price, system, range)
  })
  const outOfRangeMissingReasonCount = outOfRangeItems.filter(
    (item) =>
      (
        draft.priceReasons[item.id] ??
        item.managerPriceAdjustmentReason ??
        ''
      ).trim().length < MIN_REASON_LENGTH,
  ).length
  const requiresGlobalAdjustmentReason =
    amount(draft.adjustmentAmount) !== 0 ||
    (query.data?.checklistItems ?? []).some((item) => {
      if (!isManagerPriced(item)) return false
      const system = liveSystemPrice(item, query.data?.systemCalculation?.items)
      const proposed = startingPrices[item.id]
      return (
        proposed !== system &&
        !isOutsidePriceRange(proposed, system, priceRange(system))
      )
    })
  const checklistAdjustment = (query.data?.checklistItems ?? [])
    .filter(isManagerPriced)
    .reduce(
      (sum, item) =>
        sum +
        startingPrices[item.id] -
        liveSystemPrice(item, query.data?.systemCalculation?.items),
      0,
    )
  const total = systemPrice + checklistAdjustment

  async function updateReview(
    item: PricingChecklistItem,
    status: ChecklistReviewStatus,
    managerNote = item.managerNote ?? '',
    duplicateOfItemId = status === 'DUPLICATE' ? item.duplicateOfItemId ?? null : null,
    force = false,
  ) {
    const note = managerNote.trim() || null
    if (
      accepted ||
      (!force && duplicateOfItemId === (item.duplicateOfItemId ?? null) &&
        status === item.reviewStatus &&
        note === (item.managerNote?.trim() || null))
    )
      return
    setError(null)
    try {
      await financeApi.reviewChecklist(orderId, item.id, {
        status,
        managerNote: note,
        ...(status === 'DUPLICATE' ? { duplicateOfItemId } : {}),
        expectedChecklistRevision: query.data?.checklistRevision ?? null,
      })
      toast.success(fb.reviewSaved)
      query.reload()
      onChecklistReviewChanged?.()
      return true
    } catch (cause) {
      setError(errorMessage(cause))
      toast.error(errorMessage(cause))
      return false
    }
  }

  /** The backend wants a meaningful reason (at least 10 characters) whenever the total differs from the system price. */
  function reasonProblem() {
    const adjusted = requiresGlobalAdjustmentReason
    const length = draft.adjustmentReason.trim().length
    if (!adjusted || length >= MIN_REASON_LENGTH) return null
    return length === 0
      ? t.reasonMissing
      : t.reasonTooShort(MIN_REASON_LENGTH, length)
  }

  const missingGuidance = (query.data?.checklistItems ?? []).filter(
    needsGuidance,
  )
  function openRejectOrderModal() {
    const defaultReason = rejectedItems
      .map((item) =>
        item.managerNote?.trim()
          ? `${item.content}: ${item.managerNote.trim()}`
          : item.content,
      )
      .join('; ')
    setRejectReason(defaultReason)
    setRejectModalOpen(true)
  }

  async function confirmRejectOrder() {
    const reason = rejectReason.trim()
    if (!reason || rejectingOrder) return
    setRejectingOrder(true)
    try {
      await ordersApi.submitApproval(orderId, {
        decision: 'REJECTED',
        reason,
      })
      toast.success(
        lang === 'en' ? 'Order rejected.' : 'Đã từ chối đơn hàng.',
      )
      setRejectModalOpen(false)
      window.location.hash = managerHref({ screen: 'orderQueue' })
    } catch (cause) {
      const msg = errorMessage(cause)
      setError(msg)
      toast.error(msg)
    } finally {
      setRejectingOrder(false)
    }
  }

  async function prepareQuote() {
    if (!query.data || busy) return
    if (missingGuidance.length) {
      setError(g.pending)
      return
    }
    const problem = reasonProblem()
    if (problem) {
      setMessage(null)
      setError(problem)
      return
    }
    if (outOfRangeMissingReasonCount > 0) {
      setMessage(null)
      setError(t.outOfRangeReasonMissing(outOfRangeMissingReasonCount))
      return
    }
    if (pendingCustomCount > 0) {
      setMessage(null)
      setError(t.pendingCustom(pendingCustomCount))
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const quote = await financeApi.saveDraft(orderId, {
        packagePrice: systemPrice,
        discountAmount: 0,
        adjustmentAmount: amount(draft.adjustmentAmount),
        managerNote: draft.managerNote.trim() || null,
        additionalUnitPrices: approvedPrices(
          query.data.checklistItems,
          draft,
          query.data.systemCalculation?.items,
        ),
        additionalUnitPriceReasons: Object.fromEntries(
          Object.entries(draft.priceReasons)
            .map(([id, reason]) => [id, reason.trim()] as const)
            .filter(([, reason]) => reason.length > 0),
        ),
        adjustmentReason: draft.adjustmentReason.trim() || null,
        adjustmentType: draft.adjustmentType,
        expectedPricingRevision:
          query.data.currentQuote?.pricingRevision ?? null,

        expectedPolicyVersion:
          query.data.systemCalculation?.policyVersion ?? null,
        expectedChecklistRevision: query.data.checklistRevision ?? null,
      })
      dirtyPriceIds.current.clear()
      dirtyPriceReasonIds.current.clear()
      setPreparedQuote(quote)
      setEditingQuote(false)
      query.reload()
    } catch (cause) {
      setError(errorMessage(cause))
      toast.error(errorMessage(cause))
      if (
        cause instanceof ApiError &&
        (cause.code === 'CHECKLIST_GUIDANCE_INCOMPLETE' ||
          cause.code === 'STALE_GUIDANCE_SNAPSHOT' ||
          cause.code === 'QUOTE_GUIDANCE_SNAPSHOT_STALE' ||
          cause.code === 'CHECKLIST_GUIDANCE_SNAPSHOT_STALE' ||
          cause.code === 'STALE_GUIDANCE_VERSION' ||
          cause.code === 'STALE_PRICING_POLICY' ||
          cause.code === 'STALE_PRICING_REVISION' ||
          cause.code === 'ORDER_CHECKLIST_REVISION_CONFLICT')
      ) {
        // Show the Manager the prices that now apply; typed prices would be judged against the old ones.
        dirtyPriceIds.current.clear()
        query.reload()
      }
    } finally {
      setBusy(false)
    }
  }

  if (query.loading && !query.data) return <PricingLoading />
  if (!query.data) return <PricingLoadError query={query} />
  const preparationQuote = preparedQuote ?? query.data.currentQuote
  if (
    !editingQuote &&
    preparationQuote &&
    ['DRAFT', 'APPROVED'].includes(preparationQuote.status)
  ) {
    return (
      <QuoteContractPreparation
        hideEditAction={Boolean(onPreparationChange)}
        key={preparationQuote.id}
        orderId={orderId}
        quote={preparationQuote}
        blockedReason={
          missingGuidance.length ? g.pending : approveBlockedReason
        }
        onEdit={() => {
          setEditingQuote(true)
          setPreparedQuote(null)
        }}
        onSent={() => {
          setPreparedQuote({ ...preparationQuote, status: 'APPROVED' })
          setApprovalSucceeded(true)
          setMessage(t.approveSuccess)
          toast.success(fb.quoteApproved)
          onApproved?.()
          query.reload()
        }}
      />
    )
  }
  const approved =
    approvalSucceeded || query.data.currentQuote?.status === 'APPROVED'
  const accepted = query.data.currentQuote?.status === 'ACCEPTED_BY_CUSTOMER'
  const additionalCount = query.data.checklistItems.filter(
    (item) => item.reviewStatus === 'ADDITIONAL',
  ).length
  const filterLabels = [
    { key: 'all', label: t.filterAll, count: checklistCount },
    { key: 'pending', label: t.filterPending, count: pendingReviewCount },
    { key: 'reviewed', label: t.filterReviewed, count: reviewedCount },
    { key: 'additional', label: t.filterAdditional, count: additionalCount },
  ] as const
  const visibleItems = query.data.checklistItems.filter((item) =>
    filter === 'pending'
      ? item.sourceType !== 'SERVICE_TEMPLATE' &&
        item.reviewStatus === 'PENDING'
      : filter === 'reviewed'
        ? item.reviewStatus !== 'PENDING'
        : filter === 'additional'
          ? item.reviewStatus === 'ADDITIONAL'
          : true,
  )

  return (
    <div
      className={`finance-workspace${itemBased ? ' finance-workspace--single' : ''}`}
    >
      {guidanceItem ? (
        <ChecklistGuidanceEditor
          key={`${orderId}:${guidanceItem.id}`}
          orderId={orderId}
          item={guidanceItem}
          checklistRevision={
            query.data.checklistRevision ?? guidanceItem.checklistRevision ?? 0
          }
          invalidatesQuote={Boolean(
            query.data.currentQuote &&
            ![
              'DRAFT',
              'SUPERSEDED',
              'EXPIRED',
              'REJECTED',
              'ACCEPTED_BY_CUSTOMER',
            ].includes(query.data.currentQuote.status),
          )}
          onClose={() => setGuidanceItem(null)}
          onSaved={() => {
            setGuidanceItem(null)
            setApprovalSucceeded(false)
            setMessage(null)
            query.reload()
            onChecklistReviewChanged?.()
          }}
        />
      ) : null}
      {itemBased ? null : (
      <ChecklistReview
        onEditGuidance={setGuidanceItem}
        reviewComplete={reviewComplete}
        reviewedCount={reviewedCount}
        checklistCount={checklistCount}
        filterLabels={filterLabels}
        filter={filter}
        setFilter={setFilter}
        visibleItems={visibleItems}
        accepted={accepted}
        updateReview={updateReview}
        draft={draft}
        setDraft={setDraft}
        dirtyPriceIds={dirtyPriceIds}
        dirtyPriceReasonIds={dirtyPriceReasonIds}
        priceRange={priceRange}
        openNote={openNote}
        setOpenNote={setOpenNote}
        data={query.data}
      />
      )}
      <div className="finance-sidebar">
        {rejectedItems.length > 0 && !accepted ? (
          <div className="odm-or-card finance-rejected-actions" role="status">
            <strong>
              {lang === 'en'
                ? `${rejectedItems.length} custom item(s) rejected`
                : `Đã từ chối ${rejectedItems.length} hạng mục bổ sung`}
            </strong>
            <p>
              {lang === 'en'
                ? 'Rejected items are excluded (0 VND). You can update the quote now or reject the entire order immediately.'
                : 'Hạng mục bị từ chối được tính 0 đ. Bạn có thể cập nhật báo giá ngay hoặc từ chối toàn bộ đơn hàng.'}
            </p>
            <div className="finance-rejected-actions-btns">
              <Button
                type="primary"
                loading={busy}
                onClick={() => void prepareQuote()}
              >
                {lang === 'en' ? 'Update quote' : 'Cập nhật báo giá'}
              </Button>
              <Button danger onClick={openRejectOrderModal}>
                {lang === 'en' ? 'Reject order' : 'Từ chối đơn hàng'}
              </Button>
            </div>
          </div>
        ) : null}
        {!accepted && missingGuidance.length ? (
          <div className="odm-or-card finance-guidance-missing" role="status">
            <p>{g.pending}</p>
            <ul>
              {missingGuidance.map((item) => (
                <li key={item.id}>
                  {item.canEditGuidance === true ? (
                    <Button type="link" onClick={() => setGuidanceItem(item)}>
                      {item.content}
                    </Button>
                  ) : (
                    <span>{item.content}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <QuoteSummary
          systemPrice={systemPrice}
          checklistAdjustment={checklistAdjustment}
          total={total}
          reviewComplete={reviewComplete}
          pendingReviewCount={pendingReviewCount}
          draft={draft}
          accepted={accepted}
          readOnly={isReadOnly}
          setDraft={setDraft}
          error={error}
          message={message}
          busy={busy}
          approved={approved}
          pendingCustomCount={pendingCustomCount}
          outOfRangeCount={outOfRangeMissingReasonCount}
          adjustmentReasonRequired={requiresGlobalAdjustmentReason}
          approveBlockedReason={
            missingGuidance.length ? g.pending : approveBlockedReason
          }
          approve={prepareQuote}
          data={query.data}
        />
      </div>

      <Modal
        open={rejectModalOpen}
        centered
        destroyOnHidden
        width={480}
        title={lang === 'en' ? 'Reject order' : 'Từ chối đơn hàng'}
        onCancel={() => setRejectModalOpen(false)}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button
              disabled={rejectingOrder}
              onClick={() => setRejectModalOpen(false)}
            >
              {lang === 'en' ? 'Cancel' : 'Hủy'}
            </Button>
            <Button
              type="primary"
              danger
              loading={rejectingOrder}
              disabled={!rejectReason.trim()}
              onClick={() => void confirmRejectOrder()}
            >
              {lang === 'en' ? 'Confirm reject order' : 'Xác nhận từ chối đơn'}
            </Button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ margin: 0, color: '#475569', fontSize: 13 }}>
            {lang === 'en'
              ? 'The order will move to REJECTED immediately and notify the customer with this reason.'
              : 'Đơn hàng sẽ chuyển sang trạng thái Từ chối ngay lập tức và thông báo lý do cho khách hàng.'}
          </p>
          <textarea
            rows={3}
            maxLength={1000}
            value={rejectReason}
            placeholder={
              lang === 'en'
                ? 'Enter reason for rejecting this order...'
                : 'Nhập lý do từ chối đơn hàng...'
            }
            onChange={(event) => setRejectReason(event.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '8px 10px',
              borderRadius: 9,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              lineHeight: 1.5,
            }}
          />
        </div>
      </Modal>
    </div>
  )
}

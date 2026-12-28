import { Button, Modal, Input, Select, Tag } from 'antd'
import { CopyOutlined, StopOutlined, InfoCircleOutlined } from '@ant-design/icons'
import './ChecklistReviewModal.css'
import './ChecklistReviewSummary.css'
import {
  ChecklistGuidance,
  hasChecklistGuidance,
} from '../../../../shared/components/ChecklistGuidance'
import { guidanceMessages } from '../guidance.messages'
import type { ChecklistReviewStatus } from '../../types'
import {
  statuses,
  liveSystemPrice,
  initialManagerPrice,
  isManagerPriced,
  amount,
  isOutsidePriceRange,
  MIN_REASON_LENGTH,
} from '../pricingHelpers'
import { formatVnd } from '../../../../shared/lib/formatVnd'
import { MoneyInput } from './MoneyInput'
import { PriceDifference } from './PriceDifference'
import type { PricingChecklistItem, PricingReview } from '../../types'
import type { Draft } from '../pricingHelpers'
import { useEffect, useState } from 'react'
import type { Dispatch, SetStateAction, RefObject } from 'react'
import { useI18n } from '../../../../shared/i18n'
import { pricingMessages } from '../pricing.messages'

export function ChecklistRow({
  item,
  onEditGuidance,
  data,
  accepted,
  updateReview,
  draft,
  setDraft,
  dirtyPriceIds,
  dirtyPriceReasonIds,
  priceRange,
  openNote,
  setOpenNote,
  hideObjectTag = false,
  minimal = false,
  rowIndex,
}: {
  item: PricingChecklistItem
  onEditGuidance: (item: PricingChecklistItem) => void
  data: PricingReview
  accepted: boolean
  updateReview: (
    item: PricingChecklistItem,
    status: ChecklistReviewStatus,
    managerNote?: string | undefined,
    duplicateOfItemId?: string | null,
  ) => Promise<void | boolean>
  draft: Draft
  setDraft: Dispatch<SetStateAction<Draft>>
  dirtyPriceIds: RefObject<Set<string>>
  dirtyPriceReasonIds: RefObject<Set<string>>
  priceRange: (system: number) => { min: number; max: number } | null
  openNote: string | null
  setOpenNote: Dispatch<SetStateAction<string | null>>
  hideObjectTag?: boolean
  minimal?: boolean
  rowIndex?: number
}) {
  const { t, lang } = useI18n(pricingMessages)
  const { t: g } = useI18n(guidanceMessages)
  const [reviewStatus, setReviewStatus] =
    useState<ChecklistReviewStatus | null>(null)
  const [reviewReason, setReviewReason] = useState('')
  const [originalId, setOriginalId] = useState<string | undefined>()
  const [savingReview, setSavingReview] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const excluded =
    item.reviewStatus === 'DUPLICATE' || item.reviewStatus === 'REJECTED'
  const originals = data.checklistItems.filter(
    (candidate) =>
      candidate.id !== item.id &&
      (candidate.reviewStatus === 'INCLUDED' ||
        candidate.reviewStatus === 'ADDITIONAL'),
  )
  const [managerNoteDraft, setManagerNoteDraft] = useState(item.managerNote ?? '')
  useEffect(() => {
    setManagerNoteDraft(item.managerNote ?? '')
  }, [item.id, item.managerNote])
  const statusDraft = item.reviewStatus
  const isCustom = item.sourceType === 'CUSTOMER_CUSTOM'
  const canComposeGuidance = item.sourceType !== 'SERVICE_TEMPLATE'
  const showPricingEditor = isManagerPriced(item)
  const showCustomDock = canComposeGuidance || showPricingEditor
  const noteOpen = openNote === item.id
  const pending = statusDraft === 'PENDING'
  const system = liveSystemPrice(item, data?.systemCalculation?.items)
  const initialPrice = initialManagerPrice(item, system)
  const range = priceRange(system)
  const proposed = amount(draft.prices[item.id] ?? String(initialPrice))
  const outsideRange = isOutsidePriceRange(proposed, system, range)
  const priceReason =
    draft.priceReasons[item.id] ?? item.managerPriceAdjustmentReason ?? ''
  const customerDesc = item.customerRequestDescription?.trim() || ''
  const customerOutputs = (item.customerExpectedOutputs ?? [])
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry !== customerDesc)
  const customerSummaryText =
    customerDesc || customerOutputs.join(' · ')
  const hasCustomerRequest = Boolean(customerDesc || customerOutputs.length > 0)
  const distinctOutputs = (item.expectedOutputs ?? [])
    .map((entry) => entry.trim())
    .filter(
      (entry) =>
        entry.length > 0 && entry !== (item.description?.trim() ?? ''),
    )
  const guidanceSections: Array<'description' | 'steps' | 'inputs' | 'outputs'> =
    distinctOutputs.length > 0
      ? ['description', 'steps', 'inputs', 'outputs']
      : ['description', 'steps', 'inputs']
  const guidanceHasExtraBeyondCustomer =
    isCustom ||
    (item.executionSteps?.length ?? 0) > 0 ||
    (item.inputRequirements?.length ?? 0) > 0 ||
    (Boolean(item.description?.trim()) &&
      item.description?.trim() !== customerDesc) ||
    distinctOutputs.some((entry) => !customerOutputs.includes(entry))
  const showGuidanceToggle =
    !excluded &&
    hasChecklistGuidance(item, guidanceSections) &&
    (!hasCustomerRequest || guidanceHasExtraBeyondCustomer)
  const hasManagerGuidance =
    hasChecklistGuidance(item, guidanceSections) &&
    (!hasCustomerRequest || guidanceHasExtraBeyondCustomer)
  const showGuidancePill =
    hasManagerGuidance || item.guidanceReady === false
  return (
    <div
      className={`finance-requirement is-${item.reviewStatus.toLowerCase()}${noteOpen ? ' is-note-open' : ''}${isCustom ? ' is-customer-custom' : ''}${minimal ? ' is-minimal-row' : ''}`}
    >
      <span className="finance-index">
        {String(rowIndex ?? data!.checklistItems.indexOf(item) + 1).padStart(
          2,
          '0',
        )}
      </span>
      <div className="finance-requirement-main">
        <div className="finance-req-title-row">
          {!hideObjectTag && item.objectName ? (
            <Tag color="geekblue" style={{ marginInlineEnd: 4 }}>
              {item.objectName}
            </Tag>
          ) : null}
          <strong>{item.content}</strong>
        </div>
        {(item.sourceType !== 'SERVICE_TEMPLATE' ||
          (item.requestedImageCount ?? 0) + (item.requestedVideoCount ?? 0) >
            0) ? (
          <div className="finance-req-meta-row">
            {item.sourceType !== 'SERVICE_TEMPLATE' ? (
              <span
                className={`finance-source-chip${item.sourceType === 'CUSTOMER_SELECTED' ? ' is-suggested' : ''}`}
              >
                {item.sourceType === 'CUSTOMER_SELECTED'
                  ? t.sourceSuggested
                  : t.sourceCustom}
              </span>
            ) : null}
            {(item.requestedImageCount ?? 0) + (item.requestedVideoCount ?? 0) >
            0 ? (
              <span className="finance-req-media-meta">
                {t.customerRequested(
                  item.requestedImageCount ?? 0,
                  item.requestedVideoCount ?? 0,
                )}
              </span>
            ) : null}
          </div>
        ) : null}
        {!excluded && hasCustomerRequest ? (
          <div className="finance-customer-request-wrap">
            {!requestOpen ? (
              <button
                type="button"
                className="finance-req-preview-btn"
                aria-expanded={false}
                onClick={() => setRequestOpen(true)}
              >
                <span className="finance-req-preview-label">
                  {t.customerRequestLabel}:
                </span>
                <span className="finance-req-preview-text">
                  {customerSummaryText}
                </span>
                <span className="finance-req-preview-action">
                  {t.requestDetailsShow} ▾
                </span>
              </button>
            ) : (
              <div className="finance-customer-request">
                <div className="finance-customer-request-head">
                  <span>{t.customerRequestLabel}</span>
                  <button
                    type="button"
                    className="finance-req-collapse-btn"
                    aria-expanded={true}
                    onClick={() => setRequestOpen(false)}
                  >
                    {t.requestDetailsHide} ▴
                  </button>
                </div>
                {customerDesc ? <p>{customerDesc}</p> : null}
                {customerOutputs.length > 0 ? (
                  <p className="is-expected">
                    <span>{t.customerExpectedLabel}:</span>{' '}
                    {customerOutputs.join(' · ')}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
        {excluded ? <div className={`finance-review-summary is-${item.reviewStatus.toLowerCase()}`}>
          <p className="finance-review-summary__label">{item.reviewStatus === 'DUPLICATE' ? t.statusDuplicate : t.reviewRejectionReason}</p>
          {item.reviewStatus === 'DUPLICATE' ? <p className="finance-review-summary__target">
            {t.reviewDuplicateOf(item.duplicateOfItemContent ?? t.reviewOriginalUnknown)}
          </p> : null}
          {item.managerNote || item.reviewStatus === 'REJECTED' ? <p className="finance-review-summary__reason">{item.managerNote || '—'}</p> : null}
          <div className="finance-review-summary__footer">
            <small>{t.reviewExcluded}</small>
            {!accepted ? <Button size="small" onClick={() => {
              setReviewReason(item.managerNote ?? '')
              setOriginalId(item.duplicateOfItemId ?? undefined)
              setReviewStatus(item.reviewStatus)
            }}>{t.reviewEdit}</Button> : null}
          </div>
        </div> : null}
      </div>
      {item.sourceType === 'SERVICE_TEMPLATE' ? (
        <div className="finance-zero">{t.includedInPackage}</div>
      ) : (
        <label className="finance-status-select">
          <span className="finance-classify-label">{t.classify}</span>
          <select
            value={statusDraft}
            disabled={accepted}
            onChange={(event) => {
              const status = event.target.value as ChecklistReviewStatus
              if (status === 'DUPLICATE' || status === 'REJECTED') {
                setReviewReason(item.managerNote ?? '')
                setOriginalId(item.duplicateOfItemId ?? undefined)
                setReviewStatus(status)
              } else void updateReview(item, status)
            }}
          >
            <option value="PENDING" disabled>
              {t.pending}
            </option>
            {statuses.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {!minimal || (!excluded && system > 0) ? (
        <div className="finance-system-price-col">
          <small className="finance-system-price">
            <span>{t.systemPriceInline}</span>
            <strong>{formatVnd(excluded ? 0 : system)}</strong>
          </small>
        </div>
      ) : null}
      {!minimal && item.sourceType !== 'SERVICE_TEMPLATE' ? (
        <span
          className={`finance-review-badge is-${item.reviewStatus.toLowerCase()}`}
        >
          {item.reviewStatus === 'PENDING'
            ? t.pending
            : showPricingEditor &&
                item.managerApprovedAmount == null &&
                item.managerQuotedPrice == null
              ? t.badgeAwaitingPrice
              : excluded
                ? item.reviewStatus === 'DUPLICATE'
                  ? t.statusDuplicate
                  : t.statusRejected
                : t.badgeReviewed}
        </span>
      ) : null}
      <button
        type="button"
        className="finance-chevron"
        aria-label={t.noteAria(item.content)}
        aria-expanded={noteOpen}
        onClick={() => setOpenNote(openNote === item.id ? null : item.id)}
      >
        <span aria-hidden="true">⌄</span>
      </button>
      {!excluded && showCustomDock ? (
        <div className="finance-custom-dock">
          {canComposeGuidance ? (
            <div
              className={`finance-guidance-status ${
                hasManagerGuidance && item.guidanceReady
                  ? 'is-ready'
                  : item.guidanceReady === false
                    ? 'is-draft'
                    : 'is-optional'
              }`}
            >
              {showGuidancePill ? (
                <span className="finance-guidance-pill" role="status">
                  <span className="finance-guidance-dot" aria-hidden="true" />
                  {item.guidanceReady ? g.ready : g.draft}
                </span>
              ) : null}
              {!accepted && item.canEditGuidance === true ? (
                <Button size="small" onClick={() => onEditGuidance(item)}>
                  {g.title}
                </Button>
              ) : item.canEditGuidance === false && showGuidancePill ? (
                <small title={g.blocked}>{g.blocked}</small>
              ) : null}
            </div>
          ) : null}
          {showPricingEditor ? (
            <div className="finance-item-price">
              <div className="finance-item-price-row">
                <MoneyInput
                  label={t.approvedPriceLabel}
                  compact={minimal}
                  value={draft.prices[item.id] ?? String(initialPrice)}
                  onChange={(value) =>
                    setDraft((state) => {
                      dirtyPriceIds.current.add(item.id)
                      const priceReasons = { ...state.priceReasons }
                      if ((state.prices[item.id] ?? String(system)) !== value) {
                        priceReasons[item.id] = ''
                        dirtyPriceReasonIds.current.add(item.id)
                      }
                      return {
                        ...state,
                        prices: { ...state.prices, [item.id]: value },
                        priceReasons,
                      }
                    })
                  }
                  disabled={accepted}
                />
                <div className="finance-item-price-meta">
                  <PriceDifference
                    system={system}
                    range={range}
                    proposed={proposed}
                  />
                </div>
              </div>
              {outsideRange ? (
                <label className="finance-price-range-reason">
                  <span>{t.priceRangeReasonLabel(MIN_REASON_LENGTH)}</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={priceReason}
                    disabled={accepted}
                    aria-invalid={priceReason.trim().length < MIN_REASON_LENGTH}
                    placeholder={t.priceRangeReasonPlaceholder}
                    onChange={(event) => {
                      dirtyPriceReasonIds.current.add(item.id)
                      setDraft((state) => ({
                        ...state,
                        priceReasons: {
                          ...state.priceReasons,
                          [item.id]: event.target.value,
                        },
                      }))
                    }}
                  />
                  <small>
                    {t.reasonCounter(
                      priceReason.trim().length,
                      MIN_REASON_LENGTH,
                    )}
                  </small>
                </label>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {showGuidanceToggle && (
        <div className="finance-requirement-guidance">
          <ChecklistGuidance
            guidance={item}
            sections={guidanceSections}
            summaryLabel={t.workDetails}
          />
        </div>
      )}
      {noteOpen ? (
        <div className="finance-note">
          {pending ? (
            <>
              <strong>{t.managerNote}</strong>
              <small>{item.managerNote || t.notePlaceholderPending}</small>
            </>
          ) : (
            <>
              <label htmlFor={`finance-note-${item.id}`}>
                {statusDraft === 'REJECTED' ? t.rejectionReason : t.managerNote}
              </label>
              <div className="finance-note-input-row">
                <input
                  id={`finance-note-${item.id}`}
                  value={managerNoteDraft}
                  disabled={accepted}
                  maxLength={1000}
                  placeholder={statusDraft === 'REJECTED' ? t.rejectionReason : t.notePlaceholderReason}
                  aria-invalid={statusDraft === 'REJECTED' && !managerNoteDraft.trim()}
                  onChange={(event) => setManagerNoteDraft(event.target.value)}
                  onBlur={() => {
                    if (statusDraft === 'REJECTED' && !managerNoteDraft.trim()) return
                    void updateReview(item, statusDraft, managerNoteDraft, item.duplicateOfItemId)
                  }}
                />
                {statusDraft === 'REJECTED' && !accepted ? (
                  <Button
                    type="primary"
                    size="small"
                    disabled={!managerNoteDraft.trim()}
                    onClick={() =>
                      void updateReview(item, statusDraft, managerNoteDraft, item.duplicateOfItemId)
                    }
                  >
                    {lang === 'en' ? 'Update' : 'Cập nhật'}
                  </Button>
                ) : null}
              </div>
              {statusDraft === 'REJECTED' && !managerNoteDraft.trim() ? (
                <small role="alert">{t.rejectionReasonRequired}</small>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      <Modal
        open={reviewStatus !== null}
        centered
        width={600}
        className="checklist-review-modal"
        title={
          <div className="checklist-review-modal__heading">
            <span className="checklist-review-modal__icon" aria-hidden="true">
              {reviewStatus === 'DUPLICATE' ? <CopyOutlined /> : <StopOutlined />}
            </span>
            <div>
              <span>{reviewStatus === 'DUPLICATE' ? t.statusDuplicate : t.statusRejected}</span>
              <p>{reviewStatus === 'DUPLICATE' ? t.reviewDuplicateIntro : t.reviewRejectedIntro}</p>
            </div>
          </div>
        }
        onCancel={() => {
          if (!savingReview) setReviewStatus(null)
        }}
        cancelText={t.reviewCancel}
        okText={t.reviewConfirm}
        confirmLoading={savingReview}
        okButtonProps={{
          disabled:
            reviewStatus === 'DUPLICATE' ? !originalId : !reviewReason.trim(),
        }}
        onOk={async () => {
          if (!reviewStatus) return
          setSavingReview(true)
          try {
            const saved = await updateReview(
              item,
              reviewStatus,
              reviewReason,
              reviewStatus === 'DUPLICATE' ? (originalId ?? null) : null,
            )
            if (saved !== false) setReviewStatus(null)
          } finally {
            setSavingReview(false)
          }
        }}
      >
        <div className="checklist-review-modal__body">
          <div className="checklist-review-modal__context">
            <span>{t.reviewCurrentRequest}</span>
            <strong>{item.content}</strong>
          </div>
          {reviewStatus === 'DUPLICATE' ? (
            <div className="checklist-review-modal__field">
              <label htmlFor={`review-original-${item.id}`}>
                {t.reviewOriginal}<span className="checklist-review-modal__required" aria-hidden="true"> *</span>
              </label>
              <Select
                id={`review-original-${item.id}`}
                aria-required="true"
                aria-describedby={`review-original-help-${item.id}`}
                value={originalId}
                placeholder={t.reviewSelectOriginal}
                onChange={setOriginalId}
                options={originals.map((original) => ({ value: original.id, label: original.content }))}
              />
              <p id={`review-original-help-${item.id}`} className="checklist-review-modal__hint">{t.reviewDuplicateHint}</p>
            </div>
          ) : null}
          <div className="checklist-review-modal__field">
            <div className="checklist-review-modal__label">
              <label htmlFor={`review-reason-${item.id}`}>
                {t.reviewReason}
                {reviewStatus === 'REJECTED' ? <span className="checklist-review-modal__required" aria-hidden="true"> *</span> : null}
              </label>
              {reviewStatus === 'DUPLICATE' ? <span>{t.reviewOptional}</span> : null}
            </div>
            <Input.TextArea
              id={`review-reason-${item.id}`}
              value={reviewReason}
              onChange={(event) => setReviewReason(event.target.value)}
              rows={3}
              maxLength={1000}
              aria-required={reviewStatus === 'REJECTED'}
              aria-describedby={`review-reason-help-${item.id}`}
              placeholder={reviewStatus === 'DUPLICATE' ? t.reviewDuplicateReasonPlaceholder : t.reviewRejectedReasonPlaceholder}
            />
            <div className="checklist-review-modal__meta">
              <span id={`review-reason-help-${item.id}`}>{t.reviewCustomerVisibility}</span>
              <span>{reviewReason.length} / 1000</span>
            </div>
          </div>
          <div className="checklist-review-modal__notice">
            <InfoCircleOutlined aria-hidden="true" />
            <span>{t.reviewExcluded}</span>
          </div>
        </div>
      </Modal>
    </div>
  )
}

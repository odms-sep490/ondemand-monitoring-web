import { Button } from 'antd'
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
}: {
  item: PricingChecklistItem
  onEditGuidance: (item: PricingChecklistItem) => void
  data: PricingReview
  accepted: boolean
  updateReview: (
    item: PricingChecklistItem,
    status: ChecklistReviewStatus,
    managerNote?: string | undefined,
  ) => Promise<void>
  draft: Draft
  setDraft: Dispatch<SetStateAction<Draft>>
  dirtyPriceIds: RefObject<Set<string>>
  dirtyPriceReasonIds: RefObject<Set<string>>
  priceRange: (system: number) => { min: number; max: number } | null
  openNote: string | null
  setOpenNote: Dispatch<SetStateAction<string | null>>
}) {
  const { t, lang } = useI18n(pricingMessages)
  const { t: g } = useI18n(guidanceMessages)
  const [statusDraft, setStatusDraft] = useState(item.reviewStatus)
  const [managerNoteDraft, setManagerNoteDraft] = useState(item.managerNote ?? '')
  useEffect(() => {
    setStatusDraft(item.reviewStatus)
    setManagerNoteDraft(item.managerNote ?? '')
  }, [item.id, item.reviewStatus, item.managerNote])
  const isCustom = item.sourceType === 'CUSTOMER_CUSTOM'
  const showPricingEditor = isManagerPriced(item)
  const showCustomDock = isCustom || showPricingEditor
  const noteOpen = openNote === item.id
  const pending = statusDraft === 'PENDING'
  const system = liveSystemPrice(item, data?.systemCalculation?.items)
  const initialPrice = initialManagerPrice(item, system)
  const range = priceRange(system)
  const proposed = amount(
    draft.prices[item.id] ?? String(initialPrice),
  )
  const outsideRange = isOutsidePriceRange(proposed, system, range)
  const priceReason =
    draft.priceReasons[item.id] ?? item.managerPriceAdjustmentReason ?? ''
  return (
    <div
      className={`finance-requirement is-${item.reviewStatus.toLowerCase()}${noteOpen ? ' is-note-open' : ''}${isCustom ? ' is-customer-custom' : ''}`}
    >
      <span className="finance-index">
        {String(data!.checklistItems.indexOf(item) + 1).padStart(2, '0')}
      </span>
      <div className="finance-requirement-main">
        <div className="finance-req-title-row">
          <strong>{item.content}</strong>
          {item.sourceType !== 'SERVICE_TEMPLATE' ? (
            <span className="finance-source-chip">{t.sourceCustom}</span>
          ) : null}
        </div>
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
              setStatusDraft(status)
              if (status === 'REJECTED' && !managerNoteDraft.trim()) {
                setOpenNote(item.id)
                return
              }
              void updateReview(item, status, managerNoteDraft)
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
      <div className="finance-system-price-col">
        <small className="finance-system-price">
          <span>{t.systemPriceInline}</span>
          <strong>{formatVnd(system)}</strong>
        </small>
      </div>
      {item.sourceType !== 'SERVICE_TEMPLATE' ? (
        <span
          className={`finance-review-badge is-${item.reviewStatus.toLowerCase()}`}
        >
          {item.reviewStatus === 'PENDING'
            ? t.pending
            : showPricingEditor &&
                item.managerApprovedAmount == null &&
                item.managerQuotedPrice == null
              ? t.badgeAwaitingPrice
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
      {showCustomDock ? (
        <div className="finance-custom-dock">
          {isCustom ? (
            <div
              className={`finance-guidance-status ${
                item.guidanceReady
                  ? 'is-ready'
                  : hasChecklistGuidance(item)
                    ? 'is-draft'
                    : 'is-missing'
              }`}
            >
              <span className="finance-guidance-pill" role="status">
                <span className="finance-guidance-dot" aria-hidden="true" />
                {item.guidanceReady
                  ? g.ready
                  : hasChecklistGuidance(item)
                    ? g.draft
                    : g.missing}
              </span>
              {!accepted && item.canEditGuidance === true ? (
                <Button size="small" onClick={() => onEditGuidance(item)}>
                  {g.title}
                </Button>
              ) : (
                <small title={g.blocked}>{g.blocked}</small>
              )}
            </div>
          ) : null}
          {showPricingEditor ? (
            <div className="finance-item-price">
              <div className="finance-item-price-row">
                <MoneyInput
                  label={t.approvedPriceLabel}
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
      {hasChecklistGuidance(item) && (
        <div className="finance-requirement-guidance">
          <ChecklistGuidance guidance={item} summaryLabel={t.workDetails} />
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
                    void updateReview(item, statusDraft, managerNoteDraft)
                  }}
                />
                {statusDraft === 'REJECTED' && !accepted ? (
                  <Button
                    type="primary"
                    size="small"
                    disabled={!managerNoteDraft.trim()}
                    onClick={() =>
                      void updateReview(item, statusDraft, managerNoteDraft)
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
    </div>
  )
}

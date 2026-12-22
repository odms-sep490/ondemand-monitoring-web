import { CloseOutlined } from '@ant-design/icons'
import type { OrderDetail, LegalReviewStatus } from '../../../types/orders'
import type { SavedAreaReview, AreaReviewChoice } from '../areaTypes'
import { useRef, useState } from 'react'
import { ordersApi } from '../../../api/ordersApi'
import { PENDING_PERMIT_OPTION, REVIEW_OPTIONS, UNSUITABLE_REASONS } from '../areaHelpers'
import { Button, useToast } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { managerFeedbackMessages } from '../../../feedback.messages'
import { areaReviewDialogMessages } from './AreaReviewDialog.messages'

const OTHER_REASON = '__other__'

export function AreaReviewDialog({
  order,
  initial,
  zoneCount,
  onClose,
  onSaved,
}: {
  order: OrderDetail
  initial: SavedAreaReview | null
  zoneCount: number
  onClose: () => void
  onSaved: (review: SavedAreaReview) => void
}) {
  const { t: fb } = useI18n(managerFeedbackMessages)
  const { t } = useI18n(areaReviewDialogMessages)
  const toast = useToast()
  const [status, setStatus] = useState<AreaReviewChoice | null>(
    initial?.status ?? null,
  )
  const options = order.expansionReviewPending
    ? [REVIEW_OPTIONS[0], PENDING_PERMIT_OPTION, ...REVIEW_OPTIONS.slice(1)]
    : REVIEW_OPTIONS
  const presetReasons = UNSUITABLE_REASONS.slice(0, -1)
  const savedReason = initial?.reason ?? ''
  const isCustomReason = Boolean(savedReason && !presetReasons.includes(savedReason))
  const [reason, setReason] = useState(isCustomReason ? OTHER_REASON : savedReason)
  const [otherReason, setOtherReason] = useState(
    isCustomReason && !['Lý do khác', 'Other reason'].includes(savedReason)
      ? savedReason
      : '',
  )
  const [note, setNote] = useState(initial?.note ?? '')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [error, setError] = useState('')
  const reasonRequired = status === 'REJECTED'

  async function save() {
    if (savingRef.current) return
    if (!status) return setError(t.chooseResult)
    if (reasonRequired && !reason.trim()) return setError(t.chooseReason)
    const resolvedReason = reasonRequired
      ? (reason === OTHER_REASON ? otherReason.trim() : reason.trim())
      : null
    if (reasonRequired && !resolvedReason) return setError(t.enterOtherReason)
    savingRef.current = true
    setSaving(true)
    setError('')
    try {
      const currentOrder = await ordersApi.getOrder(order.id)
      if (currentOrder.status === 'PENDING') {
        await ordersApi.startReview(order.id)
      }
      const savedStatus: LegalReviewStatus = status
      const result = await ordersApi.saveFlightAreaReview(order.id, {
        status: savedStatus,
        reason: resolvedReason,
        note: note.trim() || null,
      })
      toast.success(fb.areaReviewSaved)
      onSaved({
        status: result.legalReviewStatus ?? savedStatus,
        requestedScopeFeasible: result.requestedScopeFeasible ?? null,
        reason: result.flightAreaReviewReason ?? resolvedReason,
        note: result.flightAreaReviewNote ?? (note.trim() || null),
        reviewer: result.flightAreaReviewedByName ?? 'Manager',
        reviewedAt: result.flightAreaReviewedAt ?? new Date().toISOString(),
      })
    } catch (cause) {
      setError(cause instanceof Error && cause.message
        ? cause.message
        : t.saveFailed)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div
      className="odm-or-area-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="odm-or-area-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="area-review-title"
      >
        <header>
          <div>
            <h3 id="area-review-title">{t.title}</h3>
            <p>{t.subtitle}</p>
          </div>
          <button type="button" aria-label={t.close} onClick={onClose}>
            <CloseOutlined aria-hidden="true" />
          </button>
        </header>
        <div className="odm-or-area-modal-context">
          <b>{t.monitoringRequest}</b>
          <span>{t.zonesToCheck(zoneCount)}</span>
        </div>
        <div className="odm-or-area-review-options">
          {options.map((option) => (
            <label
              key={option.status}
              className={status === option.status ? 'is-selected' : ''}
            >
              <input
                type="radio"
                name="area-review"
                checked={status === option.status}
                onChange={() => {
                  setStatus(option.status)
                  setError('')
                }}
              />
              <span>
                <b>{option.label}</b>
                <small>{option.hint}</small>
              </span>
            </label>
          ))}
        </div>
        {reasonRequired ? (
          <label className="odm-or-area-field">
            {t.reason}
            <select
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            >
              <option value="">{t.selectReason}</option>
              {presetReasons.map((item) => (
                <option key={item}>{item}</option>
              ))}
              <option value={OTHER_REASON}>{t.otherReason}</option>
            </select>
          </label>
        ) : null}
        {reasonRequired && reason === OTHER_REASON && (
          <label className="odm-or-area-field">
            {t.otherReasonDetail}
            <textarea
              rows={2}
              maxLength={500}
              value={otherReason}
              onChange={(event) => {
                setOtherReason(event.target.value)
                setError('')
              }}
            />
          </label>
        )}
        <label className="odm-or-area-field">
          {t.managerNote}
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t.notePlaceholder}
          />
        </label>
        {error ? (
          <p className="odm-or-area-error" role="alert">
            {error}
          </p>
        ) : null}
        <footer>
          <Button type="button" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={saving}
            onClick={save}
          >
            {saving ? t.saving : t.confirm}
          </Button>
        </footer>
      </section>
    </div>
  )
}

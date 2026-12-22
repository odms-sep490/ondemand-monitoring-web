import { useEffect, useRef, useState } from 'react'

import { Button, useToast } from '../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import { isAreaReviewFocus } from '../../../../../shared/lib/expandedArea'
import { managerSupplementaryApi } from '../../../../supplementary/api'
import { ordersApi } from '../../../api/ordersApi'
import { usePlanningConfirmation } from '../../../components/common/usePlanningConfirmation'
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

  // A rejection wins: the server also keeps the review open when the review itself rejected the area.
  const banner = order.expansionRejected
    ? t.rejectedBanner
    : order.expansionReviewPending
      ? t.banner
      : order.expansionPermitPending
        ? t.permitBanner
        : null

  return (
    <section ref={ref} id="area-legal-review" aria-label={t.section}>
      {banner ? (
        <div className="odm-planning-notice" role="alert">
          <strong>{banner}</strong>
          <AreaChange orderId={order.id} />
        </div>
      ) : null}
      <OrderAreaCheck order={order} t={tp} onReviewSaved={onReviewed} />
      {order.legalReviewStatus === 'PENDING_PERMIT' && !order.expansionReviewPending ? (
        <PermitResolution orderId={order.id} onResolved={onReviewed} />
      ) : null}
    </section>
  )
}

function PermitResolution({ orderId, onResolved }: { orderId: string; onResolved: () => void }) {
  const { t } = useI18n(expandedAreaReviewMessages)
  const toast = useToast()
  const confirmation = usePlanningConfirmation()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function resolve(status: 'APPROVED' | 'REJECTED') {
    const approved = status === 'APPROVED'
    const accepted = await confirmation.confirm({
      title: approved ? t.confirmApproveTitle : t.confirmRejectTitle,
      body: approved ? t.confirmApproveBody : t.confirmRejectBody,
      action: approved ? t.permitApprove : t.permitReject,
      tone: approved ? 'warning' : 'danger',
    })
    if (!accepted) return
    setBusy(true)
    setError('')
    try {
      await ordersApi.resolveLegalReview(orderId, status, note.trim() || undefined)
      toast.success(t.saved)
      onResolved()
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t.failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="odm-planning-notice">
      <strong>{t.permitTitle}</strong>
      <label className="odm-or-area-field">
        {t.permitNote}
        <textarea rows={2} maxLength={500} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      </label>
      {error ? <p role="alert" className="odm-or-area-error">{error}</p> : null}
      <Button variant="primary" disabled={busy} onClick={() => void resolve('APPROVED')}>{t.permitApprove}</Button>
      <Button variant="danger" disabled={busy} onClick={() => void resolve('REJECTED')}>{t.permitReject}</Button>
      {confirmation.dialog}
    </div>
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

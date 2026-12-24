import { useEffect, useState } from 'react'

import { Button } from '../../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import { ApiError } from '../../../../../../shared/api/httpClient'
import { useItemPricingCatalog } from '../../../../../customer/pages/CreateOrder/hooks/useItemQuote'
import { isValidCoverageArea } from '../../../../../customer/lib/createOrder/coverageGeometry'
import type { CoverageAreaGeometry } from '../../../../../customer/lib/createOrder/types'
import { catalogForOrder } from '../../../../../customer/lib/orders/monitoringEdit'
import { subscribeNotificationRefresh } from '../../../../../notifications/notificationRealtime'
import { shouldRefreshOrder } from '../../../../../notifications/orderNotificationRefresh'
import { managerSupplementaryApi } from '../../../../../supplementary/api'
import { CONFLICT_CODE, supplementaryError } from '../../../../../supplementary/errors'
import {
  emptyExtraWork,
  extraWorkCount,
  isExtraWorkValid,
  toExtraWork,
  toSupplementaryWork,
} from '../../../../../supplementary/extraWork'
import { ExtraWorkFields } from '../../../../../supplementary/ExtraWorkFields'
import { PreviewPanel } from '../../../../../supplementary/PreviewPanel'
import { useSupplementaryPreview } from '../../../../../supplementary/useSupplementaryPreview'
import { QuoteCard } from '../../../../../supplementary/QuoteCard'
import { supplementaryMessages } from '../../../../../supplementary/supplementary.messages'
import {
  CHANGE_CATEGORIES,
  type ChangeCategory,
  type SupplementaryQuote,
  type SupplementaryQuoteRequest,
} from '../../../../../supplementary/types'
import type { OrderDetail } from '../../../../types/orders'

/** `new`, a draft's id, or nothing open. */
type Editing = string | null

/** Manager side of supplementary quotes: draft, complete customer requests, send and cancel. */
export function SupplementaryQuotesManager({ order }: { order: OrderDetail }) {
  const { t, lang } = useI18n(supplementaryMessages)
  const query = useApiQuery((signal) => managerSupplementaryApi.list(order.id, signal), [order.id])
  const [editing, setEditing] = useState<Editing>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reload = query.reload

  useEffect(
    () =>
      subscribeNotificationRefresh((notification, replay) => {
        if (!replay && shouldRefreshOrder(notification, order.id)) reload()
      }),
    [order.id, reload],
  )

  const open = !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(order.status)
  const quotes = query.data ?? []
  const itemNames = Object.fromEntries((order.monitoringItems ?? []).map((item) => [item.id, item.name ?? '']))
  const appliedTotal = quotes.filter((q) => q.applied).reduce((sum, q) => sum + q.total, 0)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      reload()
    } catch (cause) {
      setError(supplementaryError(cause, lang, t))
      if (cause instanceof ApiError && cause.code === CONFLICT_CODE) {
        setEditing(null)
        reload()
      }
    }
    setBusy(false)
    setCancelling(null)
  }

  const editor = (quote: SupplementaryQuote | null) => (
    <DraftForm
      order={order}
      quote={quote}
      busy={busy}
      onClose={() => setEditing(null)}
      onSubmit={(body) =>
        void run(async () => {
          if (quote) await managerSupplementaryApi.update(order.id, quote.id, body)
          else await managerSupplementaryApi.create(order.id, body)
          setEditing(null)
        })
      }
    />
  )

  return (
    <section className="odm-ip sup-stack" aria-label={t.title}>
      <header className="odm-ip-head">
        <div>
          <h3>{t.title}</h3>
          <p>{t.managerIntro} {t.priceRule}</p>
        </div>
      </header>
      {appliedTotal > 0 && (
        <p className="sup-total">
          <span>{t.total}</span> <strong>{formatVnd(appliedTotal)}</strong>
        </p>
      )}
      {error && <p className="odm-ip-alert" role="alert">{error}</p>}
      {query.loading && !query.data && <p role="status">{t.loading}</p>}
      {Boolean(query.error) && (
        <div role="alert">
          {t.loadError} <Button size="sm" onClick={reload}>{t.retry}</Button>
        </div>
      )}
      {query.data && quotes.length === 0 && <p className="sup-muted">{t.empty}</p>}
      {quotes.map((quote) =>
        editing === quote.id ? (
          <div key={quote.id}>{editor(quote)}</div>
        ) : (
          <QuoteCard key={quote.id} quote={quote} itemNames={itemNames} viewer="manager">
            {quote.status === 'DRAFT' && quote.createdByRole === 'CUSTOMER' && (
              <p className="odm-ip-note">{t.customerRequest}</p>
            )}
            {quote.status === 'DRAFT' && quote.items.length === 0 && !quote.areaExpansion && <p className="sup-muted">{t.needItems}</p>}
            {(quote.status === 'DRAFT' || quote.status === 'SENT' || quote.awaitingPayment) && (
              <div className="sup-actions">
                {quote.status === 'DRAFT' && open && (
                  <>
                    <Button disabled={busy || editing !== null} onClick={() => setEditing(quote.id)}>
                      {t.complete}
                    </Button>
                    <Button
                      variant="primary"
                      disabled={busy || editing !== null || (quote.items.length === 0 && !quote.areaExpansion)}
                      onClick={() => void run(() => managerSupplementaryApi.send(order.id, quote.id))}
                    >
                      {t.send}
                    </Button>
                  </>
                )}
                {cancelling === quote.id ? (
                  <>
                    <Button
                      disabled={busy}
                      onClick={() => void run(() => managerSupplementaryApi.cancel(order.id, quote.id))}
                    >
                      {t.cancelConfirm}
                    </Button>
                    <Button disabled={busy} onClick={() => setCancelling(null)}>{t.keep}</Button>
                  </>
                ) : (
                  <Button disabled={busy} onClick={() => setCancelling(quote.id)}>{t.cancelQuote}</Button>
                )}
              </div>
            )}
          </QuoteCard>
        ),
      )}
      {open &&
        (editing === 'new' ? (
          editor(null)
        ) : (
          <div>
            <Button variant="primary" disabled={busy || editing !== null} onClick={() => setEditing('new')}>
              {t.create}
            </Button>
          </div>
        ))}
    </section>
  )
}

function DraftForm({
  order,
  quote,
  busy,
  onSubmit,
  onClose,
}: {
  order: OrderDetail
  quote: SupplementaryQuote | null
  busy: boolean
  onSubmit: (body: SupplementaryQuoteRequest) => void
  onClose: () => void
}) {
  const { t } = useI18n(supplementaryMessages)
  const catalogQuery = useItemPricingCatalog()
  const catalog = catalogForOrder(catalogQuery.data ?? null, {
    monitoringItems: order.monitoringItems ?? [],
  })
  const [area] = useState(() => {
    const polygon = order.monitoringArea?.polygon as CoverageAreaGeometry | null | undefined
    return polygon && isValidCoverageArea(polygon) ? polygon : null
  })
  const [category, setCategory] = useState<ChangeCategory>(quote?.changeCategory ?? 'CUSTOMER_REQUEST')
  const [reason, setReason] = useState(quote?.reason ?? '')
  const [work, setWork] = useState(() =>
    quote ? toExtraWork(quote.items, quote.areaExpansion) : emptyExtraWork(),
  )
  const valid = isExtraWorkValid(work, area, catalog, true)
  const priceable = isExtraWorkValid(work, area, catalog, true, { requireDescriptions: false })
  const previewRequest =
    priceable && extraWorkCount(work) > 0 ? { changeCategory: category, ...toSupplementaryWork(work, true) } : null
  const preview = useSupplementaryPreview(previewRequest, (body, signal) =>
    managerSupplementaryApi.preview(order.id, body, signal),
  )

  return (
    <div className="sup-form">
      <label className="sup-field">
        <span>{t.categoryLabel}</span>
        <select value={category} disabled={busy} onChange={(e) => setCategory(e.target.value as ChangeCategory)}>
          {CHANGE_CATEGORIES.map((value) => (
            <option key={value} value={value}>{t.category[value]}</option>
          ))}
        </select>
      </label>
      <p className="sup-muted">{t.categoryHint}</p>
      <label className="sup-field">
        <span>{t.reason}</span>
        <textarea rows={3} maxLength={2000} required value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <ExtraWorkFields
        work={work}
        onChange={setWork}
        orderItems={order.monitoringItems ?? []}
        area={area}
        catalog={catalog}
        catalogLoading={catalogQuery.loading}
        catalogError={Boolean(catalogQuery.error)}
        catalogNotConfigured={catalogQuery.notConfigured}
        onReloadCatalog={catalogQuery.reload}
        withDifficulty
        disabled={busy}
      />
      <PreviewPanel
        preview={preview}
        request={previewRequest}
        viewer="manager"
        itemNames={Object.fromEntries((order.monitoringItems ?? []).map((item) => [item.id, item.name ?? '']))}
      />
      {!reason.trim() && <p className="sup-muted">{t.reasonRequired}</p>}
      {!valid && <p className="sup-muted" role="status">{t.incomplete}</p>}
      {extraWorkCount(work) === 0 && <p className="sup-muted">{t.needItems}</p>}
      <div className="sup-actions">
        <Button
          variant="primary"
          disabled={busy || !valid || !reason.trim()}
          onClick={() =>
            onSubmit({ reason: reason.trim(), changeCategory: category, ...toSupplementaryWork(work, true) })
          }
        >
          {t.saveDraft}
        </Button>
        <Button disabled={busy} onClick={onClose}>{t.close}</Button>
      </div>
    </div>
  )
}

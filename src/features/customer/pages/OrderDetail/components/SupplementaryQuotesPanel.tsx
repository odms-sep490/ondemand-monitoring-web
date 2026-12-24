import { Button, Modal } from 'antd'
import { useEffect, useState } from 'react'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import { formatVnd } from '../../../../../shared/lib/formatVnd'
import { useTestPaymentsEnabled } from '../../../../finance/useTestPayments'
import { subscribeNotificationRefresh } from '../../../../notifications/notificationRealtime'
import { shouldRefreshOrder } from '../../../../notifications/orderNotificationRefresh'
import { supplementaryApi } from '../../../../supplementary/api'
import { supplementaryError, CONFLICT_CODE } from '../../../../supplementary/errors'
import {
  emptyExtraWork,
  extraWorkCount,
  isExtraWorkValid,
  toSupplementaryWork,
} from '../../../../supplementary/extraWork'
import { ExtraWorkFields } from '../../../../supplementary/ExtraWorkFields'
import { PreviewPanel } from '../../../../supplementary/PreviewPanel'
import { useSupplementaryPreview } from '../../../../supplementary/useSupplementaryPreview'
import { QuoteCard } from '../../../../supplementary/QuoteCard'
import { supplementaryMessages } from '../../../../supplementary/supplementary.messages'
import type { SupplementaryQuote } from '../../../../supplementary/types'
import { ApiError } from '../../../../../shared/api/httpClient'
import { Card } from '../../../components/common/ui'
import { catalogForOrder, orderMonitoringArea } from '../../../lib/orders/monitoringEdit'
import type { OrderDetailView } from '../../../lib/orders/types'
import { useItemPricingCatalog } from '../../CreateOrder/hooks/useItemQuote'
import { CardTitle } from './CardTitle'

const CLOSED = new Set(['CANCELLED', 'REJECTED', 'COMPLETED'])

/** Extra work on an item-based order after its main quote was approved: request, review, accept and pay. */
export function SupplementaryQuotesPanel({ order, onChanged }: { order: OrderDetailView; onChanged: () => void }) {
  const { t, lang } = useI18n(supplementaryMessages)
  const query = useApiQuery((signal) => supplementaryApi.list(order.id, signal), [order.id])
  const [requesting, setRequesting] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const testPaymentsEnabled = useTestPaymentsEnabled()
  const [withdrawing, setWithdrawing] = useState<SupplementaryQuote | null>(null)
  const reload = query.reload

  useEffect(
    () =>
      subscribeNotificationRefresh((notification, replay) => {
        if (!replay && shouldRefreshOrder(notification, order.id)) reload()
      }),
    [order.id, reload],
  )

  const open = !CLOSED.has(order.status)
  const quotes = query.data ?? []
  const itemNames = Object.fromEntries((order.monitoringItems ?? []).map((item) => [item.id, item.name ?? '']))

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key)
    setError(null)
    setSent(false)
    try {
      await action()
    } catch (cause) {
      setError(supplementaryError(cause, lang, t))
      if (cause instanceof ApiError && cause.code === CONFLICT_CODE) reload()
    }
    setBusy(null)
  }

  const accept = (quote: SupplementaryQuote) =>
    run(quote.id, async () => {
      const result = await supplementaryApi.accept(order.id, quote.id)
      if (result.payment) {
        if (!result.payment.paymentUrl) {
          reload()
          setError(t.missingPaymentUrl)
          return
        }
        window.location.assign(result.payment.paymentUrl)
        return
      }
      reload()
      onChanged()
    })

  return (
    <Card title={<CardTitle icon="doc">{t.title}</CardTitle>}>
      <div className="sup-stack">
        <p className="sup-muted">{t.priceRule}</p>
        {Boolean(order.supplementaryTotal) && (
          <p className="sup-total">
            <span>{t.total}</span> <strong>{formatVnd(order.supplementaryTotal!)}</strong>
          </p>
        )}
        {sent && <p role="status" className="od-notice is-success">{t.requestSent}</p>}
        {error && <p role="alert" className="od-notice is-warning">{error}</p>}
        {query.loading && !query.data && <p role="status">{t.loading}</p>}
        {Boolean(query.error) && (
          <div role="alert">
            {t.loadError} <Button size="small" onClick={reload}>{t.retry}</Button>
          </div>
        )}
        {query.data && quotes.length === 0 && <p className="sup-muted">{t.empty}</p>}
        {quotes.map((quote) => (
          <QuoteCard key={quote.id} quote={quote} itemNames={itemNames} viewer="customer">
            {quote.status === 'SENT' && (
              <CustomerResponse
                busy={busy !== null}
                loading={busy === quote.id}
                canAccept={open}
                onAccept={() => void accept(quote)}
                onReject={(reason) =>
                  void run(quote.id, async () => {
                    await supplementaryApi.reject(order.id, quote.id, reason)
                    reload()
                  })
                }
              />
            )}
            {quote.status === 'ACCEPTED' && !quote.applied && !quote.awaitingPayment && (
              <div className="sup-actions">
                <Button danger disabled={busy !== null} onClick={() => setWithdrawing(quote)}>{t.withdraw}</Button>
              </div>
            )}
            {quote.awaitingPayment && (
              <div className="sup-actions">
                <strong>{t.awaitingPayment}</strong>
                <Button type="primary" loading={busy === quote.id} disabled={busy !== null} onClick={() => void accept(quote)}>
                  {t.payAgain}
                </Button>
                <Button danger disabled={busy !== null} onClick={() => setWithdrawing(quote)}>{t.withdraw}</Button>
                {testPaymentsEnabled && (
                  <Button
                    disabled={busy !== null}
                    onClick={() =>
                      void run(quote.id, async () => {
                        await supplementaryApi.testPayment(order.id, quote.id)
                        reload()
                        onChanged()
                      })
                    }
                  >
                    {t.testPay}
                  </Button>
                )}
              </div>
            )}
          </QuoteCard>
        ))}
        <Modal
          open={withdrawing !== null}
          title={t.withdrawTitle}
          okText={t.withdrawConfirm}
          cancelText={t.close}
          okButtonProps={{ danger: true, loading: busy !== null }}
          onCancel={() => setWithdrawing(null)}
          onOk={() => {
            const target = withdrawing!
            void run(target.id, async () => {
              await supplementaryApi.withdraw(order.id, target.id)
              reload()
              onChanged()
            }).then(() => setWithdrawing(null))
          }}
        >
          <p>{t.withdrawBody}</p>
        </Modal>
        {open &&
          (requesting ? (
            <RequestForm
              order={order}
              busy={busy === 'request'}
              onClose={() => setRequesting(false)}
              onSubmit={(body) =>
                void run('request', async () => {
                  await supplementaryApi.request(order.id, body)
                  setRequesting(false)
                  setSent(true)
                  reload()
                })
              }
            />
          ) : (
            <div>
              <Button type="primary" onClick={() => { setSent(false); setRequesting(true) }}>{t.requestOpen}</Button>
            </div>
          ))}
      </div>
    </Card>
  )
}

function CustomerResponse({
  busy,
  loading,
  canAccept,
  onAccept,
  onReject,
}: {
  busy: boolean
  loading: boolean
  canAccept: boolean
  onAccept: () => void
  onReject: (reason?: string) => void
}) {
  const { t } = useI18n(supplementaryMessages)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  if (rejecting)
    return (
      <div className="sup-stack">
        <label className="sup-field">
          <span>{t.rejectOptional}</span>
          <textarea rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="sup-actions">
          <Button danger loading={loading} disabled={busy} onClick={() => onReject(reason.trim() || undefined)}>
            {t.rejectConfirm}
          </Button>
          <Button disabled={busy} onClick={() => setRejecting(false)}>{t.close}</Button>
        </div>
      </div>
    )
  return (
    <div className="sup-actions">
      {canAccept && (
        <Button type="primary" loading={loading} disabled={busy} onClick={onAccept}>{t.accept}</Button>
      )}
      <Button danger disabled={busy} onClick={() => setRejecting(true)}>{t.reject}</Button>
    </div>
  )
}

function RequestForm({
  order,
  busy,
  onSubmit,
  onClose,
}: {
  order: OrderDetailView
  busy: boolean
  onSubmit: (body: Parameters<typeof supplementaryApi.request>[1]) => void
  onClose: () => void
}) {
  const { t } = useI18n(supplementaryMessages)
  const catalogQuery = useItemPricingCatalog()
  const catalog = catalogForOrder(catalogQuery.data ?? null, order)
  const [area] = useState(() => orderMonitoringArea(order))
  const [reason, setReason] = useState('')
  const [work, setWork] = useState(emptyExtraWork)
  const valid = isExtraWorkValid(work, area, catalog, false)
  const priceable = isExtraWorkValid(work, area, catalog, false, { requireDescriptions: false })
  const previewRequest =
    priceable && extraWorkCount(work) > 0
      ? { changeCategory: 'CUSTOMER_REQUEST' as const, ...toSupplementaryWork(work, false) }
      : null
  const preview = useSupplementaryPreview(previewRequest, (body, signal) =>
    supplementaryApi.preview(order.id, body, signal),
  )

  return (
    <div className="sup-form">
      <label className="sup-field">
        <span>{t.requestReason}</span>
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
        disabled={busy}
      />
      <PreviewPanel
        preview={preview}
        request={previewRequest}
        viewer="customer"
        itemNames={Object.fromEntries((order.monitoringItems ?? []).map((item) => [item.id, item.name ?? '']))}
      />
      {!reason.trim() && <p className="sup-muted">{t.reasonRequired}</p>}
      {!valid && <p className="sup-muted" role="status">{t.incomplete}</p>}
      <div className="sup-actions">
        <Button
          type="primary"
          loading={busy}
          disabled={busy || !valid || !reason.trim()}
          onClick={() =>
            onSubmit({
              reason: reason.trim(),
              changeCategory: 'CUSTOMER_REQUEST',
              ...toSupplementaryWork(work, false),
            })
          }
        >
          {t.requestSubmit}
        </Button>
        <Button disabled={busy} onClick={onClose}>{t.close}</Button>
      </div>
    </div>
  )
}

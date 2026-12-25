import { Alert, Button } from 'antd'
import { useState } from 'react'

import { useI18n } from '../../../shared/i18n'
import { formatVnd } from '../../../shared/lib/formatVnd'
import { financeApi } from '../api'
import type { Quote } from '../types'
import { errorMessage } from './pricingHelpers'
import { quoteSendMessages } from './QuoteSendPanel.messages'
import './QuoteSendPanel.css'

/** A saved quote waiting to be sent: no contract step any more, the Manager sends it directly. */
export function QuoteSendPanel({
  orderId,
  quote,
  blockedReason,
  onSent,
  onEdit,
  hideEditAction = false,
}: {
  orderId: string
  quote: Quote
  blockedReason?: string | null
  onSent: () => void
  onEdit: () => void
  hideEditAction?: boolean
}) {
  const { t } = useI18n(quoteSendMessages)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const sent = quote.status === 'APPROVED'

  async function send() {
    if (busy || sent || blockedReason) return
    setBusy(true)
    setError(null)
    try {
      await financeApi.approveQuote(orderId, quote.id)
      onSent()
    } catch (cause) {
      setError(cause)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="quote-send-panel" aria-label={t.title}>
      <header className="quote-send-panel__head">
        <h2>{t.title}</h2>
        {quote.totalAmount != null ? <strong>{formatVnd(quote.totalAmount)}</strong> : null}
      </header>
      {blockedReason && <Alert type="warning" showIcon message={blockedReason} />}
      {error != null && <Alert type="error" showIcon message={errorMessage(error)} />}
      <footer>
        <p role="status">
          {sent ? t.sent : t.ready}
        </p>
        <div className="quote-send-panel__buttons">
          {!hideEditAction && (
            <Button disabled={busy} onClick={onEdit}>
              {t.edit}
            </Button>
          )}
          {!sent && (
            <Button
              type="primary"
              disabled={busy || Boolean(blockedReason)}
              loading={busy}
              onClick={() => void send()}
            >
              {busy ? t.sending : t.send}
            </Button>
          )}
        </div>
      </footer>
    </section>
  )
}

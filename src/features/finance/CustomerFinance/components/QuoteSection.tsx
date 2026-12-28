import { useState, type ReactNode } from 'react'
import { QuoteGuidance } from './QuoteGuidance'
import { Alert, Button } from 'antd'
import { isFinanceCancelled } from '../customerFinanceHelpers'
import { useI18n } from '../../../../shared/i18n'
import { customerFinanceSectionsMessages } from '../CustomerFinanceSections.messages'
import { QuoteLines } from './QuoteLines'
import { Summary } from './Summary'
import { DeadlineCountdown } from './DeadlineCountdown'
import type { CustomerQuote, Invoice } from '../../types'
import { formatVnd } from '../../../../shared/lib/formatVnd'
import { OrderIcon } from '../../../manager/components/common/OrderIcon'

export function QuoteSection({
  quote,
  legalReady,
  legalStatus,
  invoice,
  busy,
  accept,
  refreshExpired,
  paymentContent,
  paymentSummaryContent,
}: {
  quote: CustomerQuote
  legalReady: boolean
  legalStatus:
    | 'NOT_REVIEWED'
    | 'NOT_REQUIRED'
    | 'PENDING_PERMIT'
    | 'APPROVED'
    | 'REJECTED'
    | undefined
  invoice: Invoice | null
  busy: boolean
  accept: () => Promise<void>
  refreshExpired?: () => void
  paymentContent?: ReactNode
  paymentSummaryContent?: ReactNode
}) {
  const { t, locale } = useI18n(customerFinanceSectionsMessages)
  const cancelled = isFinanceCancelled(invoice, quote)
  const acceptancePending = !cancelled && quote.status === 'APPROVED'
  const [expiredDeadlineKey, setExpiredDeadlineKey] = useState<string | null>(
    null,
  )
  const deadlineKey = `${quote.id}:${quote.version}:${quote.expiresAt ?? ''}`
  const approvedAt = quote.approvedAt
    ? Date.parse(quote.approvedAt)
    : Number.NaN
  const expiresAt = quote.expiresAt ? Date.parse(quote.expiresAt) : Number.NaN
  const hasValidExpiry = Number.isFinite(expiresAt)
  const deadlineReached = hasValidExpiry && expiresAt <= Date.now()
  const expired =
    quote.status === 'EXPIRED' ||
    (acceptancePending &&
      (deadlineReached || expiredDeadlineKey === deadlineKey))
  const boqChecklistIds = new Set(
    quote.items
      .filter((item) => item.type !== 'ADJUSTMENT' && Boolean(item.orderChecklistItemId))
      .map((item) => item.orderChecklistItemId as string),
  )
  const boqObjectKeys = new Set(
    quote.items
      .filter((item) => Boolean(item.objectId || item.objectName))
      .map((item) => item.objectId || item.objectName || ''),
  )
  const hasItemizedBoq = quote.items.some(
    (item) =>
      Boolean(item.objectName) ||
      (Boolean(item.orderChecklistItemId) && item.type !== 'ADDITIONAL'),
  )
  const part1Amount = quote.items
    .filter((item) => item.type !== 'ADJUSTMENT' && Boolean(item.orderChecklistItemId))
    .reduce((total, item) => total + item.amount, 0)
  const part2Amount = quote.finalOrderAmount - part1Amount

  return (
    <div className="customer-quote-body">
      <div className="customer-quote-layout">
        <div className="customer-quote-main">
          <section
            className="customer-quote-services customer-quote-boq-sheet"
            aria-label={t.serviceColumn}
          >
            <div className="customer-quote-boq-docbar">
              <div className="customer-quote-boq-doc-title">
                <span className="customer-quote-boq-doc-icon" aria-hidden="true">
                  <OrderIcon name="doc" size={18} />
                </span>
                <div>
                  <strong>{t.boqTitle}</strong>
                  <p>{t.boqSubtitle}</p>
                </div>
              </div>
              {boqChecklistIds.size > 0 ? (
                <div className="customer-quote-boq-doc-stats">
                  {boqObjectKeys.size > 0 ? (
                    <span>{t.boqObjectUnitLabel(boqObjectKeys.size)}</span>
                  ) : null}
                  <span>{t.boqItemUnitLabel(boqChecklistIds.size)}</span>
                </div>
              ) : null}
            </div>
            <div className="customer-quote-table-head customer-quote-boq-head" aria-hidden="true">
              <span className="customer-quote-boq-stt">{t.boqNoCol}</span>
              <span>{t.boqDescCol}</span>
              <span className="customer-quote-boq-qty">{t.boqQtyCol}</span>
              <span className="customer-quote-boq-unit">{t.boqUnitPriceCol}</span>
              <span className="customer-quote-boq-amount">{t.priceColumn}</span>
            </div>
            <QuoteLines items={quote.items} />
            {quote.items.length > 0 ? (
              <div className="customer-quote-boq-footer">
                <span>{t.boqSheetTotal}</span>
                <strong>{formatVnd(quote.finalOrderAmount)}</strong>
              </div>
            ) : null}
          </section>
          <QuoteGuidance quote={quote} />
          <div className="customer-quote-financial-summary">
            <section
              className="customer-quote-summary-section"
              aria-label={t.summaryLabel}
            >
              <h3>
                <OrderIcon name="stack" size={19} />
                {t.summaryLabel}
              </h3>
              <dl className="finance-summary customer-summary">
                <Summary
                  label={hasItemizedBoq ? t.boqPart1Summary : t.estimated}
                  value={hasItemizedBoq ? part1Amount : quote.estimatedBaseAmount}
                />
                <Summary
                  label={hasItemizedBoq ? t.boqPart2Summary : t.additional}
                  value={
                    hasItemizedBoq
                      ? part2Amount
                      : quote.approvedAdditionalServiceAmount
                  }
                />
                <Summary
                  label={t.orderTotal}
                  value={quote.finalOrderAmount}
                  total
                />
              </dl>
            </section>
            {paymentSummaryContent ? (
              <div className="customer-quote-payment-summary">
                {paymentSummaryContent}
              </div>
            ) : null}
          </div>
        </div>

        <aside className="customer-quote-actions" aria-label={t.actionsLabel}>
          {cancelled ? <Alert type="info" showIcon message={t.orderCancelled} description={t.cancelledQuoteBody} /> : <>
          {quote.expiresAt &&
          hasValidExpiry &&
          (acceptancePending || quote.status === 'EXPIRED') ? (
            <DeadlineCountdown
              expired={expired}
              label={expired ? t.quoteExpired : t.quoteExpiresLabel}
              deadline={quote.expiresAt}
              startAt={Number.isFinite(approvedAt) ? quote.approvedAt : null}
              deadlineLabel={t.quoteDeadlineAt(
                new Date(quote.expiresAt).toLocaleString(locale, {
                  dateStyle: 'short',
                  timeStyle: 'medium',
                }),
              )}
              dayLabel={t.dayUnit}
              hourLabel={t.hourUnit}
              minuteLabel={t.minuteUnit}
              secondLabel={t.secondUnit}
              clockLabel={t.clockLabel}
              onExpire={
                acceptancePending
                  ? () => {
                      setExpiredDeadlineKey(deadlineKey)
                      refreshExpired?.()
                    }
                  : undefined
              }
            />
          ) : null}

          {quote.status === 'ACCEPTED_BY_CUSTOMER' ? (
            <div className="customer-quote-state is-accepted">
              <strong>
                <OrderIcon name="check" size={16} />
                {t.quoteAccepted}
              </strong>
              {quote.acceptedAt ? (
                <span>
                  {t.acceptedAt(
                    new Date(quote.acceptedAt).toLocaleString(locale, {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }),
                  )}
                </span>
              ) : null}
            </div>
          ) : null}
          {acceptancePending && !hasValidExpiry ? (
            <div className="customer-quote-state">
              <strong>{t.noQuoteDeadline}</strong>
            </div>
          ) : null}

          {quote.orderCancellationReason === 'QUOTATION_EXPIRED' ? (
            <div className="customer-deposit-notice">
              <b>{t.orderCancelledQuoteTimeout}</b>
            </div>
          ) : null}
          {!legalReady ? (
            <div className="customer-deposit-notice">
              <b>
                {legalStatus === 'REJECTED'
                  ? t.legalRejectedTitle
                  : t.legalCheckingTitle}
              </b>
              <span>
                {legalStatus === 'REJECTED'
                  ? t.legalRejectedBody
                  : t.legalCheckingBody}
              </span>
            </div>
          ) : legalStatus === 'PENDING_PERMIT' ? (
            <div className="customer-deposit-notice">
              <b>{t.permitTitle}</b>
              <span>{t.permitBody}</span>
            </div>
          ) : null}
          {paymentContent ? (
            <div className="customer-quote-payment-content">
              {paymentContent}
            </div>
          ) : null}
          {quote.status === 'APPROVED' && !invoice && legalReady && !expired ? (
            <Button
              type="primary"
              disabled={busy}
              onClick={() => void accept()}
            >
              <OrderIcon name="check" size={16} />
              {t.accept}
            </Button>
          ) : null}
          </>}
        </aside>
      </div>
    </div>
  )
}

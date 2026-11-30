import { useState } from 'react'
import {
  ChecklistGuidance,
  hasChecklistGuidance,
} from '../../../../shared/components/ChecklistGuidance'
import { useI18n } from '../../../../shared/i18n'
import { checklistMessages } from '../../../customer/lib/checklist/messages'
import { pricingMessages } from '../../ManagerPricing/pricing.messages'
import { guidanceMessages } from '../../ManagerPricing/guidance.messages'
import { DownOutlined, FileTextOutlined, UpOutlined } from '@ant-design/icons'
import './QuoteGuidance.css'
import type { CustomerQuote } from '../../types'

/** Only quote-frozen content belongs in the acceptance UI. Never substitute live order guidance. */
export function QuoteGuidance({ quote }: { quote: CustomerQuote }) {
  const { t, lang } = useI18n(guidanceMessages)
  const [expanded, setExpanded] = useState(false)
  const { t: r } = useI18n(pricingMessages)
  const { t: c } = useI18n(checklistMessages)
  const snapshot = quote.checklistGuidanceSnapshot
  const items = snapshot?.schemaVersion === 1 ? snapshot.items : []
  const reviews = snapshot?.schemaVersion === 1 ? (snapshot.reviews ?? []) : []
  if (
    !items.length &&
    !reviews.length &&
    (snapshot?.schemaVersion === 1 || quote.status !== 'ACCEPTED_BY_CUSTOMER')
  )
    return null

  const toggleLabel = expanded
    ? lang === 'en'
      ? 'Collapse'
      : 'Thu gọn'
    : lang === 'en'
      ? 'View guidance'
      : 'Xem hướng dẫn'
  const countLabel =
    lang === 'en'
      ? `${items.length} ${items.length === 1 ? 'item' : 'items'}`
      : `${items.length} mục`

  return (
    <section
      className={`finance-quote-guidance${expanded ? ' is-expanded' : ''}`}
      aria-label={t.quoteTitle}
    >
      {reviews.length > 0 ? (
        <section className="finance-quote-reviews" aria-label={r.reviewDecisions}>
          <header className="finance-quote-reviews__header">
            <h3>{r.reviewDecisions}</h3>
            <span>{c.itemCount(reviews.length)}</span>
          </header>
          {reviews.map((review, index) => (
            <article key={review.itemId} className="finance-quote-review">
              <header className="finance-quote-review__heading">
                <span className="finance-quote-review__index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <strong>{review.content}</strong>
                <span className={`finance-quote-review__status is-${review.status.toLowerCase()}`}>
                  {review.status === 'DUPLICATE' ? r.statusDuplicate : r.statusRejected}
                </span>
              </header>
              <div className="finance-quote-review__details">
                {review.status === 'DUPLICATE' ? <div className="finance-quote-review__original">
                  <span>{c.duplicateOriginalLabel}</span>
                  <strong>{review.duplicateOfItemContent ?? r.reviewOriginalUnknown}</strong>
                </div> : null}
                {review.managerNote ? <div className="finance-quote-review__reason">
                  <span>{c.reviewReasonLabel}</span>
                  <p>{review.managerNote}</p>
                </div> : null}
              </div>
              <footer className="finance-quote-review__treatment">
                <span className="is-free">{c.reviewNoCharge}</span>
                <span>{c.reviewNoAssignment}</span>
              </footer>
            </article>
          ))}
        </section>
      ) : null}
      {items.length > 0 ? (
        <button
          type="button"
          className="finance-quote-guidance__toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          <span className="finance-quote-guidance__icon" aria-hidden="true">
            <FileTextOutlined />
          </span>
          <span className="finance-quote-guidance__copy">
            <h3>{t.quoteTitle}</h3>
            <p>{t.quoteIntro}</p>
          </span>
          <span className="finance-quote-guidance__controls">
            <span className="finance-quote-guidance__count">{countLabel}</span>
            <span className="finance-quote-guidance__action">
              <span>{toggleLabel}</span>
              {expanded ? <UpOutlined aria-hidden="true" /> : <DownOutlined aria-hidden="true" />}
            </span>
          </span>
        </button>
      ) : !reviews.length ? (
        <header className="finance-quote-guidance__header">
          <span className="finance-quote-guidance__icon" aria-hidden="true">
            <FileTextOutlined />
          </span>
          <div>
            <h3>{t.quoteTitle}</h3>
            <p>{t.quoteIntro}</p>
          </div>
        </header>
      ) : null}

      {!items.length && !reviews.length ? (
        <p className="finance-quote-guidance__empty">{t.empty}</p>
      ) : expanded ? (
        <div className="finance-quote-guidance__list">
          {items.map((item, index) => (
            <article className="finance-quote-guidance__item" key={item.itemId}>
              <div className="finance-quote-guidance__item-heading">
                <span className="finance-quote-guidance__number" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h4>
                  {quote.items.find(
                    (line) => line.orderChecklistItemId === item.itemId,
                  )?.description ?? t.quoteItem(index + 1)}
                </h4>
              </div>
              {hasChecklistGuidance(item) ? (
                <ChecklistGuidance
                  guidance={item}
                  collapsible={false}
                  sectionLabels={{
                    description: t.quoteDescription,
                    steps: t.quoteSteps,
                    inputs: t.quoteInputs,
                    outputs: t.quoteOutputs,
                  }}
                />
              ) : (
                <p>{t.empty}</p>
              )}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  )
}

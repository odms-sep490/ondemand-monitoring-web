import { useState } from 'react'
import {
  ChecklistGuidance,
  hasChecklistGuidance,
} from '../../../../shared/components/ChecklistGuidance'
import { useI18n } from '../../../../shared/i18n'
import { guidanceMessages } from '../../ManagerPricing/guidance.messages'
import { DownOutlined, FileTextOutlined, UpOutlined } from '@ant-design/icons'
import './QuoteGuidance.css'
import type { CustomerQuote } from '../../types'

/** Only quote-frozen content belongs in the acceptance UI. Never substitute live order guidance. */
export function QuoteGuidance({ quote }: { quote: CustomerQuote }) {
  const { t, lang } = useI18n(guidanceMessages)
  const [expanded, setExpanded] = useState(false)
  const snapshot = quote.checklistGuidanceSnapshot
  const items = snapshot?.schemaVersion === 1 ? snapshot.items : []
  if (
    !items.length &&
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
      ) : (
        <header className="finance-quote-guidance__header">
          <span className="finance-quote-guidance__icon" aria-hidden="true">
            <FileTextOutlined />
          </span>
          <div>
            <h3>{t.quoteTitle}</h3>
            <p>{t.quoteIntro}</p>
          </div>
        </header>
      )}

      {!items.length ? (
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

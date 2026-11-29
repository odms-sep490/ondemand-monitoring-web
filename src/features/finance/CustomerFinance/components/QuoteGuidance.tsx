import {
  ChecklistGuidance,
  hasChecklistGuidance,
} from '../../../../shared/components/ChecklistGuidance'
import { useI18n } from '../../../../shared/i18n'
import { guidanceMessages } from '../../ManagerPricing/guidance.messages'
import { FileTextOutlined } from '@ant-design/icons'
import './QuoteGuidance.css'
import type { CustomerQuote } from '../../types'

/** Only quote-frozen content belongs in the acceptance UI. Never substitute live order guidance. */
export function QuoteGuidance({ quote }: { quote: CustomerQuote }) {
  const { t } = useI18n(guidanceMessages)
  const snapshot = quote.checklistGuidanceSnapshot
  const items = snapshot?.schemaVersion === 1 ? snapshot.items : []
  if (
    !items.length &&
    (snapshot?.schemaVersion === 1 || quote.status !== 'ACCEPTED_BY_CUSTOMER')
  )
    return null
  return (
    <section className="finance-quote-guidance" aria-label={t.quoteTitle}>
      <header className="finance-quote-guidance__header">
        <span className="finance-quote-guidance__icon" aria-hidden="true"><FileTextOutlined /></span>
        <div><h3>{t.quoteTitle}</h3><p>{t.quoteIntro}</p></div>
      </header>
      {!items.length ? (
        <p>{t.empty}</p>
      ) : (
        items.map((item, index) => (
          <article className="finance-quote-guidance__item" key={item.itemId}>
            <div className="finance-quote-guidance__item-heading">
              <span className="finance-quote-guidance__number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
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
        ))
      )}
    </section>
  )
}

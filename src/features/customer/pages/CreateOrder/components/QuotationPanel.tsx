import { LoadingOutlined, ReloadOutlined, WarningFilled } from '@ant-design/icons'
import { Button } from 'antd'
import { useMemo } from 'react'

import { useI18n } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import { footprintAreaM2, formatFootprintArea } from '../../../lib/createOrder/footprint'
import {
  explanationFigures,
  formatQuantity,
  formatVnd,
  mapBreakdownToRows,
} from '../../../lib/createOrder/itemPricing'
import { isPricingNotConfigured, pricingConfigMessages } from '../../../lib/createOrder/pricingConfig'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'
import type { ItemQuoteState } from '../hooks/useItemQuote'
import { ClipDescriptionList } from './ClipDescriptionList'
import { itemQuoteStepMessages } from './ItemQuoteStep.messages'
import './ItemQuoteStep.css'

type Props = {
  quote: ItemQuoteState
  items: MonitoringItemDraft[]
  catalog: ItemPricingCatalog | null
  hasArea: boolean
  /** `compact` omits the cost explanation (used on the review step). */
  variant?: 'full' | 'compact'
}

/** Live quotation: order-level rows, one group per item, VAT line, deliverables and cost explanation. */
export function QuotationPanel({ quote, items, catalog, hasArea, variant = 'full' }: Props) {
  const { t, lang } = useI18n(itemQuoteStepMessages)
  const { breakdown } = quote
  const { t: pricing } = useI18n(pricingConfigMessages)
  const itemNames = useMemo(
    () => Object.fromEntries(items.map((item) => [item.id, item.name])),
    [items],
  )
  const rows = useMemo(
    () =>
      breakdown
        ? mapBreakdownToRows(breakdown, quote.itemIds, itemNames, lang, {
            itemSubtotal: t.itemSubtotal,
            itemFallback: t.itemFallback,
          })
        : [],
    [breakdown, quote.itemIds, itemNames, lang, t.itemSubtotal, t.itemFallback],
  )
  const vatNote = breakdown
    ? ((lang === 'vi' ? breakdown.vatNoteVi : breakdown.vatNoteEn) ?? '')
    : ''
  const busy = quote.status === 'loading'
  // Anything but a fresh result: the figures on screen belong to an older request and must not read as current.
  const stale = quote.status !== 'ready'

  return (
    <section className="iq-quote" aria-label={t.quoteTitle} aria-busy={busy}>
      <header className="iq-quote__head">
        <div>
          <h2>{t.quoteTitle}</h2>
          <p>{t.quoteLive}</p>
        </div>
        {busy && (
          <span className="iq-quote__busy" role="status">
            <LoadingOutlined aria-hidden="true" /> {breakdown ? t.quoteUpdating : t.quoteLoading}
          </span>
        )}
      </header>

      {!hasArea && <p className="iq-quote__state">{t.quoteNoArea}</p>}
      {hasArea && quote.status === 'idle' && <p className="iq-quote__state">{t.quoteEmpty}</p>}
      {hasArea && quote.status === 'loading' && !breakdown && (
        <p className="iq-quote__state" role="status">
          {t.quoteLoading}
        </p>
      )}
      {quote.status === 'error' && (
        <div className="iq-quote__state is-error" role="alert">
          <span>{isPricingNotConfigured(quote.error) ? pricing.notConfigured : t.quoteError}</span>
          <Button size="small" icon={<ReloadOutlined />} onClick={quote.retry}>
            {t.retry}
          </Button>
        </div>
      )}

      {breakdown && quote.status !== 'idle' && (
        <div className={`iq-quote__body${stale ? ' is-stale' : ''}`} data-quote-status={quote.status}>
          {stale && (
            <p className="iq-quote__stale" role="status">
              <WarningFilled aria-hidden="true" /> {t.quoteStale}
            </p>
          )}
          {quote.areaHa !== null && (
            <p className="iq-note iq-priced-area">{t.pricedArea(formatQuantity(quote.areaHa))}</p>
          )}
          <div className="iq-table-wrap">
            <table className="iq-table">
              <thead>
                <tr>
                  <th scope="col">{t.colItem}</th>
                  <th scope="col">{t.colSpec}</th>
                  <th scope="col" className="is-num">{t.colQty}</th>
                  <th scope="col">{t.colUnit}</th>
                  <th scope="col" className="is-num">{t.colUnitPrice}</th>
                  <th scope="col" className="is-num">{t.colAmount}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) =>
                  row.kind === 'itemHeader' ? (
                    <tr key={row.key} className="iq-row is-item-header">
                      <th scope="rowgroup" colSpan={6}>
                        <span className="iq-item-index">{row.itemIndex}</span>
                        {row.label}
                      </th>
                    </tr>
                  ) : row.kind === 'subtotal' ? (
                    <tr key={row.key} className="iq-row is-item-subtotal">
                      <td colSpan={5}>{row.label}</td>
                      <td className="is-num">{formatVnd(row.amount)}</td>
                    </tr>
                  ) : (
                    <tr key={row.key} className={`iq-row ${row.kind === 'order' ? 'is-order' : 'is-line'}`}>
                      <td>
                        {row.label}
                        {row.kind === 'order' && <span className="iq-tag">{t.orderTag}</span>}
                      </td>
                      <td className="iq-spec">{row.spec}</td>
                      <td className="is-num">{formatQuantity(row.quantity)}</td>
                      <td>{row.unit}</td>
                      <td className="is-num">{formatVnd(row.unitPrice)}</td>
                      <td className="is-num">{formatVnd(row.amount)}</td>
                    </tr>
                  ),
                )}
              </tbody>
              <tfoot>
                <tr className="iq-total">
                  <td colSpan={5}>{t.subtotal}</td>
                  <td className="is-num">
                    {stale ? (
                      <span aria-label={t.quoteStale}>—</span>
                    ) : (
                      formatVnd(breakdown.subtotalBeforeVat)
                    )}
                  </td>
                </tr>
                <tr className="iq-vat">
                  <td colSpan={5}>{t.vat}</td>
                  <td className="is-num">
                    <span className="iq-vat__badge">{t.vatUnconfirmed}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {vatNote && <p className="iq-note">{vatNote}</p>}
          <p className="iq-note">{t.quoteNotice}</p>
          {variant === 'compact' && <p className="iq-note">{t.finalAmountNote}</p>}
        </div>
      )}

      {items.length > 0 && (
        <div className="iq-deliverables">
          <h3>{t.deliverablesTitle}</h3>
          <ul>
            {items.map((item, index) => (
              <li key={item.id}>
                <strong>{item.name.trim() || t.itemFallback(index + 1)}</strong>
                <ul>
                  {item.photoCount > 0 && <li>{t.deliverablePhotos(item.photoCount)}</li>}
                  {item.clips.length > 0 && (
                    <li>
                      {t.deliverableClips(item.clips.map((clip) => clip.seconds))}
                      <ClipDescriptionList clips={item.clips} />
                    </li>
                  )}
                  {item.photoCount === 0 && item.clips.length === 0 && (
                    <li>{t.deliverableNoMedia}</li>
                  )}
                  {item.footprint && (
                    <li>
                      {t.deliverableFootprint(
                        formatFootprintArea(quote.footprintAreaM2ById[item.id] ?? footprintAreaM2(item.footprint)),
                      )}
                    </li>
                  )}
                  {item.monitoringDescription.trim() && <li>{item.monitoringDescription.trim()}</li>}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {variant === 'full' && catalog && <CostExplanation catalog={catalog} />}
    </section>
  )
}

function CostExplanation({ catalog }: { catalog: ItemPricingCatalog }) {
  const { t } = useI18n(itemQuoteStepMessages)
  const f = explanationFigures(catalog.parameters)
  return (
    <div className="iq-explain">
      <h3>{t.explainTitle}</h3>
      <p>{t.explainIntro}</p>
      <ul>
        <li>{t.explainDeploy(f)}</li>
        <li>{t.explainArea(f)}</li>
        <li>{t.explainBase}</li>
        <li>{t.explainHeight(f)}</li>
        <li>{t.explainPhotos(f)}</li>
        <li>{t.explainClips(f)}</li>
        <li>{t.explainDifficulty}</li>
      </ul>
      <div className="iq-nohidden">
        <strong>{t.noHiddenTitle}</strong>
        <span>{t.noHiddenBody}</span>
      </div>
    </div>
  )
}

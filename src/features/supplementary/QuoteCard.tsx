import type { ReactNode } from 'react'

import { StatusTag, type StatusTagTone } from '../../shared/components/antd/StatusTag'
import { useI18n } from '../../shared/i18n'
import { formatVnd } from '../../shared/lib/formatVnd'
import { toClips } from '../customer/lib/createOrder/clips'
import { ClipDescriptionList } from '../customer/pages/CreateOrder/components/ClipDescriptionList'
import { formatQuantity, lineSpec } from '../customer/lib/createOrder/itemPricing'
import { supplementaryMessages } from './supplementary.messages'
import type { SupplementaryQuote, SupplementaryQuoteItem } from './types'
import './supplementary.css'

/** Clips this quote item asks for: the new item's, or the ones added to an existing item. */
const itemClips = (item: SupplementaryQuoteItem) =>
  item.kind === 'NEW_ITEM'
    ? toClips(item.newItem?.clips, item.newItem?.clipSeconds)
    : toClips(item.addClips, item.addClipSeconds)

const TONE: Record<SupplementaryQuote['status'], StatusTagTone> = {
  DRAFT: 'neutral',
  SENT: 'info',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
}

/** One quote: status, reason, itemised lines per requested item and the total. Actions are passed in. */
export function QuoteCard({
  quote,
  itemNames,
  viewer,
  children,
}: {
  quote: SupplementaryQuote
  /** Existing order item names by id, for increments. */
  itemNames: Record<string, string>
  viewer: 'customer' | 'manager'
  children?: ReactNode
}) {
  const { t, lang } = useI18n(supplementaryMessages)
  // Order-level charges other than the area expansion (e.g. an extra deployment fee).
  const orderLines = quote.lines.filter((line) => line.itemIndex == null && line.code !== 'AREA_EXPANSION')
  const awaiting = quote.awaitingPayment
  const statusLabel = awaiting
    ? t.awaitingPayment
    : viewer === 'customer' && quote.status === 'DRAFT'
      ? t.requestedDraft
      : (t.status[quote.status] ?? quote.status)
  const heading = (item: SupplementaryQuoteItem) => {
    if (item.kind === 'NEW_ITEM') return t.newItem(item.newItem?.name || t.itemFallback(item.position))
    const extras = [
      item.addPhotoCount ? t.addPhotos(item.addPhotoCount) : '',
      item.addClipSeconds?.length ? t.addClips(item.addClipSeconds.length) : '',
    ].filter(Boolean)
    const name = itemNames[item.targetItemId ?? ''] || t.itemFallback(item.position)
    return [t.increment(name), ...extras].join(' · ')
  }
  const title = t.quoteNumber(quote.number)

  return (
    <article className="sup-quote" aria-label={title}>
      <header className="sup-quote__head">
        <h4>{title}</h4>
        <StatusTag tone={awaiting ? 'warning' : TONE[quote.status]}>{statusLabel}</StatusTag>
        {!quote.billable && <StatusTag tone="success">{t.free}</StatusTag>}
        {quote.refundRequired && <StatusTag tone="warning">{t.refundBadge}</StatusTag>}
      </header>
      {quote.refundRequired && <p className="od-notice is-warning">{t.refundNote}</p>}
      <p className="sup-muted">{t.category[quote.changeCategory] ?? quote.changeCategory}</p>
      <p>
        <strong>{t.reason}:</strong> {quote.reason}
      </p>
      {quote.rejectReason && (
        <p>
          <strong>{t.rejectReason}:</strong> {quote.rejectReason}
        </p>
      )}
      {quote.areaExpansion && (
        <p>
          <strong>{t.areaExpansionTitle}:</strong>{' '}
          {t.areaChange(formatQuantity(quote.areaExpansion.previousAreaHa), formatQuantity(quote.areaExpansion.areaHa))}
        </p>
      )}
      {(quote.items.length > 0 || quote.areaExpansion || orderLines.length > 0) && (
        <div className="sup-table-wrap">
          <table className="sup-table" aria-label={`${t.details} · ${title}`}>
            <thead>
              <tr>
                <th scope="col">{t.colItem}</th>
                <th scope="col">{t.colSpec}</th>
                <th scope="col" className="is-num">{t.colAmount}</th>
              </tr>
            </thead>
            {quote.areaExpansion && (
              <tbody>
                <tr className="sup-table__group">
                  <th scope="rowgroup" colSpan={2}>{t.areaExpansionTitle}</th>
                  <td className="is-num">{formatVnd(quote.areaExpansion.amount)}</td>
                </tr>
                {quote.lines
                  .filter((line) => line.code === 'AREA_EXPANSION')
                  .map((line, index) => (
                    <tr key={`${line.code}-${index}`}>
                      <td>{lang === 'vi' ? line.labelVi : line.labelEn || line.labelVi}</td>
                      <td className="sup-muted">{lineSpec(line, lang)}</td>
                      <td className="is-num">{formatVnd(line.amount)}</td>
                    </tr>
                  ))}
              </tbody>
            )}
            {orderLines.length > 0 && (
              <tbody>
                {orderLines.map((line, index) => (
                  <tr key={`${line.code}-order-${index}`} className="sup-table__group">
                    <th scope="row">{lang === 'vi' ? line.labelVi : line.labelEn || line.labelVi}</th>
                    <td className="sup-muted">{lineSpec(line, lang)}</td>
                    <td className="is-num">{formatVnd(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            )}
            {quote.items.map((item) => (
              <tbody key={item.position}>
                <tr className="sup-table__group">
                  <th scope="rowgroup" colSpan={2}>{heading(item)}</th>
                  <td className="is-num">{formatVnd(item.amount)}</td>
                </tr>
                {itemClips(item).some((clip) => clip.description) && (
                  <tr>
                    <td colSpan={3}>
                      <ClipDescriptionList clips={itemClips(item)} />
                    </td>
                  </tr>
                )}
                {quote.lines
                  .filter((line) => line.itemIndex === item.position)
                  .map((line, index) => (
                    <tr key={`${line.code}-${index}`}>
                      <td>{lang === 'vi' ? line.labelVi : line.labelEn || line.labelVi}</td>
                      <td className="sup-muted">{lineSpec(line, lang)}</td>
                      <td className="is-num">{formatVnd(line.amount)}</td>
                    </tr>
                  ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {(quote.items.length > 0 || quote.areaExpansion || orderLines.length > 0) && (
        <p className="sup-total">
          <span>{t.total}</span> <strong>{formatVnd(quote.total)}</strong>
        </p>
      )}
      {children}
    </article>
  )
}

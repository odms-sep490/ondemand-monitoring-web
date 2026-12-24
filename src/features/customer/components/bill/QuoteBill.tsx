import { FilePdfOutlined, PrinterOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useMemo } from 'react'

import { useI18n } from '../../../../shared/i18n'
import type { ItemPricingBreakdown } from '../../api/itemPricingApi'
import { formatQuantity, formatVnd, mapBreakdownToRows } from '../../lib/createOrder/itemPricing'
import { quoteBillMessages } from './QuoteBill.messages'
import './QuoteBill.css'

export type BillItem = {
  id: string
  name: string
  photoCount: number
  photoDescriptions?: string[]
  clips: Array<{ seconds: number; description?: string | null }>
}

export type BillMeta = { label: string; value: string }

type Props = {
  breakdown: ItemPricingBreakdown
  /** Item ids in quote order (index 1 = first id). */
  itemIds: string[]
  items: BillItem[]
  /** Customer, site and order facts printed in the header. */
  meta: BillMeta[]
  reference?: string | null
  issuedAt?: Date
  /** The figures belong to an older request; shown dimmed with a warning and no total. */
  stale?: boolean
  /** Hide print buttons (e.g. inside another printable view). */
  hideActions?: boolean
}

/** Invoice-style estimate: header, grouped price lines, totals, deliverables and notes. Printable. */
export function QuoteBill({ breakdown, itemIds, items, meta, reference, issuedAt, stale, hideActions }: Props) {
  const { t, lang } = useI18n(quoteBillMessages)
  const names = useMemo(() => Object.fromEntries(items.map((item) => [item.id, item.name])), [items])
  const rows = useMemo(
    () =>
      mapBreakdownToRows(breakdown, itemIds, names, lang, {
        itemSubtotal: t.itemSubtotal,
        itemFallback: t.itemFallback,
      }),
    [breakdown, itemIds, names, lang, t.itemSubtotal, t.itemFallback],
  )
  const vatNote = (lang === 'vi' ? breakdown.vatNoteVi : breakdown.vatNoteEn) ?? ''
  const date = (issuedAt ?? new Date()).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB')
  const hasOrderRows = rows.some((row) => row.kind === 'order')

  return (
    <article className={`qb${stale ? ' is-stale' : ''}`} aria-label={t.title}>
      <header className="qb-head">
        <div>
          <p className="qb-brand">{t.brand}</p>
          <h2 className="qb-title">{t.title}</h2>
          <p className="qb-sub">{t.subtitle}</p>
        </div>
        <dl className="qb-facts">
          <div>
            <dt>{t.issuedAt}</dt>
            <dd>{date}</dd>
          </div>
          {reference && (
            <div>
              <dt>{t.reference}</dt>
              <dd>{reference}</dd>
            </div>
          )}
          <div>
            <dt>{t.priceList}</dt>
            <dd>{t.priceListVersion(breakdown.configVersion)}</dd>
          </div>
        </dl>
      </header>

      {meta.length > 0 && (
        <dl className="qb-meta">
          {meta.map((entry) => (
            <div key={entry.label}>
              <dt>{entry.label}</dt>
              <dd>{entry.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {stale && (
        <p className="qb-stale" role="status">
          {t.stale}
        </p>
      )}

      <table className="qb-table">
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
          {hasOrderRows && (
            <tr className="qb-group">
              <th scope="rowgroup" colSpan={6}>
                {t.orderGroup}
              </th>
            </tr>
          )}
          {rows.map((row) =>
            row.kind === 'itemHeader' ? (
              <tr key={row.key} className="qb-group">
                <th scope="rowgroup" colSpan={6}>
                  {row.itemIndex}. {row.label}
                </th>
              </tr>
            ) : row.kind === 'subtotal' ? (
              <tr key={row.key} className="qb-subtotal">
                <td colSpan={5}>{row.label}</td>
                <td className="is-num">{formatVnd(row.amount)}</td>
              </tr>
            ) : (
              <tr key={row.key}>
                <td>{row.label}</td>
                <td className="qb-spec">{row.spec}</td>
                <td className="is-num">{formatQuantity(row.quantity)}</td>
                <td>{row.unit}</td>
                <td className="is-num">{formatVnd(row.unitPrice)}</td>
                <td className="is-num">{formatVnd(row.amount)}</td>
              </tr>
            ),
          )}
        </tbody>
        <tfoot>
          <tr className="qb-total">
            <td colSpan={5}>{t.subtotal}</td>
            <td className="is-num">{stale ? '—' : formatVnd(breakdown.subtotalBeforeVat)}</td>
          </tr>
          <tr>
            <td colSpan={5}>{t.vat}</td>
            <td className="is-num">{t.vatUnconfirmed}</td>
          </tr>
        </tfoot>
      </table>

      {items.length > 0 && (
        <section className="qb-section">
          <h3>{t.deliverables}</h3>
          <ol className="qb-deliverables">
            {items.map((item, index) => (
              <li key={item.id}>
                <strong>{item.name.trim() || t.itemFallback(index + 1)}</strong>
                <span>
                  {' — '}
                  {t.photos(item.photoCount)}, {t.clips(item.clips.length)}
                </span>
                {(item.photoDescriptions?.some(Boolean) || item.clips.some((clip) => clip.description)) && (
                  <ul>
                    {item.photoDescriptions?.filter(Boolean).map((text, i) => (
                      <li key={`p${i}`}>📷 {text}</li>
                    ))}
                    {item.clips
                      .filter((clip) => clip.description)
                      .map((clip, i) => (
                        <li key={`c${i}`}>
                          🎬 {clip.seconds}s — {clip.description}
                        </li>
                      ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="qb-section qb-notes">
        <h3>{t.notesTitle}</h3>
        <ul>
          <li>{t.noteEstimate}</li>
          <li>{t.noteDifficulty}</li>
          <li>{t.noteHidden}</li>
          <li>{t.noteFree}</li>
          {vatNote && <li>{vatNote}</li>}
        </ul>
      </section>

      {!hideActions && (
        <footer className="qb-actions">
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
            {t.print}
          </Button>
          <Button icon={<FilePdfOutlined />} onClick={() => window.print()} title={t.pdfHint}>
            {t.pdf}
          </Button>
          <span className="qb-hint">{t.pdfHint}</span>
        </footer>
      )}
    </article>
  )
}

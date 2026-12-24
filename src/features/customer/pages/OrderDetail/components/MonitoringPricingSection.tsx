import { Button, Modal, Tag } from 'antd'
import { useState } from 'react'

import { useI18n } from '../../../../../shared/i18n'
import { Card } from '../../../components/common/ui'
import { formatQuantity, formatVnd, mapBreakdownToRows } from '../../../lib/createOrder/itemPricing'
import { fromStoredPhotos } from '../../../lib/createOrder/photos'
import type { OrderDetailView } from '../../../lib/orders/types'
import { useItemPricingCatalog } from '../../CreateOrder/hooks/useItemQuote'
import { ClipDescriptionList } from '../../CreateOrder/components/ClipDescriptionList'
import '../../CreateOrder/components/ItemQuoteStep.css'
import { QuoteBill } from '../../../components/bill/QuoteBill'
import { quoteBillMessages } from '../../../components/bill/QuoteBill.messages'
import { CardTitle } from './CardTitle'
import { MonitoringEditor } from './MonitoringEditor'
import { monitoringPricingMessages } from './MonitoringPricing.messages'

/** Stored area, items and frozen price of an item-based order, with editing while the order is not locked. */
export function MonitoringPricingSection({
  order,
  locked,
  onUpdated,
  onContactSupport,
}: {
  order: OrderDetailView
  locked: boolean
  onUpdated: () => void
  onContactSupport?: () => void
}) {
  const { t, lang } = useI18n(monitoringPricingMessages)
  const catalog = useItemPricingCatalog().data
  const [editing, setEditing] = useState(false)
  const [serverLocked, setServerLocked] = useState(false)
  const [savedTotal, setSavedTotal] = useState<number | null>(null)
  const [billOpen, setBillOpen] = useState(false)
  const { t: bill } = useI18n(quoteBillMessages)
  const pricing = order.itemPricing
  if (!pricing) return null
  const isLocked = locked || serverLocked
  const items = [...(order.monitoringItems ?? [])].sort((a, b) => a.index - b.index)
  const names = Object.fromEntries(items.map((item) => [item.id, item.name ?? '']))
  const rows = mapBreakdownToRows(pricing.breakdown, items.map((item) => item.id), names, lang, {
    itemSubtotal: t.itemSubtotal,
    itemFallback: t.itemFallback,
  })
  const difficultyName = (code: string) => {
    const level = catalog?.difficultyLevels.find((entry) => entry.code === code)
    return (lang === 'vi' ? level?.nameVi : level?.nameEn) || code
  }
  const typeName = (code: string) => {
    const type = catalog?.observationTypes.find((entry) => entry.code === code)
    return (lang === 'vi' ? type?.nameVi : type?.nameEn) || code
  }
  const vatNote = lang === 'vi' ? pricing.breakdown.vatNoteVi : pricing.breakdown.vatNoteEn

  return (
    <Card title={<CardTitle icon="doc">{t.title}</CardTitle>}>
      {savedTotal !== null && <p role="status" className="od-notice is-success">{t.saved(formatVnd(savedTotal))}</p>}
      {editing ? (
        <MonitoringEditor
          order={order}
          onSaved={(updated) => {
            setEditing(false)
            setSavedTotal(updated.itemPricing?.total ?? null)
            onUpdated()
          }}
          onCancel={() => setEditing(false)}
          onLocked={() => {
            setServerLocked(true)
            onUpdated()
          }}
          onContactSupport={onContactSupport}
        />
      ) : (
        <div className="cus-stack">
          <p>
            <strong>{t.area}:</strong> {order.monitoringArea?.name || t.unnamedArea}
            {order.monitoringArea?.areaHa != null && ` · ${formatQuantity(order.monitoringArea.areaHa)} ha`}
          </p>
          <ul aria-label={t.items}>
            {items.map((item) => (
              <li key={item.id}>
                <strong>{item.name || t.itemFallback(item.index)}</strong>{' '}
                <Tag color="blue">{t.difficulty}: {difficultyName(item.difficultyCode)}</Tag>
                {item.supplementary && <Tag color="purple">{t.supplementary}</Tag>}
                <div className="od-hint">
                  {[
                    typeName(item.observationTypeCode),
                    item.heightM != null ? t.height(item.heightM) : null,
                    t.photos(item.photoCount),
                    t.clips(item.clipSeconds.length),
                  ].filter(Boolean).join(' · ')}
                </div>
                {item.monitoringDescription && <div>{item.monitoringDescription}</div>}
                <ClipDescriptionList clips={item.clips} />
                {item.difficultyReason && <div>{t.difficultyReason}: {item.difficultyReason}</div>}
              </li>
            ))}
          </ul>
          <div className="iq-table-wrap">
            <table className="iq-table" aria-label={t.breakdown}>
              <thead>
                <tr>
                  <th scope="col">{t.colItem}</th>
                  <th scope="col">{t.colSpec}</th>
                  <th scope="col" className="is-num">{t.colAmount}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) =>
                  row.kind === 'itemHeader' ? (
                    <tr key={row.key} className="iq-row is-item-header">
                      <th scope="rowgroup" colSpan={3}>{row.label}</th>
                    </tr>
                  ) : (
                    <tr key={row.key} className="iq-row">
                      <td>{row.label}</td>
                      <td className="iq-spec">{row.spec}</td>
                      <td className="is-num">{formatVnd(row.amount)}</td>
                    </tr>
                  ),
                )}
              </tbody>
              <tfoot>
                <tr className="iq-total">
                  <td colSpan={2}>{t.total}</td>
                  <td className="is-num">{formatVnd(pricing.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {Boolean(order.supplementaryTotal) && (
            <p>
              <strong>{t.supplementaryTotal}:</strong> {formatVnd(order.supplementaryTotal!)}
            </p>
          )}
          {vatNote && <p className="iq-note">{vatNote}</p>}
          <div>
            <Button onClick={() => setBillOpen(true)}>{bill.viewBill}</Button>
          </div>
          {billOpen && (
            <Modal open title={bill.viewBill} width={900} footer={null} onCancel={() => setBillOpen(false)}>
              <QuoteBill
                breakdown={pricing.breakdown}
                itemIds={items.map((item) => item.id)}
                items={items.map((item) => ({
                  id: item.id,
                  name: item.name ?? '',
                  photoCount: item.photoCount,
                  photoDescriptions: fromStoredPhotos(item.photos, item.photoCount),
                  clips: item.clips ?? item.clipSeconds.map((seconds) => ({ seconds })),
                }))}
                reference={order.code}
                meta={[
                  ...(order.address ? [{ label: bill.metaAddress, value: order.address }] : []),
                  ...(order.monitoringArea?.areaHa != null
                    ? [{ label: bill.metaArea, value: bill.areaValue(formatQuantity(order.monitoringArea.areaHa)) }]
                    : []),
                  ...(order.siteContactName
                    ? [{ label: bill.metaContact, value: [order.siteContactName, order.siteContactPhone].filter(Boolean).join(' · ') }]
                    : []),
                  { label: bill.metaItems, value: String(items.length) },
                ]}
              />
            </Modal>
          )}
          {isLocked ? (
            <div>
              <p className="od-hint">{t.locked} {t.lockedHint}</p>
              {onContactSupport && <Button onClick={onContactSupport}>{t.contact}</Button>}
            </div>
          ) : (
            <div>
              <Button type="primary" onClick={() => { setSavedTotal(null); setEditing(true) }}>{t.edit}</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

import { useCallback, useEffect, useMemo, useState } from 'react'

import { Button } from '../../../../../../shared/components/ui'
import { useApiQuery } from '../../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../../shared/i18n'
import { formatVnd } from '../../../../../../shared/lib/formatVnd'
import { ClipDescriptionList } from '../../../../../customer/pages/CreateOrder/components/ClipDescriptionList'
import { lineSpec } from '../../../../../customer/lib/createOrder/itemPricing'
import { ordersApi } from '../../../../api/ordersApi'
import type {
  DifficultyLevelOption,
  ItemDifficultyUpdate,
  ItemPricingInfo,
  ItemPricingLine,
  MonitoringItemInfo,
} from '../../../../types/itemPricing'
import type { OrderDetail } from '../../../../types/orders'
import { ItemDifficultyForm, DEFAULT_DIFFICULTY_CODE } from './ItemDifficultyForm'
import { ItemPricingMap } from './ItemPricingMap'
import { itemPricingMessages } from './itemPricing.messages'
import './itemPricing.css'

/** Order states in which the BE still accepts a difficulty change (quote not approved/sent yet). */
const EDITABLE_STATUSES = new Set(['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO'])

const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const formatNumber = (value: number | null | undefined) =>
  value == null ? '' : numberFormat.format(value)

export function ItemPricingSection({
  order,
  readOnly = false,
  onPricingChanged,
}: {
  order: OrderDetail
  readOnly?: boolean
  /** Called after a successful difficulty change so the quote panel can reload. */
  onPricingChanged?: (update: ItemDifficultyUpdate) => void
}) {
  const { t, lang } = useI18n(itemPricingMessages)
  const [items, setItems] = useState<MonitoringItemInfo[]>(
    order.monitoringItems ?? [],
  )
  const [pricing, setPricing] = useState<ItemPricingInfo | null>(
    order.itemPricing ?? null,
  )
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    setItems(order.monitoringItems ?? [])
    setPricing(order.itemPricing ?? null)
  }, [order.monitoringItems, order.itemPricing])

  const canEdit = !readOnly && !locked && EDITABLE_STATUSES.has(order.status)
  const levelsQuery = useApiQuery<DifficultyLevelOption[]>(
    (signal) => ordersApi.getDifficultyLevels(signal),
    [order.id],
  )
  const levels = useMemo(() => levelsQuery.data ?? [], [levelsQuery.data])
  const levelName = useCallback(
    (code: string) => {
      if (code === DEFAULT_DIFFICULTY_CODE && levels.length === 0) return t.difficultyDefault
      const level = levels.find((entry) => entry.code === code)
      return level ? (lang === 'en' ? level.nameEn : level.nameVi) : code
    },
    [levels, lang, t],
  )

  if (!pricing) return null
  const breakdown = pricing.breakdown
  const orderLines = (breakdown?.lines ?? []).filter((line) => line.level === 'ORDER')
  const itemLines = (breakdown?.lines ?? []).filter((line) => line.level === 'ITEM')
  const lineLabel = (line: ItemPricingLine) =>
    lang === 'en' ? line.labelEn || line.labelVi : line.labelVi
  const itemName = (item: MonitoringItemInfo) =>
    item.name?.trim() || t.itemFallbackName(item.index)
  const vatNote =
    (lang === 'en' ? breakdown?.vatNoteEn : breakdown?.vatNoteVi) || t.vatFallback
  const editingItem = items.find((item) => item.id === editingId) ?? null

  function handleSaved(update: ItemDifficultyUpdate) {
    setItems(update.items)
    setPricing(update.pricing)
    setEditingId(null)
    setNotice(t.saved)
    onPricingChanged?.(update)
  }

  return (
    <section className="odm-ip" aria-label={t.title}>
      <header className="odm-ip-head">
        <div>
          <h3>{t.title}</h3>
          <p>{t.intro}</p>
        </div>
        <span className="odm-ip-version">{t.configVersion(pricing.configVersion)}</span>
      </header>

      {order.monitoringArea ? (
        <p className="odm-ip-area">
          <strong>{t.areaLabel}:</strong>{' '}
          {order.monitoringArea.name || t.areaFallback}
          {order.monitoringArea.areaHa != null
            ? ` · ${t.areaHa(formatNumber(order.monitoringArea.areaHa))}`
            : ''}
        </p>
      ) : null}

      <ItemPricingMap
        polygon={order.monitoringArea?.polygon ?? null}
        items={items}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />

      {!canEdit && !locked ? <p className="odm-ip-note">{t.readOnlyNote}</p> : null}
      {locked ? (
        <div className="odm-ip-alert odm-ip-alert--locked" role="alert">
          <strong>{t.lockedTitle}</strong>
          <p>{t.lockedMessage}</p>
        </div>
      ) : null}
      {notice ? <p className="odm-ip-success" role="status">{notice}</p> : null}

      <div className="odm-ip-table-wrap">
        <table className="odm-ip-table" aria-label={t.itemsAria}>
          <thead>
            <tr>
              <th>{t.colIndex}</th>
              <th>{t.colName}</th>
              <th>{t.colType}</th>
              <th>{t.colHeight}</th>
              <th>{t.colMedia}</th>
              <th title={t.footprintNote}>{t.colFootprint}</th>
              <th>{t.colDifficulty}</th>
              <th className="is-num">{t.colSubtotal}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr
                key={item.id}
                className={item.id === selectedId ? 'is-selected' : undefined}
                onClick={() => setSelectedId(item.id)}
              >
                <td>{item.index}</td>
                <td>
                  {itemName(item)}
                  {item.supplementary ? <em className="sup-muted"> · {t.supplementaryItem}</em> : null}
                </td>
                <td>{item.observationTypeCode}</td>
                <td>{item.heightM != null ? t.heightValue(formatNumber(item.heightM)) : t.noValue}</td>
                <td>
                  {t.mediaValue(item.photoCount, item.clipSeconds?.length ?? 0)}
                  <ClipDescriptionList clips={item.clips} />
                </td>
                <td>
                  {item.footprintAreaM2 != null
                    ? t.footprintValue(formatNumber(item.footprintAreaM2))
                    : t.noValue}
                </td>
                <td>
                  <span
                    className={`odm-ip-badge${item.difficultyCode !== DEFAULT_DIFFICULTY_CODE ? ' is-raised' : ''}`}
                    title={item.difficultyReason ?? undefined}
                  >
                    {levelName(item.difficultyCode)}
                  </span>
                </td>
                <td className="is-num">{formatVnd(item.subtotal)}</td>
                <td>
                  {canEdit ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      type="button"
                      aria-label={`${t.setDifficulty}: ${itemName(item)}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        setNotice(null)
                        setEditingId(editingId === item.id ? null : item.id)
                      }}
                    >
                      {t.setDifficulty}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="odm-ip-note">{t.footprintNote}</p>

      {editingItem && canEdit ? (
        <ItemDifficultyForm
          key={editingItem.id}
          orderId={order.id}
          item={editingItem}
          levels={levels}
          levelsLoading={levelsQuery.loading}
          levelsFailed={Boolean(levelsQuery.error)}
          onSaved={handleSaved}
          onLocked={() => setLocked(true)}
          onCancel={() => setEditingId(null)}
        />
      ) : null}

      <div className="odm-ip-breakdown" aria-label={t.breakdownTitle}>
        <h4>{t.breakdownTitle}</h4>
        {orderLines.length > 0 ? (
          <BreakdownGroup
            title={t.orderLevelGroup}
            lines={orderLines}
            subtotal={breakdown.orderLevelSubtotal}
            label={lineLabel}
            lang={lang}
          />
        ) : null}
        {items.map((item) => {
          const lines = itemLines.filter((line) => line.itemIndex === item.index)
          if (lines.length === 0) return null
          return (
            <BreakdownGroup
              key={item.id}
              title={t.itemGroup(item.index, itemName(item))}
              lines={lines}
              subtotal={item.subtotal}
              label={lineLabel}
              lang={lang}
            />
          )
        })}
        <div className="odm-ip-total" data-testid="item-pricing-total">
          <span>{t.totalLabel}</span>
          <strong>{formatVnd(pricing.total)}</strong>
        </div>
        <p className="odm-ip-note">{vatNote}</p>
        <p className="odm-ip-note">{t.noHiddenFee}</p>
      </div>
    </section>
  )
}

function BreakdownGroup({
  title,
  lines,
  subtotal,
  label,
  lang,
}: {
  title: string
  lines: ItemPricingLine[]
  subtotal: number
  label: (line: ItemPricingLine) => string
  lang: 'vi' | 'en'
}) {
  return (
    <div className="odm-ip-group">
      <header>
        <strong>{title}</strong>
        <b>{formatVnd(subtotal)}</b>
      </header>
      <ul>
        {lines.map((line, index) => (
          <li key={`${line.code}-${index}`}>
            <span>
              {label(line)}
              {lineSpec(line, lang) ? <small> — {lineSpec(line, lang)}</small> : null}
            </span>
            <span>{formatVnd(line.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

import { useI18n } from '../../../../shared/i18n'
import { customerFinanceSectionsMessages } from '../CustomerFinanceSections.messages'
import type { CustomerQuote } from '../../types'
import { pricingDescription } from '../../../../shared/lib/pricingPresentation'
import { formatVnd } from '../../../../shared/lib/formatVnd'
import { lineText } from '../customerFinanceHelpers'

function formatQty(qty: number) {
  if (!Number.isFinite(qty)) return '1'
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, '')
}

function sumRows(rows: CustomerQuote['items']) {
  return rows.reduce((total, row) => total + row.amount, 0)
}

type ChecklistGroup = {
  id: string
  rows: CustomerQuote['items']
  name: string
  objectKey: string
  objectName: string | null
}

type ObjectGroup = {
  key: string
  objectName: string | null
  items: ChecklistGroup[]
}

/**
 * Renders customer quote lines as an itemized construction-style Bill of Quantities (BOQ):
 * Part I grouped by Monitoring Object -> Checklist Item -> cost component sub-rows,
 * followed by Part II for order-level dispatch, permit, SLA and consolidation adjustments.
 */
export function QuoteLines({ items }: { items: CustomerQuote['items'] }) {
  const { t } = useI18n(customerFinanceSectionsMessages)
  const lines = items.filter((item) => item.type !== 'ADJUSTMENT')
  const groups = new Map<string, CustomerQuote['items']>()
  const orderLevel: CustomerQuote['items'] = []

  for (const line of lines) {
    if (!line.orderChecklistItemId) {
      orderLevel.push(line)
      continue
    }
    groups.set(line.orderChecklistItemId, [
      ...(groups.get(line.orderChecklistItemId) ?? []),
      line,
    ])
  }

  const checklistEntries: ChecklistGroup[] = [...groups.entries()].map(
    ([id, rows]) => {
      const name =
        pricingDescription(rows[0].description).split(' · ')[0] ||
        t.contentFallback
      const objectName = rows.find((r) => Boolean(r.objectName))?.objectName ?? null
      const objectId = rows.find((r) => Boolean(r.objectId))?.objectId ?? null
      return {
        id,
        rows,
        name,
        objectKey: objectId || objectName || '__default__',
        objectName,
      }
    },
  )

  const objectGroupsMap = new Map<string, ObjectGroup>()
  for (const entry of checklistEntries) {
    const existing = objectGroupsMap.get(entry.objectKey)
    if (existing) {
      existing.items.push(entry)
    } else {
      objectGroupsMap.set(entry.objectKey, {
        key: entry.objectKey,
        objectName: entry.objectName,
        items: [entry],
      })
    }
  }

  const objectGroups = [...objectGroupsMap.values()]
  const hasNamedObjects = objectGroups.some((g) => Boolean(g.objectName))
  const showPartBanners =
    checklistEntries.length > 0 && (hasNamedObjects || orderLevel.length > 0)
  const part1Total = checklistEntries.reduce(
    (total, entry) => total + sumRows(entry.rows),
    0,
  )
  const part2Total = sumRows(orderLevel)

  const renderSubRow = (
    row: CustomerQuote['items'][number],
    indexLabel: string,
    checklistName?: string,
  ) => {
    const categoryLabel = t.boqCategoryLabels[row.type] ?? row.type
    return (
      <div
        key={row.id}
        className={`customer-quote-boq-row${row.amount < 0 ? ' is-discount' : ''}`}
        role="listitem"
      >
        <span className="customer-quote-boq-stt">{indexLabel}</span>
        <div className="customer-quote-boq-desc">
          <span className={`customer-quote-boq-tag is-${row.type.toLowerCase()}`}>
            {categoryLabel}
          </span>
          <span className="customer-quote-boq-text">
            {lineText(row, checklistName, t.adjustment)}
          </span>
        </div>
        <span className="customer-quote-boq-qty">{formatQty(row.quantity)}</span>
        <span className="customer-quote-boq-unit">{formatVnd(row.unitPrice)}</span>
        <strong
          className={`customer-quote-boq-amount${row.amount < 0 ? ' is-discount' : ''}`}
        >
          {formatVnd(row.amount)}
        </strong>
      </div>
    )
  }

  const renderChecklistItem = (
    entry: ChecklistGroup,
    sttPrefix: string,
  ) => (
    <details
      key={entry.id}
      className="customer-quote-group customer-quote-boq-item"
      open
    >
      <summary className="customer-quote-boq-summary">
        <div className="customer-quote-boq-item-head">
          <span className="customer-quote-boq-stt">{sttPrefix}</span>
          <strong className="customer-quote-boq-item-title" title={entry.name}>
            {entry.name}
          </strong>
          <b className="customer-quote-boq-amount">{formatVnd(sumRows(entry.rows))}</b>
        </div>
      </summary>
      <div className="customer-quote-boq-rows" role="list">
        {entry.rows.map((row, idx) =>
          renderSubRow(row, `${sttPrefix}.${idx + 1}`, entry.name),
        )}
      </div>
    </details>
  )

  return (
    <div className="customer-quote-groups customer-quote-boq">
      {checklistEntries.length > 0 ? (
        <>
          {showPartBanners ? (
            <div className="customer-quote-boq-part">
              <span className="customer-quote-boq-stt">I</span>
              <strong>{t.boqPart1Title}</strong>
              <span />
              <span />
              <b className="customer-quote-boq-amount">{formatVnd(part1Total)}</b>
            </div>
          ) : null}

          {hasNamedObjects
            ? objectGroups.map((objGroup, objIndex) => {
                const objTotal = objGroup.items.reduce(
                  (total, entry) => total + sumRows(entry.rows),
                  0,
                )
                return (
                  <div
                    key={objGroup.key}
                    className="customer-quote-boq-object-block"
                  >
                    <div className="customer-quote-boq-object">
                      <span className="customer-quote-boq-stt">
                        I.{objIndex + 1}
                      </span>
                      <div className="customer-quote-boq-object-title">
                        <span className="customer-quote-boq-object-badge">
                          {t.boqObjectBadge}
                        </span>
                        <strong>{objGroup.objectName ?? t.contentFallback}</strong>
                        <span className="customer-quote-boq-object-count">
                          {t.boqItemUnitLabel(objGroup.items.length)}
                        </span>
                      </div>
                      <b className="customer-quote-boq-amount">
                        {formatVnd(objTotal)}
                      </b>
                    </div>
                    {objGroup.items.map((entry, ciIndex) =>
                      renderChecklistItem(entry, `${objIndex + 1}.${ciIndex + 1}`),
                    )}
                  </div>
                )
              })
            : checklistEntries.map((entry, ciIndex) =>
                renderChecklistItem(entry, String(ciIndex + 1)),
              )}
        </>
      ) : null}

      {orderLevel.length > 0 ? (
        <>
          {showPartBanners ? (
            <div className="customer-quote-boq-part">
              <span className="customer-quote-boq-stt">II</span>
              <strong>{t.boqPart2Title}</strong>
              <span />
              <span />
              <b className="customer-quote-boq-amount">{formatVnd(part2Total)}</b>
            </div>
          ) : null}

          {orderLevel.length === 1 ? (
            <div className="customer-quote-group customer-quote-group--static customer-quote-boq-order-single">
              {renderSubRow(orderLevel[0], showPartBanners ? 'II.1' : '1')}
            </div>
          ) : (
            <details
              className="customer-quote-group customer-quote-boq-item"
              open
            >
              <summary className="customer-quote-boq-summary">
                <div className="customer-quote-boq-item-head">
                  <span className="customer-quote-boq-stt">II</span>
                  <strong className="customer-quote-boq-item-title">
                    {t.perOrder}
                  </strong>
                  <b className="customer-quote-boq-amount">{formatVnd(part2Total)}</b>
                </div>
              </summary>
              <div className="customer-quote-boq-rows" role="list">
                {orderLevel.map((row, idx) =>
                  renderSubRow(row, `II.${idx + 1}`),
                )}
              </div>
            </details>
          )}
        </>
      ) : null}
    </div>
  )
}

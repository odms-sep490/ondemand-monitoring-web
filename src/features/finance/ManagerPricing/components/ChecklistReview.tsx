import { useMemo, useState } from 'react'
import { DownOutlined } from '@ant-design/icons'
import { pricingLabel } from '../../../../shared/lib/pricingPresentation'
import { formatVnd } from '../../../../shared/lib/formatVnd'
import type { ChecklistReviewStatus } from '../../types'
import type { Dispatch, SetStateAction, RefObject } from 'react'
import type { PricingChecklistItem, PricingReview } from '../../types'
import {
  amount,
  initialManagerPrice,
  isManagerPriced,
  liveSystemPrice,
  type Draft,
} from '../pricingHelpers'
import { ChecklistRow } from './ChecklistRow'
import { useI18n } from '../../../../shared/i18n'
import { pricingMessages } from '../pricing.messages'
import { OrderIcon } from '../../../manager/components/common/OrderIcon'

export function ChecklistReview({
  onEditGuidance,
  reviewComplete,
  reviewedCount,
  checklistCount,
  filterLabels,
  filter,
  setFilter,
  visibleItems,
  accepted,
  updateReview,
  draft,
  setDraft,
  dirtyPriceIds,
  dirtyPriceReasonIds,
  priceRange,
  openNote,
  setOpenNote,
  data,
}: {
  onEditGuidance: (item: PricingChecklistItem) => void
  reviewComplete: boolean
  reviewedCount: number
  checklistCount: number
  filterLabels: readonly [
    { readonly key: 'all'; readonly label: string; readonly count: number },
    { readonly key: 'pending'; readonly label: string; readonly count: number },
    {
      readonly key: 'reviewed'
      readonly label: string
      readonly count: number
    },
    {
      readonly key: 'additional'
      readonly label: string
      readonly count: number
    },
  ]
  filter: 'all' | 'pending' | 'reviewed' | 'additional'
  setFilter: Dispatch<
    SetStateAction<'all' | 'pending' | 'reviewed' | 'additional'>
  >
  visibleItems: PricingChecklistItem[]
  accepted: boolean
  updateReview: (
    item: PricingChecklistItem,
    status: ChecklistReviewStatus,
    managerNote?: string,
    duplicateOfItemId?: string | null,
  ) => Promise<void | boolean>
  draft: Draft
  setDraft: Dispatch<SetStateAction<Draft>>
  dirtyPriceIds: RefObject<Set<string>>
  dirtyPriceReasonIds: RefObject<Set<string>>
  priceRange: (system: number) => { min: number; max: number } | null
  openNote: string | null
  setOpenNote: Dispatch<SetStateAction<string | null>>
  data: PricingReview
}) {
  const { t } = useI18n(pricingMessages)
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({})
  const hasObjectGroups = useMemo(
    () =>
      data.checklistItems.some((item) =>
        Boolean(item.objectId || item.objectName),
      ),
    [data.checklistItems],
  )
  const objectGroups = useMemo(() => {
    if (!hasObjectGroups) return []
    const map = new Map<
      string,
      {
        key: string
        label: string
        items: PricingChecklistItem[]
      }
    >()
    for (const item of visibleItems) {
      const key = item.objectId || item.objectName || '__general__'
      const label = item.objectName || t.objectGroupFallback
      const existing = map.get(key)
      if (existing) {
        existing.items.push(item)
      } else {
        map.set(key, { key, label, items: [item] })
      }
    }
    return [...map.values()]
  }, [hasObjectGroups, visibleItems, t.objectGroupFallback])
  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }))
  return (
    <section
      className="odm-or-card finance-panel"
      aria-labelledby="manager-pricing-title"
    >
      <header className="finance-heading">
        <div className="finance-heading-title">
          <span className="finance-heading-icon">
            <OrderIcon name="stack" size={20} />
          </span>
          <div>
            <h2 id="manager-pricing-title">{t.reviewTitle}</h2>
            <p>{t.reviewSubtitle}</p>
          </div>
        </div>
        {data.currentQuote ? (
          <span
            className={`finance-status is-${data.currentQuote.status.toLowerCase()}`}
          >
            v{data.currentQuote.version} ·{' '}
            {pricingLabel(data.currentQuote.status)}
          </span>
        ) : null}
      </header>
      <div className="finance-toolbar">
        <div
          className={`finance-review-progress ${reviewComplete ? 'is-complete' : 'is-pending'}`}
          role="status"
        >
          <strong>{t.reviewedProgress(reviewedCount, checklistCount)}</strong>
          <span className="finance-progress-track">
            <span
              style={{
                width: `${checklistCount ? (reviewedCount / checklistCount) * 100 : 0}%`,
              }}
            />
          </span>
        </div>
        <div
          className="finance-filters"
          role="group"
          aria-label={t.filterGroupAria}
        >
          {filterLabels.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`finance-filter${filter === item.key ? ' is-on' : ''}`}
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
            >
              {item.label} ({item.count})
            </button>
          ))}
        </div>
      </div>
      {hasObjectGroups ? (
        <div
          className="finance-checklist finance-checklist-grouped"
          role="region"
          aria-labelledby="manager-pricing-title"
          tabIndex={0}
        >
          {objectGroups.length === 0 ? (
            <p className="finance-object-empty">{t.emptyFilter}</p>
          ) : (
            objectGroups.map((group) => {
              const isCollapsed = Boolean(collapsedGroups[group.key])
              const groupReviewed = group.items.filter(
                (i) => i.reviewStatus !== 'PENDING',
              ).length
              const groupImages = group.items.reduce(
                (sum, i) => sum + (i.requestedImageCount ?? 0),
                0,
              )
              const groupVideos = group.items.reduce(
                (sum, i) => sum + (i.requestedVideoCount ?? 0),
                0,
              )
              const groupTotal = group.items.reduce((sum, item) => {
                if (
                  item.reviewStatus === 'REJECTED' ||
                  item.reviewStatus === 'DUPLICATE'
                ) {
                  return sum
                }
                const sys = liveSystemPrice(item, data.systemCalculation?.items)
                if (isManagerPriced(item)) {
                  const val =
                    draft.prices[item.id] ?? String(initialManagerPrice(item, sys))
                  return sum + amount(val)
                }
                return sum + sys
              }, 0)
              return (
                <section key={group.key} className="finance-object-group">
                  <button
                    type="button"
                    className="finance-object-group__header"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleGroup(group.key)}
                  >
                    <div className="finance-object-group__title">
                      <span className="finance-object-group__icon">
                        <OrderIcon name="target" size={16} />
                      </span>
                      <strong>{group.label}</strong>
                    </div>
                    <div className="finance-object-group__meta">
                      <span
                        className={`finance-object-group__pill ${
                          groupReviewed === group.items.length
                            ? 'is-complete'
                            : 'is-pending'
                        }`}
                      >
                        {t.objectGroupSummary(group.items.length, groupReviewed)}
                      </span>
                      {groupImages + groupVideos > 0 ? (
                        <span className="finance-object-group__pill">
                          {t.customerRequested(groupImages, groupVideos)}
                        </span>
                      ) : null}
                      {groupTotal > 0 ? (
                        <span className="finance-object-group__price">
                          {formatVnd(groupTotal)}
                        </span>
                      ) : null}
                      <span
                        className={`finance-object-group__toggle${isCollapsed ? '' : ' is-open'}`}
                        aria-hidden="true"
                      >
                        <DownOutlined />
                      </span>
                    </div>
                  </button>
                  {!isCollapsed ? (
                    <div className="finance-object-group__body">
                      {group.items.map((item, idx) => (
                        <ChecklistRow
                          key={item.id}
                          item={item}
                          rowIndex={idx + 1}
                          hideObjectTag
                          minimal
                          onEditGuidance={onEditGuidance}
                          data={data}
                          accepted={accepted}
                          updateReview={updateReview}
                          draft={draft}
                          setDraft={setDraft}
                          dirtyPriceIds={dirtyPriceIds}
                          dirtyPriceReasonIds={dirtyPriceReasonIds}
                          priceRange={priceRange}
                          openNote={openNote}
                          setOpenNote={setOpenNote}
                        />
                      ))}
                    </div>
                  ) : null}
                </section>
              )
            })
          )}
        </div>
      ) : (
        <div
          className="finance-checklist finance-checklist-scroll"
          role="region"
          aria-labelledby="manager-pricing-title"
          tabIndex={0}
        >
          <div className="finance-table-head" aria-hidden="true">
            <span>#</span>
            <span>{t.colContent}</span>
            <span>{t.colPricing}</span>
            <span>{t.colSurcharge}</span>
            <span>{t.colStatus}</span>
            <span>{t.colNote}</span>
          </div>
          {visibleItems.map((item) => (
            <ChecklistRow
              key={item.id}
              item={item}
              onEditGuidance={onEditGuidance}
              data={data}
              accepted={accepted}
              updateReview={updateReview}
              draft={draft}
              setDraft={setDraft}
              dirtyPriceIds={dirtyPriceIds}
              dirtyPriceReasonIds={dirtyPriceReasonIds}
              priceRange={priceRange}
              openNote={openNote}
              setOpenNote={setOpenNote}
            />
          ))}
        </div>
      )}
    </section>
  )
}

import type { OrderChecklistSnapshot } from '../../../types/orders'
import type { ExecutionPlan } from '../../../types/planning'
import { OrderIcon } from '../../../components/common/OrderIcon'
import { useI18n } from '../../../../../shared/i18n'
import { missionChecklistSelectionMessages } from './MissionChecklistSelectionCard.messages'
import { localizePlanningScopeLabel } from '../../OrderReview/components/planningScopeLabel'

interface MissionChecklistSelectionCardProps {
  items: OrderChecklistSnapshot[]
  plan: ExecutionPlan | null
  selectedIds: string[]
  onToggle: (id: string) => void
  onSelectAll: () => void
  onSelectUncovered: () => void
  onDeselectAll: () => void
  error?: string
  disabled?: boolean
}

export function MissionChecklistSelectionCard({
  items,
  plan,
  selectedIds,
  onToggle,
  onSelectAll,
  onSelectUncovered,
  onDeselectAll,
  error,
  disabled = false,
}: MissionChecklistSelectionCardProps) {
  const { t, lang } = useI18n(missionChecklistSelectionMessages)
  const uncoveredItemIds = plan?.coverage.uncoveredItemIds ?? []
  const hasUncovered = items.some(
    (item) =>
      uncoveredItemIds.includes(item.id) ||
      !plan?.missions.some((mission) =>
        mission.checklistItemIds?.includes(item.id),
      ),
  )
  const showRepeatHint = Boolean(
    plan && items.length > 0 && !hasUncovered && selectedIds.length === 0,
  )
  const hasObjectGrouping = items.some((item) => Boolean(item.objectName?.trim()))
  const objectGroups = (() => {
    const map = new Map<
      string,
      { label: string; rows: OrderChecklistSnapshot[] }
    >()
    for (const item of items) {
      const label =
        item.objectName?.trim() || (hasObjectGrouping ? t.otherObject : '')
      const existing = map.get(label)
      if (existing) existing.rows.push(item)
      else map.set(label, { label, rows: [item] })
    }
    return [...map.values()]
  })()

  function toggleObjectGroup(rows: OrderChecklistSnapshot[]) {
    if (disabled) return
    const allChecked = rows.every((entry) => selectedIds.includes(entry.id))
    for (const entry of rows) {
      const checked = selectedIds.includes(entry.id)
      if (allChecked ? checked : !checked) {
        onToggle(entry.id)
      }
    }
  }

  return (
    <section className="odm-or-card odm-mission-checklist-selection-card odm-plan-checklists">
      <header className="odm-or-card-head odm-checklist-selection-head">
        <div className="odm-checklist-title-wrap">
          <span className="odm-or-card-title">
            <OrderIcon name="check" size={18} />
            {t.title}
          </span>
          <span className="odm-checklist-count-badge">
            {t.selectedCount(selectedIds.length, items.length)}
          </span>
        </div>
        {disabled ? (
          <span className="odm-checklist-locked-badge">{t.lockedScope}</span>
        ) : (
          <div className="odm-checklist-quick-actions">
            <button
              type="button"
              className="odm-btn odm-btn-sm"
              onClick={onSelectAll}
              title={t.selectAllTitle}
            >
              {t.selectAll}
            </button>
            {hasUncovered && (
              <button
                type="button"
                className="odm-btn odm-btn-sm odm-btn-highlight"
                onClick={onSelectUncovered}
                title={t.selectUncoveredTitle}
              >
                {t.selectUncovered}
              </button>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                className="odm-btn odm-btn-sm"
                onClick={onDeselectAll}
                title={t.deselectTitle}
              >
                {t.deselect}
              </button>
            )}
          </div>
        )}
      </header>

      <div className="odm-or-card-body odm-checklist-selection-body">
        {showRepeatHint && (
          <p className="odm-checklist-repeat-hint" role="note">
            {t.allAssignedHint}
          </p>
        )}
        {items.length === 0 ? (
          <div className="odm-checklist-empty-note">
            <p>{t.empty}</p>
          </div>
        ) : (
          <div className="odm-checklist-items-grid mgr-scroll-list">
            {objectGroups.map((group) => {
              const selectedInGroup = group.rows.filter((entry) =>
                selectedIds.includes(entry.id),
              ).length
              const allInGroup = selectedInGroup === group.rows.length
              return (
                <div
                  key={`obj-group-${group.label || 'default'}`}
                  className={
                    group.label ? 'odm-checklist-object-group' : undefined
                  }
                >
                  {group.label && (
                    <div className="odm-checklist-object-head">
                      <div className="odm-checklist-object-title">
                        <strong>{group.label}</strong>
                        <span>
                          {t.objectCount(selectedInGroup, group.rows.length)}
                        </span>
                      </div>
                      {!disabled && (
                        <button
                          type="button"
                          className="odm-btn odm-btn-sm"
                          onClick={() => toggleObjectGroup(group.rows)}
                        >
                          {allInGroup ? t.deselectObject : t.selectObject}
                        </button>
                      )}
                    </div>
                  )}
                  {group.rows.map((item) => {
                    const isChecked = selectedIds.includes(item.id)
                    const assignedMission = plan?.missions.find((m) =>
                      m.checklistItemIds?.includes(item.id),
                    )
                    const isUncovered =
                      !assignedMission || uncoveredItemIds.includes(item.id)
                    const assignedScopeLabel = assignedMission?.scopeLabel
                      ? localizePlanningScopeLabel(
                          assignedMission.scopeLabel,
                          lang,
                        )
                      : t.otherMission
                    const displayDesc =
                      item.customerRequestDescription || item.description

                    return (
                      <label
                        key={item.id}
                        className={`odm-checklist-select-item ${
                          isChecked ? 'is-selected' : ''
                        } ${isUncovered ? 'is-uncovered' : 'is-assigned'}`}
                      >
                        <input
                          type="checkbox"
                          className="odm-checklist-checkbox"
                          checked={isChecked}
                          disabled={disabled}
                          onChange={() => onToggle(item.id)}
                        />
                        <div className="odm-checklist-item-content">
                          <div className="odm-checklist-item-header">
                            <strong className="odm-checklist-item-title">
                              {item.content}
                            </strong>
                            <div className="odm-checklist-badges">
                              {isUncovered ? (
                                <span className="odm-badge odm-badge-uncovered">
                                  {t.uncovered}
                                </span>
                              ) : (
                                <span className="odm-badge odm-badge-assigned">
                                  {t.assigned(assignedScopeLabel)}
                                </span>
                              )}
                              <span className="odm-badge odm-badge-source">
                                {item.sourceType === 'SERVICE_TEMPLATE'
                                  ? t.sourceTemplate
                                  : item.sourceType === 'CUSTOMER_SELECTED'
                                    ? t.sourceSuggested
                                    : t.sourceCustom}
                              </span>
                            </div>
                          </div>

                          {displayDesc && (
                            <p className="odm-checklist-item-desc">
                              {displayDesc}
                            </p>
                          )}

                          <div className="odm-checklist-item-meta">
                            {item.requiredEvidenceType && (
                              <span>
                                {t.evidenceType}{' '}
                                <strong>
                                  {t.evidenceTypes[item.requiredEvidenceType] ??
                                    item.requiredEvidenceType}
                                </strong>
                              </span>
                            )}
                            {item.minimumEvidenceCount !== undefined &&
                              item.minimumEvidenceCount > 0 && (
                                <span>
                                  · {t.minEvidence(item.minimumEvidenceCount)}
                                </span>
                              )}
                            {(item.minimumImageCount ?? 0) > 0 && (
                              <span>
                                · {t.images(item.minimumImageCount ?? 0)}
                              </span>
                            )}
                            {(item.minimumVideoCount ?? 0) > 0 && (
                              <span>
                                · {t.videos(item.minimumVideoCount ?? 0)}
                              </span>
                            )}
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}

        {error && (
          <p className="odm-checklist-error-msg" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}

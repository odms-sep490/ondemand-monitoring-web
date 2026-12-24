import { useI18n } from '../../../../../shared/i18n'
import type { AuditAction, AuditOutcome } from '../../../types/auditLog'
import { AUDIT_ACTIONS, auditActionMessages } from '../auditActions'
import { auditFiltersMessages } from './AuditFilters.messages'

export type AuditFilterState = {
  actorQuery: string
  action: AuditAction | ''
  entityType: string
  from: string
  to: string
  q: string
  entityId: string
  actorRole: string
  outcome: AuditOutcome | ''
}

export const EMPTY_AUDIT_FILTERS: AuditFilterState = {
  actorQuery: '',
  action: '',
  entityType: '',
  from: '',
  to: '',
  q: '',
  entityId: '',
  actorRole: '',
  outcome: '',
}

export const AUDIT_ROLES = ['ADMIN', 'MANAGER', 'OPERATOR', 'CUSTOMER', 'FINANCE', 'SYSTEM'] as const

type Props = {
  value: AuditFilterState
  onChange: (next: AuditFilterState) => void
}

export function AuditFilters({ value, onChange }: Props) {
  const { t } = useI18n(auditFiltersMessages)
  const { t: actions } = useI18n(auditActionMessages)
  return (
    <div className="odm-adm-account-filters">
      <input
        className="odm-inp odm-adm-account-select"
        type="search"
        aria-label={t.searchAria}
        placeholder={t.searchPlaceholder}
        value={value.q}
        onChange={(e) => onChange({ ...value, q: e.target.value })}
      />
      <input
        className="odm-inp odm-adm-account-select"
        aria-label={t.actorAria}
        placeholder={t.actorPlaceholder}
        value={value.actorQuery}
        onChange={(e) => onChange({ ...value, actorQuery: e.target.value })}
      />
      <select
        className="odm-inp odm-adm-account-select"
        aria-label={t.actionAria}
        value={value.action}
        onChange={(e) =>
          onChange({ ...value, action: e.target.value as AuditAction | '' })
        }
      >
        <option value="">{t.allActions}</option>
        {AUDIT_ACTIONS.map((a) => (
          <option key={a} value={a}>
            {actions[a]}
          </option>
        ))}
      </select>
      <input
        className="odm-inp odm-adm-account-select"
        aria-label={t.entityTypeAria}
        placeholder={t.entityTypePlaceholder}
        value={value.entityType}
        onChange={(e) => onChange({ ...value, entityType: e.target.value })}
      />
      <input
        className="odm-inp odm-adm-account-select"
        aria-label={t.entityIdAria}
        placeholder={t.entityIdPlaceholder}
        value={value.entityId}
        onChange={(e) => onChange({ ...value, entityId: e.target.value })}
      />
      <select
        className="odm-inp odm-adm-account-select"
        aria-label={t.roleAria}
        value={value.actorRole}
        onChange={(e) => onChange({ ...value, actorRole: e.target.value })}
      >
        <option value="">{t.allRoles}</option>
        {AUDIT_ROLES.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
      </select>
      <select
        className="odm-inp odm-adm-account-select"
        aria-label={t.outcomeAria}
        value={value.outcome}
        onChange={(e) => onChange({ ...value, outcome: e.target.value as AuditOutcome | '' })}
      >
        <option value="">{t.allOutcomes}</option>
        <option value="SUCCESS">{t.success}</option>
        <option value="FAILURE">{t.failure}</option>
      </select>
      <input
        className="odm-inp odm-adm-account-select"
        type="date"
        aria-label={t.fromAria}
        value={value.from}
        onChange={(e) => onChange({ ...value, from: e.target.value })}
      />
      <input
        className="odm-inp odm-adm-account-select"
        type="date"
        aria-label={t.toAria}
        value={value.to}
        onChange={(e) => onChange({ ...value, to: e.target.value })}
      />
      <button
        type="button"
        className="odm-btn"
        onClick={() => onChange(EMPTY_AUDIT_FILTERS)}
        disabled={Object.values(value).every((v) => !v)}
      >
        {t.reset}
      </button>
    </div>
  )
}

import { useState } from 'react'

import {
  ErrorState,
  LoadingState,
} from '../../../../shared/components/odm/StateView'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../shared/i18n'
import { adminApi } from '../../api/adminApi'
import { EmptyState } from '../../../../shared/components/ui'
import { PageHeader } from '../../../../shared/components/ui'
import { TableCard } from '../../../../shared/components/ui'
import type { AuditEntry } from '../../types/auditLog'
import { AuditDetailModal } from './components/AuditDetailModal'
import {
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
  type AuditFilterState,
} from './components/AuditFilters'
import { AuditPager } from './components/AuditPager'
import { AuditTable } from './components/AuditTable'
import { auditLogPageMessages } from './AuditLogPage.messages'

const PAGE_SIZE = 10

function extraFilters(filters: AuditFilterState) {
  return {
    q: filters.q.trim() || undefined,
    entityId: filters.entityId.trim() || undefined,
    actorRole: filters.actorRole || undefined,
    outcome: filters.outcome || undefined,
  }
}

export function AuditLogPage() {
  const { t } = useI18n(auditLogPageMessages)
  const [filters, setFilters] = useState<AuditFilterState>(EMPTY_AUDIT_FILTERS)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<AuditEntry | null>(null)

  const { data, loading, error, reload } = useApiQuery(
    (signal) =>
      adminApi.listAuditLog(
        {
          actorQuery: filters.actorQuery.trim() || undefined,
          action: filters.action || undefined,
          entityType: filters.entityType || undefined,
          from: filters.from || undefined,
          to: filters.to || undefined,
          ...extraFilters(filters),
          page,
          limit: PAGE_SIZE,
        },
        signal,
      ),
    [filters, page],
  )

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)

  async function exportCsv() {
    setExporting(true)
    setExportError(false)
    try {
      const blob = await adminApi.exportAuditLog({
        actorQuery: filters.actorQuery.trim() || undefined,
        action: filters.action || undefined,
        entityType: filters.entityType || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        ...extraFilters(filters),
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'audit-log.csv'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      setExportError(true)
    } finally {
      setExporting(false)
    }
  }

  const totalPages = data ? Math.ceil(data.total / data.limit) : 1

  return (
    <div>
      <PageHeader
        title={t.title}
        subtitle={
          <>
            {t.subtitle}
            {data && (
              <>
                {' · '}{t.totalRecords}: <strong>{data.total}</strong>
              </>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              className="odm-btn"
              onClick={() => void exportCsv()}
              disabled={exporting || !data || data.total === 0}
            >
              {exporting ? t.exporting : t.exportCsv}
            </button>
            <button
              type="button"
              className="odm-btn"
              onClick={reload}
              disabled={loading}
            >
              {loading ? t.refreshing : t.refresh}
            </button>
          </>
        }
      />
      <AuditFilters
        value={filters}
        onChange={(next) => {
          setFilters(next)
          setPage(1)
        }}
      />
      {exportError && (
        <p className="odm-field-error" role="alert">
          {t.exportFailed}
        </p>
      )}
      {loading && !data && <LoadingState />}
      {!loading && !data && <ErrorState error={error} onRetry={reload} />}
      {data && data.items.length === 0 && (
        <EmptyState title={t.emptyTitle} description={t.emptyDescription} />
      )}
      {data && data.items.length > 0 && (
        <TableCard
          footer={
            <AuditPager
              page={page}
              totalPages={totalPages}
              total={data.total}
              onPage={setPage}
            />
          }
        >
          <AuditTable items={data.items} onView={setSelected} />
        </TableCard>
      )}
      {selected && (
        <AuditDetailModal entry={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}

import { KpiCard } from './KpiCard'
import { missionListPageMessages } from '../MissionListPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { OperatorKpis } from '../../../lib/computeKpis'

export function KpiRow({
  kpis,
}: {
  kpis: OperatorKpis
}) {
  const { t } = useI18n(missionListPageMessages)
  return (
    <div className="odm-opr-kpi-grid">
      <KpiCard
        dotColor="var(--yellow-dot)"
        label={t.kpi.pending}
        value={kpis.pendingCount}
      />
      <KpiCard
        dotColor="var(--blue-dot)"
        label={t.kpi.upcoming}
        value={kpis.upcomingCount}
      />
      <KpiCard
        dotColor="var(--orange-dot)"
        label={t.kpi.active}
        value={kpis.activeCount}
      />
      <KpiCard
        dotColor="var(--green-dot)"
        label={t.kpi.completed}
        value={kpis.completedCount}
      />
    </div>
  )
}

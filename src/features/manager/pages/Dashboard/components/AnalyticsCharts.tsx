import type { ReactNode } from 'react'

import { CardComponent } from '../../../../../shared/components/antd'
import { useI18n } from '../../../../../shared/i18n'
import { managerHref } from '../../../routes'
import type { ManagerDashboardData } from '../../../types/dashboard'
import { dashboardPageMessages } from '../DashboardPage.messages'
import { statusLabel } from '../dashboardHelpers'
import { DashboardEmptyState } from './DashboardEmptyState'
import { BarChartCard } from './charts/BarChartCard'
import { DonutChart } from './charts/DonutChart'
import { RadarStatusChart } from './charts/RadarStatusChart'

function getOrderStatusPoints(
  data: ManagerDashboardData,
  labels: (typeof dashboardPageMessages)['vi']['analytics'],
) {
  return data.orderStatusDistribution.map((point) => ({
    key: point.key,
    label: labels.statusLabels[point.key] ?? statusLabel(point.key),
    value: point.count,
  }))
}

export function OrderStatusCard({
  data,
  available,
}: {
  data: ManagerDashboardData
  available: boolean
}) {
  const { t, locale } = useI18n(dashboardPageMessages)
  const analytics = t.analytics
  const points = getOrderStatusPoints(data, analytics)
  const vi = locale.startsWith('vi')

  return (
    <CardComponent
      className="mgr-order-status-card"
      title={analytics.orderStatusTitle}
    >
      {!available ? (
        <DashboardEmptyState
          variant="NO_DATA"
          title={analytics.unavailable}
          className="mgr-chart-empty"
        />
      ) : (
        <DonutChart
          points={points}
          centerCaption={vi ? 'đơn hàng' : 'orders'}
          empty={analytics.orderStatusEmpty}
          ariaLabel={analytics.totalAria}
          onSelect={() => {
            window.location.hash = managerHref({ screen: 'orderQueue' })
          }}
        />
      )}
    </CardComponent>
  )
}

export function MissionStatusCard({
  data,
  available,
}: {
  data: ManagerDashboardData
  available: boolean
}) {
  const { t, lang } = useI18n(dashboardPageMessages)
  const analytics = t.analytics
  const points = data.missionStatusDistribution.map(({ key, count }) => ({
    key,
    label: analytics.statusLabels[key] ?? statusLabel(key),
    value: count,
  }))

  return (
    <CardComponent
      title={analytics.missionStatusTitle}
      extra={
        <a className="mgr-card-link" href={managerHref({ screen: 'missions' })}>
          {lang === 'vi' ? 'Xem nhiệm vụ' : 'View missions'}
        </a>
      }
    >
      {available ? (
        <DonutChart
          points={points}
          centerCaption={lang === 'vi' ? 'nhiệm vụ' : 'missions'}
          empty={analytics.missionStatusEmpty}
          ariaLabel={(total) => `${analytics.missionStatusTitle}: ${analytics.totalAria(total)}`}
        />
      ) : (
        <DashboardEmptyState
          variant="NO_DATA"
          title={analytics.unavailable}
          className="mgr-chart-empty"
        />
      )}
    </CardComponent>
  )
}

export function AnalyticsCharts({
  data,
  available,
  scope,
}: {
  data: ManagerDashboardData
  available: boolean
  scope?: 'orders'
}) {
  const { t } = useI18n(dashboardPageMessages)
  const c = t.analytics
  const adj = data.priceAdjustmentSummary
  const adjTotal = adj.approvedAtSystemPrice + adj.adjustedByManager
  const orderStatusPoints = getOrderStatusPoints(data, c)
  const additionalServicePoints = data.additionalServiceDistribution.map(
    (p) => ({
      key: p.key,
      label: c.statusLabels[p.key] ?? statusLabel(p.key),
      value: p.count,
    }),
  )
  const missionStatusPoints = data.missionStatusDistribution.map((p) => ({
    key: p.key,
    label: c.statusLabels[p.key] ?? statusLabel(p.key),
    value: p.count,
  }))
  const charts: ReactNode[] = []
  const hasOrderStatusData = orderStatusPoints.some((point) => point.value > 0)
  const servicePoints = data.serviceDistribution.map((point) => ({
    label: point.serviceName,
    value: point.count,
  }))
  const hasServiceData = servicePoints.some((point) => point.value > 0)

  if (hasOrderStatusData) {
    charts.push(
      <OrderStatusCard key="order-status" data={data} available={available} />,
    )
  }

  if (hasServiceData) {
    charts.push(
      <CardComponent key="services" title={c.servicesTitle}>
        <BarChartCard
          points={servicePoints}
          empty={c.servicesEmpty}
          ariaLabel={c.barAria}
        />
      </CardComponent>,
    )
  }

  if (adjTotal > 0) {
    charts.push(
      <CardComponent key="price-adjustments" title={c.adjustmentTitle}>
        <BarChartCard
          points={[
            { label: c.adjustmentSystem, value: adj.approvedAtSystemPrice },
            { label: c.adjustmentManager, value: adj.adjustedByManager },
          ]}
          empty={c.adjustmentEmpty}
          ariaLabel={c.barAria}
        />
        <div className="mgr-adjust-note">
          <strong>
            {Math.round((adj.adjustedByManager * 100) / adjTotal)}%
          </strong>{' '}
          {c.adjustmentManager}
        </div>
      </CardComponent>,
    )
  }

  if (additionalServicePoints.some((point) => point.value > 0)) {
    charts.push(
      <CardComponent
        key="additional-services"
        title={c.additionalServicesTitle}
      >
        <DonutChart
          points={additionalServicePoints}
          empty={c.additionalServicesEmpty}
          ariaLabel={c.totalAria}
        />
      </CardComponent>,
    )
  }

  if (
    scope !== 'orders' &&
    missionStatusPoints.some((point) => point.value > 0)
  ) {
    charts.push(
      <CardComponent key="mission-status" title={c.missionStatusTitle}>
        {missionStatusPoints.filter((point) => point.value > 0).length >= 3 ? (
          <RadarStatusChart
            points={missionStatusPoints}
            empty={c.missionStatusEmpty}
            ariaLabel={c.missionStatusTitle}
          />
        ) : (
          <DonutChart
            points={missionStatusPoints}
            empty={c.missionStatusEmpty}
            ariaLabel={c.totalAria}
          />
        )}
      </CardComponent>,
    )
  }

  return (
    <section aria-label={c.title} className="mgr-analytics">
      {charts.length > 0 ? (
        <div className="mgr-analytics-list">{charts}</div>
      ) : (
        <p className="mgr-empty-line mgr-analytics-empty" role="status">
          {available ? c.emptySummary : c.unavailable}
        </p>
      )}
    </section>
  )
}

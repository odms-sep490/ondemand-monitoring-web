import { StackedBarChart } from './charts/StackedBarChart'
import type { ReactNode } from 'react'
import { Alert, DatePicker, Skeleton } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'

import { CardComponent } from '../../../../../shared/components/antd'
import { useI18n } from '../../../../../shared/i18n'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { managerApi } from '../../../api/dashboardApi'
import type { DashboardRange } from './DashboardHeader'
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
        <>
          <p className="mgr-muted">
            {vi
              ? 'Trạng thái hiện tại của các đơn được tạo trong kỳ đã chọn.'
              : 'Current status of orders created in the selected period.'}
          </p>
          <DonutChart
            points={points}
            centerCaption={vi ? 'đơn hàng' : 'orders'}
            empty={analytics.orderStatusEmpty}
            ariaLabel={analytics.totalAria}
            onSelect={() => {
              window.location.hash = managerHref({ screen: 'orderQueue' })
            }}
          />
        </>
      )}
    </CardComponent>
  )
}

export function OrderTrendCard({
  data,
  available,
  range = '30D',
  entity = 'orders',
}: {
  data: ManagerDashboardData
  available: boolean
  range?: DashboardRange
  entity?: 'orders' | 'missions'
}) {
  const { t, locale } = useI18n(dashboardPageMessages)
  const analytics = t.analytics
  const [dateRange, setDateRange] = useState<[string, string] | null>(null)
  const vi = locale.startsWith('vi')
  const mission = entity === 'missions'
  const noun = mission ? (vi ? 'nhiệm vụ' : 'missions') : (vi ? 'đơn hàng' : 'orders')
  const emptyTitle = vi ? `Chưa có ${noun} trong kỳ đã chọn.` : `No ${noun} in the selected period.`
  const customQuery = useApiQuery(
    async (signal) => {
      if (!dateRange) return null
      const response = await managerApi.getDashboard('CUSTOM', signal, {
        from: dateRange[0],
        to: dateRange[1],
      })
      return (mission ? response.missionTrend : response.orderTrend) ?? []
    },
    [dateRange?.[0], dateRange?.[1], data.generatedAt],
  )
  const weekly = !dateRange && range === '90D'
  const points = (dateRange ? (customQuery.data ?? []) : mission ? data.missionTrend : data.orderTrend).map(
    (point) => ({
      label: new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(new Date(point.periodStart)),
      completed: point.completed,
      rejected: 'rejected' in point ? point.rejected : 0,
      failed: 'failed' in point ? point.failed : 0,
      cancelled: point.cancelled ?? 0,
      incomplete: point.incomplete ?? 0,
    }),
  )

  return (
    <CardComponent
      className="mgr-order-trend-card"
      title={vi
        ? `Trạng thái ${noun} theo ${weekly ? 'tuần' : 'ngày'}`
        : `${mission ? 'Mission' : 'Order'} statuses by ${weekly ? 'week' : 'day'}`}
      extra={
        <DatePicker.RangePicker
          size="small"
          allowClear
          placement="bottomRight"
          getPopupContainer={() => document.body}
          classNames={{ popup: { root: 'mgr-range-picker-dropdown' } }}
          format="DD/MM/YYYY"
          value={dateRange ? [dayjs(dateRange[0]), dayjs(dateRange[1])] : null}
          disabledDate={(date) => date.isAfter(dayjs(), 'day')}
          placeholder={vi ? ['Từ ngày', 'Đến ngày'] : ['From', 'To']}
          onChange={(dates) =>
            setDateRange(
              dates?.[0] && dates[1]
                ? [dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')]
                : null,
            )
          }
        />
      }
    >
      {dateRange && customQuery.loading ? (
        <Skeleton active paragraph={{ rows: 3 }} />
      ) : dateRange && customQuery.error ? (
        <Alert
          type="error"
          showIcon
          message={
            vi
              ? 'Không tải được thống kê. Hãy thử lại hoặc chọn khoảng tối đa 366 ngày.'
              : 'Could not load statistics. Retry or select a range of up to 366 days.'
          }
          action={
            <button
              type="button"
              className="mgr-card-link"
              onClick={customQuery.reload}
            >
              {vi ? 'Thử lại' : 'Retry'}
            </button>
          }
        />
      ) : !available && !dateRange ? (
        <DashboardEmptyState
          variant="NO_DATA"
          title={analytics.unavailable}
          className="mgr-chart-empty"
        />
      ) : points.length === 0 ? (
        <DashboardEmptyState
          variant={dateRange ? 'NO_DATA_FOR_FILTER' : 'NO_DATA'}
          title={
            dateRange
              ? vi
                ? `Không có ${noun} trong khoảng ngày đã chọn.`
                : `No ${noun} in the selected date range.`
              : emptyTitle
          }
          description={
            vi
              ? 'Thay đổi bộ lọc thời gian phía trên (7 / 30 / 90 ngày) để xem các kỳ có dữ liệu.'
              : 'Adjust the period filter above (7 / 30 / 90 days) to inspect periods with recorded data.'
          }
          actionLabel={
            dateRange ? (vi ? 'Xóa lọc ngày' : 'Clear date filter') : undefined
          }
          onAction={dateRange ? () => setDateRange(null) : undefined}
          className="mgr-chart-empty"
        />
      ) : (
        <>
          <p className="mgr-muted mgr-order-trend-note">
            {vi
              ? `${points.reduce((sum, point) => sum + point.completed + point.incomplete + point.rejected + point.cancelled + point.failed, 0)} ${noun}. Trạng thái hiện tại theo ngày tạo.`
              : `${points.reduce((sum, point) => sum + point.completed + point.incomplete + point.rejected + point.cancelled + point.failed, 0)} ${noun}. Current status by creation date.`}
            {weekly &&
              (vi
                ? ' Mỗi cột là tuần bắt đầu vào ngày được ghi.'
                : ' Each bar represents the week starting on the labeled date.')}
          </p>
          <StackedBarChart
            data={points}
            dataKeys={[
              {
                key: 'completed',
                label: analytics.trendCompleted,
                color: '#10B981',
              },
              {
                key: 'incomplete',
                label: analytics.trendIncomplete,
                color: '#F59E0B',
              },
              ...(mission
                ? [
                    { key: 'failed', label: vi ? 'Thất bại' : 'Failed', color: '#EF4444' },
                    { key: 'cancelled', label: vi ? 'Đã hủy' : 'Cancelled', color: '#94A3B8' },
                  ]
                : [
                    { key: 'rejected', label: vi ? 'Từ chối' : 'Rejected', color: '#EF4444' },
                    { key: 'cancelled', label: vi ? 'Đã hủy' : 'Cancelled', color: '#94A3B8' },
                  ]),
            ]}
            empty={emptyTitle}
            ariaLabel={vi
              ? `Trạng thái ${noun} theo ngày tạo`
              : `${mission ? 'Mission' : 'Order'} statuses by creation date`}
          />
        </>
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
  const { t, locale } = useI18n(dashboardPageMessages)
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
          centerCaption={locale.startsWith('vi') ? 'hạng mục' : 'items'}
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


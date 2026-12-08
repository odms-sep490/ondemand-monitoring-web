import {
  CalendarOutlined,
  CheckOutlined,
  CloseOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Badge, Button } from 'antd'
import { lazy, Suspense, useState } from 'react'

import { CardComponent } from '../../../../../shared/components/antd'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useLanguage } from '../../../../../shared/i18n'
import { missionsApi } from '../../../api/missionsApi'
import { managerHref } from '../../../routes'
import { MANAGER_COLORS } from '../../../theme/managerTheme'
import type {
  ActiveMission,
  DistributionPoint,
  MissionOverview,
  MissionTrendPoint,
} from '../../../types/dashboard'
import { formatDashboardDate, statusLabel } from '../dashboardHelpers'
import { statusChartColor } from '../dashboardTone'
import { DashboardEmptyState } from './DashboardEmptyState'
import { DonutChart } from './charts/DonutChart'
import { MissionDroneStaticFallback } from './MissionDroneStaticFallback'

const MissionDrone3DStage = lazy(() => import('./MissionDrone3DStage'))

const MAX_VISIBLE_MISSIONS = 6

const MISSION_STATUS_STEP: Record<string, number> = {
  CREATED: 0,
  WAITING_DEPOSIT: 0,
  PLANNING: 0,
  RESOURCE_ASSIGNING: 0,
  PENDING_CONFIRMATION: 0,
  WAITING_OPERATOR_ACCEPTANCE: 0,
  SCHEDULED: 1,
  CONNECTED: 2,
  PREFLIGHT_CHECKING: 2,
  FAILED_PREFLIGHT: 2,
  READY: 3,
  READY_TO_FLY: 3,
  IN_PROGRESS: 4,
  IN_FLIGHT: 4,
  RETURNING: 4,
  POSTFLIGHT_CHECKING: 5,
  AWAITING_REVIEW: 6,
  PENDING_REVIEW: 6,
  PENDING_APPROVAL: 6,
  COMPLETED: 6,
}

const MISSION_STEPS_VI = [
  'Nhận',
  'Sẵn sàng',
  'Trước bay',
  'Bàn giao',
  'Bay',
  'Sau bay',
  'Nghiệm thu',
] as const

const MISSION_STEPS_EN = [
  'Accepted',
  'Ready',
  'Pre-flight',
  'Handover',
  'Flight',
  'Post-flight',
  'Review',
] as const

function DashboardMissionProgress({
  status,
  vi,
  operationStatus,
}: {
  status: string
  operationStatus?: string | null
  vi: boolean
}) {
  const deviceSteps: Record<string, number> = {
    ASSIGNED: 1,
    CONNECTED: 2,
    CONNECTION_LOST: 2,
    PREFLIGHT_CHECKING: 2,
    READY_TO_FLY: 3,
    IN_PROGRESS: 4,
    RETURNING: 4,
    POSTFLIGHT_CHECKING: 5,
    COMPLETED: 6,
  }
  const active = ['AWAITING_REVIEW', 'PENDING_REVIEW', 'COMPLETED'].includes(
    status,
  )
    ? MISSION_STATUS_STEP[status]
    : operationStatus
      ? (deviceSteps[operationStatus] ?? MISSION_STATUS_STEP[status])
      : MISSION_STATUS_STEP[status]
  if (active == null) return null

  const completed = status === 'COMPLETED'
  const failed = status === 'FAILED_PREFLIGHT'
  const labels = vi ? MISSION_STEPS_VI : MISSION_STEPS_EN
  const total = labels.length

  return (
    <div
      className="mgr-dash-mission-progress"
      aria-label={vi ? 'Tiến trình nhiệm vụ' : 'Mission progress'}
    >
      <div className="mgr-dash-mp-head">
        <span className="mgr-dash-mp-title">
          <span className="mgr-dash-mp-kicker">
            {vi ? 'Giai đoạn hiện tại' : 'Current phase'}
          </span>
          <strong className={failed ? 'is-failed' : completed ? 'is-done' : ''}>
            {completed ? (vi ? 'Đã hoàn thành' : 'Completed') : labels[active]}
          </strong>
        </span>
        <span
          className={`mgr-dash-mp-pct${completed ? ' is-done' : failed ? ' is-failed' : ''}`}
        >
          {completed ? '7/7' : `${active + 1}/${total}`}
        </span>
      </div>

      <ol className="mgr-dash-mp-segments">
        {labels.map((label, idx) => {
          const isDone = completed || idx < active
          const isFailed = failed && idx === active
          const isCurrent = !completed && !isFailed && idx === active
          const stateClass = isDone
            ? 'is-done'
            : isFailed
              ? 'is-failed'
              : isCurrent
                ? 'is-current'
                : 'is-upcoming'
          return (
            <li key={label} className={`mgr-dash-mp-seg ${stateClass}`}>
              <span className="mgr-dash-mp-bar" aria-hidden="true" />
              <span className="mgr-dash-mp-seg-label">
                {isDone ? (
                  <CheckOutlined className="mgr-dash-mp-seg-ico" />
                ) : isFailed ? (
                  <CloseOutlined className="mgr-dash-mp-seg-ico" />
                ) : null}
                <span>{label}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function MissionDistributionPanel({
  points,
  available,
}: {
  points: DistributionPoint[]
  available: boolean
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  return (
    <CardComponent
      title={vi ? 'Trạng thái nhiệm vụ' : 'Mission status'}
      className="mgr-ref-distribution"
    >
      {available ? (
        <DonutChart
          points={points.map((p) => ({
            key: p.key,
            label: statusLabel(p.key),
            value: p.count,
          }))}
          centerCaption={vi ? 'nhiệm vụ' : 'missions'}
          empty={
            vi
              ? 'Chưa có nhiệm vụ trong kỳ này.'
              : 'No missions in this period.'
          }
          ariaLabel={(total) => `${total} ${vi ? 'nhiệm vụ' : 'missions'}`}
        />
      ) : (
        <DashboardEmptyState
          variant="NO_DATA"
          title={
            vi ? 'Chưa có dữ liệu trạng thái.' : 'Status data unavailable.'
          }
        />
      )}
    </CardComponent>
  )
}

export function ReferenceMissionPanel({
  missions,
  totalCount,
}: {
  missions?: ActiveMission[]
  overview?: MissionOverview
  totalCount?: number
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const [isExpanded, setIsExpanded] = useState(false)
  const [active3DMissionId, setActive3DMissionId] = useState<string | null>(
    null,
  )
  const recent = useApiQuery(
    (signal) =>
      missions?.length
        ? Promise.resolve({ items: [] })
        : missionsApi.listMissions({ signal }),
    [missions],
  )
  const latest = [...(recent.data?.items ?? [])].sort((a, b) =>
    (b.scheduledStartAt ?? '').localeCompare(a.scheduledStartAt ?? ''),
  )[0]

  const priorityRank = (status: string) =>
    ['IN_FLIGHT', 'IN_PROGRESS', 'RETURNING'].includes(status) ? 0 : 1

  const activeList = missions?.length
    ? [...missions].sort(
        (a, b) => priorityRank(a.status) - priorityRank(b.status),
      )
    : []

  const isFallback = activeList.length === 0 && Boolean(latest)
  const items = activeList.length
    ? activeList
    : latest
      ? [
          {
            missionId: latest.id,
            missionCode: latest.missionCode,
            orderId: '',
            orderCode: '',
            status: latest.status,
            operationStatus: null,
            scheduledStartAt: latest.scheduledStartAt ?? '',
            operatorName: latest.operatorName ?? null,
            droneName: latest.droneName ?? latest.droneCode ?? null,
            attentionRequired: false,
          },
        ]
      : []

  const visibleItems = isExpanded ? items : items.slice(0, MAX_VISIBLE_MISSIONS)
  const hiddenCount = items.length - visibleItems.length
  const missing = recent.loading
    ? vi
      ? 'Đang tải…'
      : 'Loading…'
    : vi
      ? 'Chưa phân công'
      : 'Unassigned'

  return (
    <CardComponent
      title={
        !isFallback
          ? vi
            ? 'Nhiệm vụ đang theo dõi'
            : 'Tracked missions'
          : vi
            ? 'Nhiệm vụ gần nhất'
            : 'Latest mission'
      }
      className="mgr-ref-mission mgr-mission-compact-card"
      extra={
        <div className="mgr-card-extra-group">
          <Badge
            count={isFallback ? items.length : (totalCount ?? items.length)}
            showZero
            color={items.length > 0 ? MANAGER_COLORS.primary : '#94A3B8'}
          />
          <a
            className="mgr-card-link"
            href={managerHref({ screen: 'missions' })}
          >
            {vi ? 'Xem tất cả' : 'View all'}
          </a>
        </div>
      }
    >
      {Boolean(recent.error) && activeList.length === 0 ? (
        <DashboardEmptyState
          variant="ERROR"
          title={
            vi
              ? 'Không tải được nhiệm vụ gần nhất.'
              : 'Could not load the latest mission.'
          }
          actionLabel={vi ? 'Thử lại' : 'Retry'}
          onAction={recent.reload}
        />
      ) : items.length === 0 ? (
        <DashboardEmptyState
          variant="NO_MISSIONS"
          title={
            recent.loading
              ? vi
                ? 'Đang tải nhiệm vụ…'
                : 'Loading mission…'
              : vi
                ? 'Chưa có nhiệm vụ đang chạy'
                : 'No active mission yet'
          }
          description={
            recent.loading
              ? undefined
              : missions
                ? vi
                  ? 'Hệ thống sẵn sàng cho lịch bay tiếp theo. Kiểm tra hàng đợi đơn để lập kế hoạch nhiệm vụ.'
                  : 'Ready for the next flight. Review the order queue to schedule upcoming missions.'
                : vi
                  ? 'Chưa tải được dữ liệu nhiệm vụ.'
                  : 'Mission data unavailable.'
          }
          actionLabel={
            recent.loading
              ? undefined
              : vi
                ? 'Xem danh sách nhiệm vụ'
                : 'View missions'
          }
          actionHref={
            recent.loading ? undefined : managerHref({ screen: 'missions' })
          }
        />
      ) : (
        <>
          {!isFallback && totalCount != null && totalCount > items.length ? (
            <p className="mgr-muted">
              {vi
                ? `Hiển thị ${items.length}/${totalCount} nhiệm vụ đang xử lý.`
                : `Showing ${items.length}/${totalCount} active missions.`}
            </p>
          ) : null}
          {isFallback ? (
            <p className="mgr-mission-subnote mgr-mission-fallback-note">
              {vi
                ? 'Hiển thị nhiệm vụ gần nhất do hiện không có nhiệm vụ đang xử lý.'
                : 'Showing the latest mission because there are no active missions.'}
            </p>
          ) : null}
          <div className="mgr-scroll-list">
            <ul className="m-0 list-none p-0">
              {visibleItems.map((m, idx) => {
                const accent = statusChartColor(m.status)
                const isLive =
                  m.status === 'IN_PROGRESS' &&
                  ['IN_PROGRESS', 'RETURNING'].includes(m.operationStatus ?? '')
                // Keep at most 1 active WebGL context across all visible mission cards
                const is3DActive = active3DMissionId
                  ? active3DMissionId === m.missionId
                  : idx === 0
                const stageAria = vi
                  ? `Mô phỏng drone 3D — ${m.missionCode} (${statusLabel(m.status)})`
                  : `3D drone visualization — ${m.missionCode} (${statusLabel(m.status)})`
                return (
                  <li
                    key={m.missionId}
                    className={`mgr-dash-row mgr-task-row mgr-dash-mission-item${isLive ? ' is-live' : ''}`}
                    style={{ ['--mission-accent' as string]: accent }}
                    onMouseEnter={() => {
                      if (visibleItems.length > 1)
                        setActive3DMissionId(m.missionId)
                    }}
                  >
                    <div className="mgr-dash-mission-top">
                      <div
                        className={`mgr-dash-drone3d-box${is3DActive ? ' is-webgl' : ''}`}
                        onClick={() => {
                          if (!is3DActive) setActive3DMissionId(m.missionId)
                        }}
                      >
                        {is3DActive ? (
                          <Suspense
                            fallback={
                              <MissionDroneStaticFallback
                                status={m.status}
                                accent={accent}
                              />
                            }
                          >
                            <MissionDrone3DStage
                              status={m.status}
                              accent={accent}
                              label={stageAria}
                            />
                          </Suspense>
                        ) : (
                          <MissionDroneStaticFallback
                            status={m.status}
                            accent={accent}
                          />
                        )}
                      </div>
                      <div className="mgr-dash-row-main">
                        <div className="mgr-dash-row-title mgr-mission-row-title">
                          <span className="mgr-dash-mission-code">
                            {m.missionCode}
                          </span>
                          <span
                            className={`mgr-dash-live-pill${isLive ? ' is-live' : ''}`}
                            style={{
                              color: accent,
                              background: `${accent}14`,
                              borderColor: `${accent}33`,
                            }}
                          >
                            <span
                              className="mgr-dash-live-dot"
                              style={{ background: accent }}
                              aria-hidden="true"
                            />
                            {statusLabel(m.status)}
                          </span>
                        </div>
                        <div className="mgr-dash-mission-chips">
                          <span className="mgr-dash-meta-chip">
                            <CalendarOutlined aria-hidden="true" />
                            {m.scheduledStartAt
                              ? formatDashboardDate(m.scheduledStartAt)
                              : vi
                                ? 'Chưa lên lịch'
                                : 'Not scheduled'}
                          </span>
                          <span className="mgr-dash-meta-chip">
                            <UserOutlined aria-hidden="true" />
                            {m.operatorName ?? missing}
                          </span>
                          {m.orderCode ? (
                            <span className="mgr-dash-meta-chip is-mono">
                              {m.orderCode}
                            </span>
                          ) : null}
                          <span className="mgr-dash-meta-chip is-mono">
                            {m.droneName ?? missing}
                          </span>
                        </div>
                      </div>
                      <Button
                        size="small"
                        type={isLive ? 'primary' : 'default'}
                        className="mgr-dash-mission-cta"
                        href={managerHref({
                          screen: 'missionDetail',
                          missionId: m.missionId,
                        })}
                      >
                        {vi ? 'Mở nhiệm vụ →' : 'Open mission →'}
                      </Button>
                    </div>
                    <DashboardMissionProgress
                      status={m.status}
                      operationStatus={m.operationStatus}
                      vi={vi}
                    />
                  </li>
                )
              })}
            </ul>
          </div>
          {items.length > MAX_VISIBLE_MISSIONS ? (
            <Button
              type="link"
              size="small"
              className="mgr-action-more"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded((expanded) => !expanded)}
            >
              {isExpanded
                ? vi
                  ? 'Thu gọn'
                  : 'Show less'
                : vi
                  ? `Xem tất cả ${hiddenCount} nhiệm vụ còn lại`
                  : `Show ${hiddenCount} more missions`}
            </Button>
          ) : null}
        </>
      )}
    </CardComponent>
  )
}

export function PerformancePanel({ points }: { points?: MissionTrendPoint[] }) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const rows = points ?? []
  const max = Math.max(1, ...rows.map((p) => p.completed + p.failed))
  return (
    <CardComponent
      title={vi ? 'Hiệu suất nhiệm vụ' : 'Mission performance'}
      className="mgr-ref-performance"
    >
      {rows.length ? (
        <>
          <div className="mgr-ref-bars">
            {rows.map((p) => (
              <div key={p.periodStart}>
                <div className="mgr-ref-bar-track">
                  <span
                    style={{ height: `${(p.completed / max) * 100}%` }}
                    title={`${vi ? 'Hoàn thành' : 'Completed'}: ${p.completed}`}
                  />
                  <span
                    style={{ height: `${(p.failed / max) * 100}%` }}
                    title={`${vi ? 'Thất bại' : 'Failed'}: ${p.failed}`}
                  />
                </div>
                <strong>{p.completed + p.failed}</strong>
                <small>{p.periodStart.slice(5)}</small>
              </div>
            ))}
          </div>
          <p className="mgr-ref-bar-key">
            {vi
              ? 'Xanh: hoàn thành · Cam: thất bại'
              : 'Blue: completed · Amber: failed'}
          </p>
        </>
      ) : (
        <DashboardEmptyState
          variant="NO_DATA"
          title={
            vi
              ? 'Chưa có kết quả nhiệm vụ trong kỳ này.'
              : 'No mission outcomes in this period.'
          }
        />
      )}
    </CardComponent>
  )
}

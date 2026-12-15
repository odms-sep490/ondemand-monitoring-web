import {
  FileTextOutlined,
  DollarOutlined,
  AppstoreOutlined,
  RocketOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../../shared/i18n'
import { resourceLifecycleApi } from '../../../../resource-lifecycle/api'
import { managerHref, type ManagerRoute } from '../../../routes'
import type { ManagerDashboardData } from '../../../types/dashboard'
import { dashboardPageMessages } from '../DashboardPage.messages'

export type DashboardKpiAvailability = {
  totalOrders: boolean
  totalMissions: boolean
  pendingReview: boolean
  paidDeposits?: boolean
  waitingDeposit?: boolean
  activeMissions?: boolean
  completed: boolean
}

type KpiAccent = 'indigo' | 'amber' | 'indigo' | 'orange' | 'blue' | 'emerald'

/** Smooth count-up interpolation that respects prefers-reduced-motion and always lands on exact value. */
function useAnimatedNumber(target: number, enabled: boolean): number {
  const [display, setDisplay] = useState(target)
  const previousRef = useRef(target)

  useEffect(() => {
    if (!enabled) {
      previousRef.current = target
      setDisplay(target)
      return
    }
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || previousRef.current === target) {
      previousRef.current = target
      setDisplay(target)
      return
    }

    const from = previousRef.current
    const delta = target - from
    const duration = 420
    const start = performance.now()
    let rafId = 0

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(from + delta * eased))
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        previousRef.current = target
        setDisplay(target)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [target, enabled])

  return display
}

function KpiLink({
  route,
  title,
  value,
  available,
  unavailableLabel,
  icon,
  accent,
  currency = false,
}: {
  route: ManagerRoute
  title: string
  value: number
  available: boolean
  unavailableLabel: string
  icon: ReactNode
  accent: KpiAccent
  currency?: boolean
}) {
  const animated = useAnimatedNumber(value, available)
  const { locale } = useI18n(dashboardPageMessages)
  const format = (amount: number, compact = false) => amount.toLocaleString(locale, currency
    ? { style: 'currency', currency: 'VND', notation: compact ? 'compact' : 'standard', maximumFractionDigits: compact ? 1 : 0 }
    : undefined)

  return (
    <a
      className={`mgr-dash-kpi mgr-deck-tile is-accent-${accent}`}
      href={managerHref(route)}
      aria-label={`${title}: ${available ? format(value) : unavailableLabel}`}
    >
      <span className="mgr-deck-tile-head">
        <span className="mgr-kpi-label">{title}</span>
        <span className={`mgr-kpi-icon is-${accent}`} aria-hidden="true">
          {icon}
        </span>
      </span>
      <strong className="mgr-kpi-value" aria-hidden="true">
        {available ? format(animated, currency) : '—'}
      </strong>
    </a>
  )
}

export function KpiRow({
  data,
  availability,
  revenue = null,
}: {
  data: ManagerDashboardData
  availability: DashboardKpiAvailability
  /** Net cash collected in the range (received minus refunded); null when finance data is missing. */
  revenue?: number | null
}) {
  const { t, lang } = useI18n(dashboardPageMessages)
  const vi = lang === 'vi'
  const s = data.summary
  const totalMissions = data.missionStatusDistribution.reduce(
    (sum, point) => sum + point.count,
    0,
  )
  // Older dashboard payloads lack the totals, so fall back to the resource lists.
  const devices = useApiQuery(
    (signal) => typeof s.totalDevices === 'number' ? Promise.resolve([]) : resourceLifecycleApi.listDrones(signal),
    [s.totalDevices],
  )
  const staff = useApiQuery(
    (signal) => typeof s.totalStaff === 'number' ? Promise.resolve([]) : resourceLifecycleApi.listStaff(signal),
    [s.totalStaff],
  )
  const totalDevices =
    typeof s.totalDevices === 'number'
      ? s.totalDevices
      : (devices.data?.length ?? null)
  const totalStaff =
    typeof s.totalStaff === 'number' ? s.totalStaff : (staff.data?.length ?? null)
  const queue: ManagerRoute = { screen: 'orderQueue' }
  const missions: ManagerRoute = { screen: 'missions' }

  return (
    <section className="mgr-kpi-grid" aria-label={t.kpi.overviewLabel}>
      <KpiLink
        route={queue}
        title={vi ? 'Tổng số đơn hàng' : 'Total orders'}
        value={s.totalOrders}
        available={availability.totalOrders}
        unavailableLabel={t.kpi.unavailable}
        icon={<FileTextOutlined />}
        accent="indigo"
      />
      <KpiLink
        route={missions}
        title={vi ? 'Tổng số nhiệm vụ' : 'Total missions'}
        value={totalMissions}
        available={availability.totalMissions}
        unavailableLabel={t.kpi.unavailable}
        icon={<AppstoreOutlined />}
        accent="orange"
      />
      <KpiLink
        route={queue}
        title={vi ? 'Tổng doanh thu' : 'Total revenue'}
        value={revenue ?? 0}
        available={revenue !== null}
        unavailableLabel={t.kpi.unavailable}
        icon={<DollarOutlined />}
        accent="amber"
        currency
      />
      <KpiLink
        route={{ screen: 'drones' }}
        title={vi ? 'Tổng số drone' : 'Total drones'}
        value={totalDevices ?? 0}
        available={totalDevices !== null}
        unavailableLabel={t.kpi.unavailable}
        icon={<RocketOutlined />}
        accent="blue"
      />
      <KpiLink
        route={{ screen: 'schedule' }}
        title={vi ? 'Tổng số nhân viên' : 'Total staff'}
        value={totalStaff ?? 0}
        available={totalStaff !== null}
        unavailableLabel={t.kpi.unavailable}
        icon={<TeamOutlined />}
        accent="emerald"
      />
    </section>
  )
}

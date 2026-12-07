import { missionsByTab } from './filterMissions'
import type { OperatorMission, OperatorProfile } from '../types/mission'

export type OperatorKpis = {
  pendingCount: number
  upcomingCount: number
  activeCount: number
  completedCount: number
  certDaysLeft: number
  certExpiryLabel: string
}

const ACTIVE_STATUSES = new Set([
  'IN_FLIGHT', 'IN_PROGRESS', 'RETURNING', 'POSTFLIGHT_CHECKING',
  'AWAITING_REVIEW', 'PENDING_REVIEW',
])

function toDdMm(dateStr: string): string {
  const [, m, d] = dateStr.split('-')
  return `${d}/${m}`
}

export function computeKpis(
  missions: OperatorMission[],
  profile: OperatorProfile,
  now: Date,
): OperatorKpis {
  const pending = missionsByTab(missions, 'pending', now)
  const upcoming = missionsByTab(missions, 'upcoming', now)

  const activeCount = upcoming.filter((mission) =>
    ACTIVE_STATUSES.has(mission.backendStatus ?? mission.status),
  ).length

  const certExpiry = profile.certExpiry
    ? new Date(`${profile.certExpiry}T00:00:00+07:00`)
    : null
  const msPerDay = 24 * 60 * 60 * 1000
  const certDaysLeft = Math.max(
    0,
    certExpiry
      ? Math.ceil((certExpiry.getTime() - now.getTime()) / msPerDay)
      : 0,
  )

  return {
    pendingCount: pending.length,
    upcomingCount: upcoming.length - activeCount,
    activeCount,
    completedCount: missions.filter((mission) =>
      (mission.backendStatus ?? mission.status) === 'COMPLETED',
    ).length,
    certDaysLeft,
    certExpiryLabel: profile.certExpiry ? toDdMm(profile.certExpiry) : '—',
  }
}

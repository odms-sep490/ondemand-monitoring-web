import { missionsByTab } from './filterMissions'
import type { OperatorMission } from '../types/mission'

export type OperatorKpis = {
  pendingCount: number
  upcomingCount: number
  activeCount: number
  completedCount: number
}

const ACTIVE_STATUSES = new Set([
  'IN_FLIGHT', 'IN_PROGRESS', 'RETURNING', 'POSTFLIGHT_CHECKING',
  'AWAITING_REVIEW', 'PENDING_REVIEW',
])

export function computeKpis(
  missions: OperatorMission[],
  now: Date,
): OperatorKpis {
  const pending = missionsByTab(missions, 'pending', now)
  const upcoming = missionsByTab(missions, 'upcoming', now)

  const activeCount = upcoming.filter((mission) =>
    ACTIVE_STATUSES.has(mission.backendStatus ?? mission.status),
  ).length

  return {
    pendingCount: pending.length,
    upcomingCount: upcoming.length - activeCount,
    activeCount,
    completedCount: missions.filter((mission) =>
      (mission.backendStatus ?? mission.status) === 'COMPLETED',
    ).length,
  }
}

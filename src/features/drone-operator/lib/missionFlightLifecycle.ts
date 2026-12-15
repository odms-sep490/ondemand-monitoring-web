import type { OperatorMission } from '../types/mission'

/** Mission business review can remain IN_PROGRESS after physical flight ends. */
export function hasMissionFlightEnded(mission: {
  actualEndAt?: string | null
  completedAt?: string | null
  deviceAssignmentStatus?: string | null
}) {
  return Boolean(mission.actualEndAt || mission.completedAt)
    || mission.deviceAssignmentStatus === 'POSTFLIGHT_CHECKING'
    || mission.deviceAssignmentStatus === 'COMPLETED'
}

export function hasCompletedMissionPostflight(mission: OperatorMission) {
  if (mission.actualEndAt || mission.completedAt) return true
  const assignedDevices = mission.deviceAssignments?.filter(({ deviceId }) => Boolean(deviceId))
  if (assignedDevices?.length) {
    return assignedDevices.every(({ status }) => status === 'COMPLETED')
  }
  return mission.deviceAssignmentStatus === 'COMPLETED'
}

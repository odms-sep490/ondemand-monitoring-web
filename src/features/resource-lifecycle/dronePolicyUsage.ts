import type { DroneHealthResponse, PolicyResponse } from './types'

export function dronePolicyUsage(
  drone: DroneHealthResponse,
  policies: PolicyResponse[],
) {
  const policy = policies.find(
    (p) =>
      p.id === drone.activePolicyId &&
      p.revision === drone.activePolicyRevision,
  )
  const limit = policy?.rules.maxFlightHours
  const used = drone.sinceMaintenanceSeconds
  return {
    id: drone.deviceId,
    name: drone.deviceName,
    policyName: drone.activePolicyName ?? 'Chưa có chính sách áp dụng',
    usedHours:
      used != null && Number.isFinite(used) && used >= 0 ? used / 3600 : null,
    limitHours:
      typeof limit === 'number' && Number.isFinite(limit) && limit > 0
        ? limit
        : null,
    remainingHours:
      drone.remainingSeconds != null && Number.isFinite(drone.remainingSeconds)
        ? Math.max(0, drone.remainingSeconds) / 3600
        : null,
  }
}

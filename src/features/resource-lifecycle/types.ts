export type UsageSource =
  | 'TELEMETRY_ACTUAL'
  | 'COCKPIT_SESSION'
  | 'VERIFIED_MANUAL'
  | 'ASSIGNMENT_ESTIMATED'
  | 'MISSION_ESTIMATED'
  | 'MIXED'
  | 'UNKNOWN'

export type PolicyFamily = 'MAINTENANCE' | 'WORKFORCE' | 'ALLOCATION'

export interface OverviewResponse {
  totalDevices: number
  healthyDevices: number
  warningDevices: number
  blockedDevices: number
  unknownHealthDevices: number
  totalStaff: number
  warningStaff: number
  blockedStaff: number
  openAlerts: number
  activeMaintenanceCycles: number
  activePolicies: number
  batteryCapabilityNote: string
}

export interface DroneHealthResponse {
  deviceId: string
  deviceName: string
  serialNumber: string
  modelId: string | null
  modelName: string | null
  operationalStatus: string
  maintenanceStatus: string
  lifetimeActualSeconds: number | null
  lifetimeEstimatedSeconds: number
  sinceMaintenanceSeconds: number | null
  sinceMaintenanceCycles: number
  lifetimeCycles: number
  measuredDistanceMeters: number | null
  remainingSeconds: number | null
  remainingCycles: number | null
  remainingDays: number | null
  utilizationPercent: number | null
  activePolicyId: string | null
  activePolicyName: string | null
  activePolicyRevision: number
  usageSource: UsageSource
  blocked: boolean
  openTicketId: string | null
  openCycleId: string | null
  lastMaintenanceAt: string | null
  reasons: string[]
  batteryTrackingStatus: string
}

export interface StaffWorkloadResponse {
  staffId: string
  fullName: string
  email: string
  dailyActualSeconds: number
  dailyEstimatedSeconds: number
  weeklyActualSeconds: number
  weeklyEstimatedSeconds: number
  monthlyActualSeconds: number
  monthlyEstimatedSeconds: number
  yearlyActualSeconds?: number
  yearlyEstimatedSeconds?: number
  workloadStatus: string
  maxUtilizationPercent: number | null
  blocked: boolean
  activePolicyId: string | null
  activePolicyName: string | null
  blockingReasons: string[]
  warningReasons: string[]
}

export interface PolicyRequest {
  family: PolicyFamily
  targetId: string
  name: string
  effectiveAt: string
  rules: Record<string, unknown>
  reason: string
  expectedRevision: number
}

export interface PolicyResponse {
  id: string
  family: PolicyFamily
  targetId: string
  name: string
  revision: number
  active: boolean
  effectiveAt: string
  rules: Record<string, unknown>
  reason: string
  createdBy: string
  updatedAt: string
}

export interface PolicyVersionResponse {
  policyId: string
  revision: number
  snapshot: Record<string, unknown>
  actorId: string
  action: string
  createdAt: string
}

export interface ImpactedResource {
  resourceId: string
  displayName: string
  previousStatus: string
  projectedStatus: string
  reasons: string[]
}

export interface PolicyImpactPreview {
  policyId: string
  family: PolicyFamily
  targetId: string
  totalEvaluated: number
  newlyBlockedCount: number
  newlyWarningCount: number
  impactedResources: ImpactedResource[]
}

export interface StaffDeclineResponse {
  assignmentId: string
  staffId: string
  staffName: string
  missionId: string
  missionCode: string | null
  reason: string | null
  declinedAt: string | null
}

export interface FailedDeviceCheckResponse {
  checkId: string
  phase: 'PRE' | 'POST'
  deviceId: string | null
  deviceName: string | null
  missionId: string
  missionCode: string | null
  failedChecks: number
  totalChecks: number
  failedItems: string[]
  checkedAt: string | null
}

export interface DeviceReplacementRequestResponse {
  assignmentId: string
  deviceId: string | null
  deviceName: string | null
  missionId: string
  missionCode: string | null
  requestedByName: string | null
  reason: string | null
  state: 'PENDING' | 'REPLACED' | 'CLOSED'
  replacementDeviceName: string | null
  requestedAt: string | null
}

export interface ResourceIssuesResponse {
  staffDeclines: StaffDeclineResponse[]
  failedDeviceChecks: FailedDeviceCheckResponse[]
  /** Absent while the backend has not been updated yet. */
  deviceReplacementRequests?: DeviceReplacementRequestResponse[]
}

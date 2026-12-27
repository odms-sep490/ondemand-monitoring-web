import type {
  MissionStatus,
  MissionDeviceAssignmentStatus,
  MissionDeviceCheckStatus,
  MissionMonitoringObject,
} from '../../mission/types/mission'
import type { GeoJsonPolygon } from '../../../shared/types/geo'

export type OperatorMissionMonitoringObject = MissionMonitoringObject

export type OperatorMissionStatus =
  MissionStatus | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'UNKNOWN'

export type OperatorMissionDeviceAssignment = {
  id?: string | null
  deviceId?: string | null
  deviceCode?: string | null
  deviceName?: string | null
  deviceSerialNumber?: string | null
  deviceStatus?: string | null
  deviceRole?: 'MAIN' | 'SUPPORT' | string | null
  status?: MissionDeviceAssignmentStatus | null
  checkupStatus?: MissionDeviceCheckStatus | string | null
  replacementRequestedAt?: string | null
}

export type OperatorMission = {
  id: string
  missionCode?: string
  backendStatus?: string
  flightPermitReusedFromMissionId?: string | null
  flightPermitReplacementRequired?: boolean
  flightPermitStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | null
  flightPermitUpdatedAt?: string | null
  status: OperatorMissionStatus
  myResponseStatus?: 'PENDING' | 'ACCEPTED' | 'REJECTED'
  title: string
  description?: string
  location: string
  date: string
  startTime: string
  endTime: string
  serviceLabel: string
  deviceAssignments?: OperatorMissionDeviceAssignment[]
  deviceId?: string | null
  deviceCode?: string | null
  deviceSerialNumber?: string | null
  deviceStatus?: string | null
  deviceAssignmentStatus?: MissionDeviceAssignmentStatus | null
  deviceCheckStatus?: MissionDeviceCheckStatus | null
  deviceReplacementCompleted?: boolean
  deviceReplacementRequested?: boolean
  acceptedStaffCount?: number
  assignedStaffCount?: number
  deviceModelCode?: string | null
  deviceManufacturer?: string | null
  droneCode: string | null
  droneName: string | null
  flightStartedAt?: string
  actualEndAt?: string
  completedAt?: string
  managerSubmissionStatus?:
    'NEEDS_SUBMIT' | 'PENDING_MANAGER' | 'SENT_TO_CUSTOMER'
  permissions?: OperatorMissionPermissions
  rejectReason?: string
  acceptedAt?: string
  managerNote?: string
  managerName?: string
  managerEmail?: string
  managerPhone?: string
  respondBy?: string
  radiusMeters?: number
  coverageArea?: GeoJsonPolygon | null
  ceilingMeters?: number
  latitude?: number | null
  longitude?: number | null
  monitoringObjects?: OperatorMissionMonitoringObject[]
  targetX?: number | null
  targetY?: number | null
  photoCount?: number
  photoNote?: string
  videoCount?: number
  videoSeconds?: number
  videoResolution?: string
  droneModel?: string
  dronePayload?: string
  droneStation?: string
  droneStationDistanceKm?: number
  droneReadinessPct?: number
  droneHoursSinceMaintenance?: number
  planSummary?: OperatorMissionPlanSummary
}

export type OperatorMissionPermissions = {
  canAttachChecklistEvidence?: boolean
  canDetachChecklistEvidence?: boolean
  canCompleteMission?: boolean
  canConfirmMissionFailure?: boolean
  canSubmitMissionResult?: boolean
  canExecuteMonitoringChecklist?: boolean
  canAssessMonitoringChecklist?: boolean
  canControlFlight: boolean
  canStartMission?: boolean
  canOperatePayload: boolean
  canInspectDevice: boolean
  canMaintainDevice: boolean
  canUploadMedia: boolean
}

export type OperatorMissionPlanSummary = {
  planningAlgorithm?: string
  feasibilityStatus?: string | null
  plannedDistanceM?: number | null
  plannedDurationSec?: number | null
  maxPlannedAltitudeM?: number | null
  estimatedEnergyMah?: number | null
  estimatedBatteryUsedPercent?: number | null
  availableBatteryPercentAtPlanning?: number | null
  estimatedRemainingBatteryPercent?: number | null
  waypointCount: number
  waypoints: OperatorMissionPlanWaypoint[]
}

export type OperatorMissionPlanWaypoint = {
  id: string
  sequence: number
  simX: number
  simY: number
  altitudeM?: number | null
  plannedSpeedMps?: number | null
  reason?: string | null
}

export type OperatorProfile = {
  id: string
  fullName: string
  email: string
  rank: string
  station: string
}

export type OperatorMissionTab = 'pending' | 'upcoming' | 'history'

export type FlightConnection = {
  status: 'CONNECTING' | 'CONNECTED' | 'FAILED'
  gcsId: string
  connectedAt: string
  disconnectReason?: string
}

export type ControlHandover = {
  status: 'CONFIRMED' | 'REVOKED'
  confirmedAt: string
}

export type PreflightItemKey = string

export type PreflightItemResult = 'ok' | 'fail'

export type PreflightItem = {
  key: PreflightItemKey
  result: PreflightItemResult
  note?: string
}

export type PreflightRecord = {
  items: PreflightItem[]
  savedAt: string
}

export type MediaFileType = 'PHOTO' | 'VIDEO'

export type MediaFileStatus =
  | 'UPLOADED'
  | 'UPLOADING'
  | 'FAILED'
  | 'PENDING_UPLOAD'
  | 'VALIDATING'
  | 'PENDING_MANAGER_APPROVAL'
  | 'AVAILABLE'
  | 'REJECTED'

export type MediaFile = {
  id: string
  name: string
  type: MediaFileType
  sizeBytes: number
  progressPct: number
  attempt: number
  maxAttempts: number
  status: MediaFileStatus
  manualTaskCreated?: boolean
  validationPending?: boolean
}

/** Legacy built-in keys or a backend criterion code (admin-configured). */
export type PostflightItemKey =
  | 'battery_ok'
  | 'motor_ok'
  | 'camera_ok'
  | 'gps_ok'
  | 'communication_ok'
  | 'physical_condition_ok'
  | (string & Record<never, never>)

export type PostflightItem = {
  key: PostflightItemKey
  result: PreflightItemResult
}

export type PostflightRecord = {
  items: PostflightItem[]
  overallOk: boolean
  notes?: string
  savedAt: string
}

export type FaultType =
  | 'MOTOR_VIBRATION'
  | 'SIGNAL_LOSS'
  | 'BATTERY_DEGRADED'
  | 'CAMERA_GIMBAL'
  | 'PHYSICAL_DAMAGE'
  | 'OTHER'

export type MaintenanceSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export type MaintenanceTicket = {
  id: string
  droneCode: string
  missionId: string
  issueType: FaultType
  severity: MaintenanceSeverity
  description: string
  createdAt: string
}

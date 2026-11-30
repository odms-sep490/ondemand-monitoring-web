/**
 * Pure state-to-3D-motion mapping bound strictly to actual backend mission statuses.
 * Never fabricates telemetry (battery %, altitude numbers, GPS coordinates, or progress).
 */
export type MissionWorkflowStageIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type Drone3DStageParams = {
  stageIndex: MissionWorkflowStageIndex
  /** Target vertical offset above landing pad in Three.js world units. */
  targetAltitude: number
  /** Target propeller angular velocity (rad/s). */
  targetPropSpeed: number
  /** Navigation LED emissive intensity (0 = standby, 1+ = active). */
  ledIntensity: number
  /** Whether LEDs pulse (e.g. power-on, pre-flight, or failure alert). */
  ledPulse: boolean
  /** Vertical holographic scanning ring active during Pre-flight (stage 2). */
  scanActive: boolean
  /** Downward soft ground scan cone active during Flight (stage 4). */
  flightConeActive: boolean
  /** Animated radar ring expansion speed on the holographic platform. */
  radarSpeed: number
  /** 3D emerald completion checkmark + confirmation ring for Review/Completed (stage 6). */
  showCompletionBadge: boolean
  /** Subtle organic hover bobbing amplitude (only during active Flight). */
  hoverAmplitude: number
  /** Primary holographic accent hex color matching the existing Manager theme. */
  accentHex: number
  /** Whether this status represents a pre-flight failure warning. */
  isFailed: boolean
  /** Whether the mission has reached final completion. */
  isCompleted: boolean
}

export const MISSION_STATUS_TO_STAGE: Record<string, MissionWorkflowStageIndex> = {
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

export function resolveDrone3DStageParams(status: string): Drone3DStageParams {
  const stageIndex: MissionWorkflowStageIndex = MISSION_STATUS_TO_STAGE[status] ?? 0
  const isFailed = status === 'FAILED_PREFLIGHT'
  const isCompleted = status === 'COMPLETED'

  switch (stageIndex) {
    case 0: // 1. Nhận — stationary on platform
      return {
        stageIndex: 0,
        targetAltitude: 0,
        targetPropSpeed: 0,
        ledIntensity: 0.2,
        ledPulse: false,
        scanActive: false,
        flightConeActive: false,
        radarSpeed: 0.25,
        showCompletionBadge: false,
        hoverAmplitude: 0,
        accentHex: 0x64748b,
        isFailed: false,
        isCompleted: false,
      }
    case 1: // 2. Sẵn sàng — powers on & navigation lights activate
      return {
        stageIndex: 1,
        targetAltitude: 0,
        targetPropSpeed: 0,
        ledIntensity: 2.2,
        ledPulse: true,
        scanActive: false,
        flightConeActive: false,
        radarSpeed: 0.65,
        showCompletionBadge: false,
        hoverAmplitude: 0,
        accentHex: 0x2563eb,
        isFailed: false,
        isCompleted: false,
      }
    case 2: // 3. Trước bay — animated scanning & equipment inspection
      return {
        stageIndex: 2,
        targetAltitude: 0,
        targetPropSpeed: isFailed ? 0 : 1.2,
        ledIntensity: isFailed ? 2.6 : 1.9,
        ledPulse: true,
        scanActive: true,
        flightConeActive: false,
        radarSpeed: isFailed ? 0.9 : 1.1,
        showCompletionBadge: false,
        hoverAmplitude: 0,
        accentHex: isFailed ? 0xef4444 : 0x0ea5e9,
        isFailed,
        isCompleted: false,
      }
    case 3: // 4. Bàn giao — propellers slowly begin rotating
      return {
        stageIndex: 3,
        targetAltitude: 0.03,
        targetPropSpeed: 6.5,
        ledIntensity: 2.0,
        ledPulse: false,
        scanActive: false,
        flightConeActive: false,
        radarSpeed: 1.0,
        showCompletionBadge: false,
        hoverAmplitude: 0.008,
        accentHex: 0x1565e8,
        isFailed: false,
        isCompleted: false,
      }
    case 4: // 5. Bay — takes off, hovers, rotates subtly, continuous propeller spin
      return {
        stageIndex: 4,
        targetAltitude: status === 'RETURNING' ? 0.42 : 0.74,
        targetPropSpeed: 28.0,
        ledIntensity: 2.4,
        ledPulse: false,
        scanActive: false,
        flightConeActive: true,
        radarSpeed: 1.65,
        showCompletionBadge: false,
        hoverAmplitude: 0.065,
        accentHex: 0x1565e8,
        isFailed: false,
        isCompleted: false,
      }
    case 5: // 6. Sau bay — lands smoothly and propellers gradually stop
      return {
        stageIndex: 5,
        targetAltitude: 0.0,
        targetPropSpeed: 1.6,
        ledIntensity: 1.1,
        ledPulse: true,
        scanActive: false,
        flightConeActive: false,
        radarSpeed: 0.55,
        showCompletionBadge: false,
        hoverAmplitude: 0,
        accentHex: 0x0284c7,
        isFailed: false,
        isCompleted: false,
      }
    case 6: // 7. Nghiệm thu — 3D completion checkmark with green confirmation ring
      return {
        stageIndex: 6,
        targetAltitude: 0,
        targetPropSpeed: 0,
        ledIntensity: 1.4,
        ledPulse: false,
        scanActive: false,
        flightConeActive: false,
        radarSpeed: 0.45,
        showCompletionBadge: true,
        hoverAmplitude: 0,
        accentHex: 0x10b981,
        isFailed: false,
        isCompleted,
      }
  }
}

export function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (import.meta.env.MODE === 'test') return false
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return false
    const ext = gl.getExtension('WEBGL_lose_context')
    ext?.loseContext()
    return true
  } catch {
    return false
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

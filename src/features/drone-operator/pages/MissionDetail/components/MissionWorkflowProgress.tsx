import type { MissionResultApprovalStatus } from '../../../../mission/types/mission'
import type { OperatorMission } from '../../../types/mission'
import { useI18n } from '../../../../../shared/i18n'
import { missionDetailPageMessages } from '../MissionDetailPage.messages'
import { FlightStepper } from '../../../components/common/FlightStepper'
import { hasCompletedMissionPostflight } from '../../../lib/missionFlightLifecycle'

type Props = {
  mission: OperatorMission
  resultApprovalStatus: MissionResultApprovalStatus | null
  canOperatePayload?: boolean
}

export function MissionWorkflowProgress({
  mission,
  resultApprovalStatus,
  canOperatePayload = false,
}: Props) {
  const { t } = useI18n(missionDetailPageMessages)
  const status = mission.backendStatus ?? mission.status
  const deviceStatus = mission.deviceAssignmentStatus ?? ''
  const accepted = mission.acceptedStaffCount ?? 0
  const total = mission.assignedStaffCount ?? 0
  const crewAccepted = total > 0 && accepted >= total
  const totalSteps = 7

  let currentStep = -1
  let terminalMessage: string | null = null

  if (status === 'CANCELLED') {
    terminalMessage = t.workflowCancelled
  } else if (status === 'FAILED') {
    terminalMessage = t.workflowFailed
  } else if (status === 'COMPLETED' || resultApprovalStatus === 'APPROVED') {
    currentStep = totalSteps
  } else if (
    status === 'AWAITING_REVIEW' ||
    status === 'PENDING_REVIEW' ||
    resultApprovalStatus === 'PENDING_MANAGER_APPROVAL'
  ) {
    currentStep = 6
  } else if (mission.completedAt) {
    currentStep = 6
  } else if (
    status === 'IN_PROGRESS' ||
    status === 'IN_FLIGHT' ||
    status === 'RETURNING' ||
    status === 'POSTFLIGHT_CHECKING'
  ) {
    if (hasCompletedMissionPostflight(mission)) {
      currentStep = 6
    } else if (deviceStatus === 'POSTFLIGHT_CHECKING' || deviceStatus === 'COMPLETED' || status === 'POSTFLIGHT_CHECKING') {
      currentStep = 5
    } else if (deviceStatus === 'RETURNING' || status === 'RETURNING') {
      currentStep = 4
    } else {
      currentStep = 4
    }
  } else if (status === 'READY') {
    currentStep = 3
  } else if (status === 'PENDING_CONFIRMATION') {
    const devicePassedPreflight = deviceStatus === 'READY_TO_FLY'
    if (
      !crewAccepted &&
      !devicePassedPreflight &&
      !canOperatePayload
    ) {
      currentStep = 0
    } else if (devicePassedPreflight) {
      currentStep = 3
    } else if (
      deviceStatus === 'ASSIGNED' ||
      deviceStatus === 'CONNECTION_LOST' ||
      deviceStatus === 'CONNECTED' ||
      deviceStatus === 'PREFLIGHT_CHECKING'
    ) {
      currentStep = 2
    } else if (deviceStatus === 'FAILED') {
      currentStep = 2
    } else if (crewAccepted) {
      currentStep = 2
    } else {
      currentStep = 1
    }
  }

  if (currentStep < 0 && !terminalMessage) return null

  return (
    <section className="mds-workflow-progress" aria-label={t.workflowTitle}>
      <div className="mds-workflow-progress__heading">
        <h2>{t.workflowTitle}</h2>
      </div>
      {terminalMessage ? (
        <strong className="mds-workflow-progress__terminal">
          {terminalMessage}
        </strong>
      ) : (
        <FlightStepper
          active={Math.min(currentStep, totalSteps - 1)}
          completed={currentStep === totalSteps}
        />
      )}
    </section>
  )
}

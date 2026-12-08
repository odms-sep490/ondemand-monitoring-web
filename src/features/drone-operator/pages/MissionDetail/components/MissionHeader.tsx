import { hasCompletedMissionPostflight, hasMissionFlightEnded } from '../../../lib/missionFlightLifecycle'
import type { OperatorMission } from '../../../types/mission'
import { hasInspectionWorkspaceAccess } from '../../../../mission/types/permissions'
import type { MissionPermissions } from '../../../../mission/types/permissions'
import type { MissionResultApprovalStatus } from '../../../../mission/types/mission'
import { missionStatusLabel } from '../missionFormat'
import { STATUS_TONE } from '../missionConstants'
import { operatorHref } from '../../../routes'
import { StatusBadge } from '../../../../../shared/components/odm/StatusBadge'
import { useI18n } from '../../../../../shared/i18n'
import { missionDetailPageMessages } from '../MissionDetailPage.messages'
import { hasAcknowledgedHandover } from '../../../lib/flightWorkflowStorage'
import type { WeatherPreflightStatus } from '../types'
import { isWeatherCheckFreshAfterPermit } from '../weatherReadiness'
import { isAwaitingResponse } from '../missionResponse'
import { InspectionReportEntry } from '../../../../inspection-report/ReportStudio'

// ─── Mission Header ───────────────────────────────────────────────────────────

export function MissionHeader({
  mission,
  access,
  submitting,
  weatherStatus = null,
  weatherLoading = false,
  resultApprovalStatus = null,
  onStartWorkflow,
}: {
  mission: OperatorMission
  access?: MissionPermissions
  submitting?: boolean
  weatherStatus?: WeatherPreflightStatus | null
  weatherLoading?: boolean
  resultApprovalStatus?: MissionResultApprovalStatus | null
  onStartWorkflow?: () => void
}) {
  const { t } = useI18n(missionDetailPageMessages)
  const hasAccepted = mission.myResponseStatus === 'ACCEPTED'
  const backendStatus = mission.backendStatus ?? mission.status
  const missionPreparing =
    backendStatus === 'PLANNING' ||
    backendStatus === 'PENDING_CONFIRMATION' ||
    backendStatus === 'SCHEDULED' ||
    backendStatus === 'READY'
  const headerStatus =
    mission.myResponseStatus === 'ACCEPTED'
      ? (backendStatus as OperatorMission['status'])
      : mission.status
  const deviceState = mission.deviceAssignmentStatus ?? ''
  const deviceUnderMaintenance =
    mission.deviceStatus === 'MAINTENANCE' ||
    (mission.deviceAssignments ?? []).some(
      (assignment) => assignment.deviceId && assignment.deviceStatus === 'MAINTENANCE',
    )
  const canHandover =
    !deviceUnderMaintenance &&
    backendStatus === 'PENDING_CONFIRMATION' &&
    deviceState === 'READY_TO_FLY' &&
    access?.canOperatePayload === true &&
    !hasAcknowledgedHandover(mission.id)
  const canStartMission =
    !deviceUnderMaintenance &&
    hasAccepted &&
    backendStatus === 'READY' &&
    (deviceState === 'READY_TO_FLY' || mission.status === 'READY_TO_FLY') &&
    mission.flightPermitStatus === 'APPROVED' &&
    access?.canStartMission === true
  const weatherConditionsReady = isWeatherCheckFreshAfterPermit(
    weatherStatus,
    mission.flightPermitUpdatedAt,
  )
  const weatherIsReady =
    weatherConditionsReady && weatherStatus?.inspectorAccepted === true
  const canRunPreflight =
    !deviceUnderMaintenance &&
    !mission.deviceReplacementRequested &&
    access?.canOperatePayload === true &&
    missionPreparing &&
    [
      'ASSIGNED',
      'CONNECTION_LOST',
      'CONNECTED',
      'PREFLIGHT_CHECKING',
      'FAILED_PREFLIGHT',
      'FAILED',
    ].includes(deviceState || backendStatus)
  const crewStillPending =
    mission.assignedStaffCount != null &&
    mission.acceptedStaffCount != null &&
    mission.acceptedStaffCount < mission.assignedStaffCount
  const postflightComplete = hasCompletedMissionPostflight(mission)
  const canResumePostflight =
    !postflightComplete &&
    access?.canMaintainDevice === true &&
    (hasMissionFlightEnded(mission) ||
      ['RETURNING', 'POSTFLIGHT_CHECKING'].includes(deviceState) ||
      ['RETURNING', 'POSTFLIGHT_CHECKING'].includes(backendStatus))
  const acceptanceStepReached =
    backendStatus === 'COMPLETED' ||
    backendStatus === 'AWAITING_REVIEW' ||
    backendStatus === 'PENDING_REVIEW' ||
    resultApprovalStatus === 'PENDING_MANAGER_APPROVAL' ||
    resultApprovalStatus === 'APPROVED' ||
    Boolean(mission.completedAt) ||
    ((backendStatus === 'IN_PROGRESS' ||
      backendStatus === 'IN_FLIGHT' ||
      backendStatus === 'RETURNING' ||
      backendStatus === 'POSTFLIGHT_CHECKING') &&
      postflightComplete)
  const inspectionAccess = hasInspectionWorkspaceAccess(access)
  const canOpenAcceptanceData = acceptanceStepReached && inspectionAccess
  const responseStatusLabel =
    mission.myResponseStatus === 'REJECTED'
      ? t.declinedHistoryBadge
      : mission.deviceReplacementRequested && missionPreparing
        ? t.statusWaitingReplacement
      : backendStatus === 'READY' && mission.flightPermitStatus !== 'APPROVED'
      ? mission.flightPermitStatus === 'REJECTED'
        ? t.flightPermitRejected
        : t.flightPermitPending
      : backendStatus === 'PENDING_CONFIRMATION' &&
        mission.myResponseStatus === 'ACCEPTED'
      ? deviceState === 'READY_TO_FLY' && crewStillPending
        ? t.statusPreflightReadyWaitingCrew(
            mission.acceptedStaffCount ?? 0,
            mission.assignedStaffCount ?? 0,
          )
        : deviceState === 'PREFLIGHT_CHECKING'
          ? t.statusPreflight
          : deviceState === 'CONNECTED'
            ? t.statusConnected
            : deviceState === 'FAILED'
              ? t.statusPreflightFailed
              : crewStillPending && access?.canOperatePayload !== true
                ? t.statusWaitingCrew(
                    mission.acceptedStaffCount ?? 0,
                    mission.assignedStaffCount ?? 0,
                  )
                : crewStillPending
                  ? t.statusOperatorPreflight(
                      mission.acceptedStaffCount ?? 0,
                      mission.assignedStaffCount ?? 0,
                    )
                  : deviceState === 'READY_TO_FLY'
                    ? t.statusHandover
                    : t.statusWaitingConnection
      : backendStatus === 'IN_PROGRESS' && deviceState === 'RETURNING'
        ? t.statusReturning
        : backendStatus === 'IN_PROGRESS' &&
            deviceState === 'POSTFLIGHT_CHECKING'
          ? t.statusPostflight
          : missionStatusLabel(headerStatus)
  return (
    <div className="mds-header mds-mission-banner">
      {/* Row 1: code + badge + actions */}
      <div className="mds-header-row">
        <a
          href={operatorHref({ screen: 'missions' })}
          className="odm-btn odm-btn-sm odm-btn-ic1"
          style={{ flexShrink: 0, fontSize: 16, minWidth: 44, minHeight: 44 }}
          title={t.backToList}
          aria-label={t.backToListAria}
        >
          <span aria-hidden="true">←</span>
        </a>
        <h1 id="mission-detail-title" className="mds-title">
          <span className="odm-mono">
            Mission {mission.missionCode ?? mission.id}
          </span>
        </h1>
        <StatusBadge tone={STATUS_TONE[headerStatus]} size="lg">
          {responseStatusLabel}
        </StatusBadge>

        {/* spacer */}
        <div style={{ flex: 1 }} />
        {canRunPreflight && (
          <a
            className="odm-btn odm-btn-p"
            href={operatorHref({ screen: 'preflight', missionId: mission.id })}
          >
            {t.preflightCheckAction}
          </a>
        )}
        {canResumePostflight && (
            <a
              className="odm-btn odm-btn-p"
              href={operatorHref({
                screen: 'postflight',
                missionId: mission.id,
              })}
            >
              {t.postflightCheckAction}
            </a>
          )}
        {mission.myResponseStatus !== 'REJECTED' &&
          !isAwaitingResponse(mission) && (
            <InspectionReportEntry
              missionId={mission.id}
              buttonClassName="odm-btn"
            />
          )}
        {canOpenAcceptanceData && (
          <a
            className="odm-btn odm-btn-p"
            href={operatorHref({ screen: 'inspection', missionId: mission.id })}
          >
            {t.openInspectionWorkspace}
          </a>
        )}
        {/* Action permissions come from the backend assignment policy. */}
        {canStartMission ? (
          weatherIsReady ? (
            <button
              type="button"
              className="odm-btn odm-btn-p"
              disabled={submitting || weatherLoading}
              onClick={onStartWorkflow}
            >
              {submitting ? t.startingMissionAction : t.startMission}
            </button>
          ) : null
        ) : mission.status === 'PENDING' ? null : canHandover ? (
          <a
            className="odm-btn odm-btn-ok"
            href={operatorHref({ screen: 'handover', missionId: mission.id })}
          >
            {t.handoverControlAction}
          </a>
        ) : backendStatus === 'IN_PROGRESS' ||
          mission.status === 'IN_FLIGHT' ? (
          <>
            {access?.canControlFlight && !hasMissionFlightEnded(mission) && (
              <a
                className="odm-btn odm-btn-p"
                href={operatorHref({ screen: 'flight', missionId: mission.id })}
              >
                {t.openCockpitAction}
              </a>
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}

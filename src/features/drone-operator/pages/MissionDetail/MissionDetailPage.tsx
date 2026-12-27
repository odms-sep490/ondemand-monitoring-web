import { subscribeMissionWorkspace } from '../../../mission/realtime/missionWorkspaceUpdates'
import { useEffect, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import {
  EmptyState,
  LoadingState,
} from '../../../../shared/components/odm/StateView'
import { useI18n } from '../../../../shared/i18n'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { ApiError } from '../../../../shared/api/httpClient'
import { missionApi } from '../../../mission/api/missionApi'
import { useMissionMonitoring } from '../../../mission/hooks/useMissionMonitoring'
import { MonitoringChecklistSection } from '../../../mission/components/MonitoringChecklistSection'
import { operatorApi } from '../../api/operatorApi'
import { setActiveMissionId } from '../../api/liveMission'
import { operatorHref } from '../../routes'
import { RejectDialog } from './components/RejectDialog'
import { CancelMissionDialog } from './components/CancelMissionDialog'
import { missionDetailPageMessages } from './MissionDetailPage.messages'
import {
  missionResultActions,
  staffResultError,
} from '../../components/common/MissionResultActions'
import { isAwaitingResponse } from './missionResponse'
import { MissionDashboard } from './components/MissionDashboard'
import { useMissionDetailActions } from './useMissionDetailActions'
import { fetchLatestWeatherCheck } from './checkData'
import type { WeatherPreflightStatus } from './types'

// ─── Main screen ─────────────────────────────────────────────────────────────

export function MissionDetailPage({ missionId }: { missionId: string }) {
  return <MissionDetailContent key={missionId} missionId={missionId} />
}

function MissionDetailContent({ missionId }: { missionId: string }) {
  const { t } = useI18n(missionDetailPageMessages)
  const query = useApiQuery(
    (signal) => operatorApi.getMission(missionId, signal),
    [missionId],
  )
  const [showReject, setShowReject] = useState(false)
  const [showCancelMission, setShowCancelMission] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [resultSubmitting, setResultSubmitting] = useState(false)
  const [mediaRevision, setMediaRevision] = useState(0)
  const [weatherStatus, setWeatherStatus] =
    useState<WeatherPreflightStatus | null>(null)
  const [weatherLoading, setWeatherLoading] = useState(true)
  const monitoring = useMissionMonitoring(missionId, undefined, {
    autoRefresh: false,
  })
  const awaitingResponse = Boolean(query.data && isAwaitingResponse(query.data))
  // Accept/reject only depends on assignment permissions, not post-flight data.
  const responsePermissions = useApiQuery(async () => {
    if (!awaitingResponse) return undefined
    const permissions = await missionApi.getPermissions(missionId)
    if (!permissions || typeof permissions.canRespond !== 'boolean') {
      throw new ApiError('Mission permissions unavailable', {
        code: 'MISSION_PERMISSIONS_UNAVAILABLE',
        status: 503,
        method: 'GET',
        path: `/api/missions/${missionId}/permissions`,
      })
    }
    return permissions
  }, [missionId, awaitingResponse])
  const resultApprovalStatus = monitoring.data?.result?.approvalStatus ?? null
  const monitoringKnown = Boolean(monitoring.data)
  const missionStatus = query.data?.backendStatus ?? query.data?.status
  const actions = missionResultActions(missionId, missionStatus, monitoring)
  const [actionError, setActionError] = useState<unknown>(null)

  useEffect(() => {
    setActiveMissionId(missionId)
  }, [missionId])

  useEffect(() => {
    const controller = new AbortController()
    setWeatherLoading(true)
    fetchLatestWeatherCheck(missionId, controller.signal)
      .then(setWeatherStatus)
      .catch(() => setWeatherStatus(null))
      .finally(() => {
        if (!controller.signal.aborted) setWeatherLoading(false)
      })
    return () => controller.abort()
  }, [missionId])

  useEffect(() => {
    const refreshMission = () => {
      if (document.hidden) return
      query.reload()
      monitoring.reload()
    }
    return subscribeMissionWorkspace(missionId, () => {
      refreshMission()
      if (awaitingResponse) responsePermissions.reload()
    })
  }, [
    missionId,
    monitoring.reload,
    query.reload,
    responsePermissions.reload,
    awaitingResponse,
  ])

  if (query.loading && !query.data) return <LoadingState />
  if (!query.data || query.data.id !== missionId) {
    return (
      <EmptyState
        title={t.errorTitle}
        description={t.errorDescription}
        action={
          <a
            className="odm-btn odm-btn-p"
            href={operatorHref({ screen: 'missions' })}
          >
            {t.backToList}
          </a>
        }
      />
    )
  }

  const mission = query.data
  const checklistPreview = isAwaitingResponse(mission)
  const canAssessChecklist =
    monitoring.data?.permissions.canAssessMonitoringChecklist === true
  const hasRecordedAssessment = Boolean(
    resultApprovalStatus != null ||
      monitoring.data?.checklist.executions?.some(
        (row) =>
          row.assessmentStatus !== 'NOT_ASSESSED' ||
          Boolean(row.assessmentNote?.trim()),
      ),
  )
  const showAssessmentView =
    !checklistPreview &&
    (canAssessChecklist ||
      hasRecordedAssessment ||
      mission.status === 'COMPLETED' ||
      mission.backendStatus === 'AWAITING_REVIEW' ||
      mission.backendStatus === 'PENDING_REVIEW')
  const {
    refreshWorkspace,
    handleAccept,
    handleCheckWeather,
    handleStartWorkflow,
    handleAcceptWeather,
    handleCancelMission,
    handleReject,
  } = useMissionDetailActions({
    setActionError,
    setMediaRevision,
    query,
    monitoring,
    setSubmitting,
    mission,
    setShowReject,
    actions,
    submitting,
    resultSubmitting,
    setResultSubmitting,
    weatherStatus,
    setWeatherStatus,
    flightPermitNotApprovedMessage: t.flightPermitNotApproved,
    weatherAfterPermitRequiredMessage: t.weatherAfterPermitRequired,
  })

  return (
    <>
      <MissionDashboard
        mission={mission}
        submitting={submitting}
        weatherStatus={weatherStatus}
        weatherLoading={weatherLoading}
        showWeatherDuringRefresh={
          monitoring.loading &&
          monitoring.data?.checklist.missionId === mission.id &&
          monitoring.data.permissions.canStartMission === true
        }
        actionError={
          actionError
            ? typeof actionError === 'string'
              ? actionError
              : staffResultError(actionError)
            : null
        }
        access={
          awaitingResponse
            ? responsePermissions.data
            : actions.known
              ? monitoring.data?.permissions
              : undefined
        }
        responseAccessLoading={
          !responsePermissions.data && responsePermissions.loading
        }
        responseAccessError={
          !responsePermissions.data && Boolean(responsePermissions.error)
        }
        monitoringSection={
          <MonitoringChecklistSection
            canReviewCorrections={
              monitoring.data?.permissions.canAccessMissionInspection
            }
            showInspectionCorrections
            missionId={mission.id}
            data={monitoring.data?.checklist}
            loading={monitoring.loading && !monitoring.data}
            error={monitoring.data ? undefined : monitoring.error}
            canExecute={
              showAssessmentView
                ? monitoring.data?.permissions.canExecuteMonitoringChecklist
                : false
            }
            canSelectForCustomer={canAssessChecklist}
            canAssess={canAssessChecklist}
            canAttach={
              showAssessmentView
                ? monitoring.data?.permissions.canAttachChecklistEvidence
                : false
            }
            canDetach={
              showAssessmentView
                ? monitoring.data?.permissions.canDetachChecklistEvidence
                : false
            }
            resultStatus={resultApprovalStatus}
            resultNote={monitoring.data?.result?.reviewNote}
            resultKnown={monitoringKnown}
            refresh={refreshWorkspace}
            compact={!checklistPreview}
            compactTitle={
              checklistPreview
                ? undefined
                : showAssessmentView
                  ? t.checklistAssessmentTitle
                  : t.checklistMonitoringTitle
            }
            assessmentOnly={showAssessmentView}
            hideAssessment={!showAssessmentView}
            readOnlyNotice={
              !checklistPreview && !showAssessmentView
                ? t.checklistReadOnlyHint
                : undefined
            }
            preview={checklistPreview}
          />
        }
        resultApprovalStatus={resultApprovalStatus}
        refreshWorkspace={refreshWorkspace}
        mediaRevision={mediaRevision}
        onAccept={handleAccept}
        onCheckWeather={handleCheckWeather}
        onStartWorkflow={handleStartWorkflow}
        onAcceptWeather={handleAcceptWeather}
        onCancelMission={() => setShowCancelMission(true)}
        onOpenReject={() => setShowReject(true)}
      />

      {showCancelMission && (
        <CancelMissionDialog
          missionCode={mission.missionCode ?? mission.id}
          busy={submitting}
          onClose={() => setShowCancelMission(false)}
          onConfirm={handleCancelMission}
        />
      )}

      {showReject ? (
        <RejectDialog
          missionCode={mission.missionCode}
          submitting={submitting}
          onCancel={() => setShowReject(false)}
          onConfirm={handleReject}
        />
      ) : null}
    </>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button, FormField, Modal } from '../../../../../shared/components/ui'
import type { Drone, Mission } from '../../../types/omss'
import { getLanguage, useI18n } from '../../../../../shared/i18n'
import { useMissionMonitoring } from '../../../../mission/hooks/useMissionMonitoring'
import { authSession } from '../../../../auth/api/authSession'
import { inFlightControlMessages } from './InFlightControl.messages'
import './SatelliteFlightMap.css'
import {
  type FlightCommand,
  type ControlStatus,
  type WeatherPreset,
} from '../inFlightTypes'
import { controlBaseUrl } from '../inFlightConstants'
import {
  useRestrictedZones,
  useRestrictedGpsZones,
} from '../useRestrictedZones'
import { AirPressurePanel } from './AirPressurePanel'
import { LidarRadarOverlay } from './LidarRadarOverlay'
import { FlightControls } from './FlightControls'
import { usePreflightReadyStorage } from '../usePreflightReady'
import { useElapsedClock } from '../useElapsedClock'
import { useControlStatus } from '../useControlStatus'
import { useFlightCommand } from '../useFlightCommand'
import { useCockpitAutomation } from '../useCockpitAutomation'
import { useGeofence } from '../useGeofence'
import { useFlightTelemetry } from '../useFlightTelemetry'
import { useMissionActions } from '../useMissionActions'
import { MissionControlHeader } from './MissionControlHeader'
import { MissionControlSide } from './MissionControlSide'
import { PreflightRequiredNotice } from './PreflightRequiredNotice'
import { MissionControlFooter } from './MissionControlFooter'
import { GpsCockpitView } from './GpsCockpitView'
import { MissionControlCamera } from './MissionControlCamera'
import { isConstructionChecklistMission } from '../planHelpers'
import { MissionChecklistPanel } from './MissionChecklistPanel'
import { MissionCapturedMediaPanel, notifyFlightLocalMediaChanged } from './MissionCapturedMediaPanel'

interface Props {
  normalFlightAllowed?: boolean
  mission: Mission
  drone: Drone
  onRTB: () => void
  onEmergency: () => void
  autoStartPlan: boolean
  onAutoStartPlanConsumed: () => void
  onPreflightReady?: () => Promise<void>
  onReviewMedia?: () => void
  onStartFlight?: () => Promise<void>
  onFailureRequested?: (reason: string, wasAirborne: boolean) => Promise<void>
  onFailureLanded?: () => void
}

export default function InFlightControl({
  normalFlightAllowed = false,
  mission,
  drone,
  onRTB,
  onEmergency,
  autoStartPlan,
  onAutoStartPlanConsumed,
  onPreflightReady,
  onReviewMedia,
  onStartFlight,
  onFailureRequested,
  onFailureLanded,
}: Props) {
  const { t } = useI18n(inFlightControlMessages)
  const preflightStorageKey = `omss.droneOperator.preflightReady.${mission.id}.${drone.id}`
  const requiresBackendPreflight = Boolean(onPreflightReady)
  const missionFlightStarted = ['IN_PROGRESS', 'IN_FLIGHT', 'RETURNING'].includes(String(mission.state))
  const [elapsed, setElapsed] = useState(5)
  const [progress, setProgress] = useState(18.2)
  const [isOnline, setIsOnline] = useState(false)
  const [lastCommand, setLastCommand] = useState(t.status.waitingController)
  const [busyCommand, setBusyCommand] = useState<FlightCommand | null>(null)
  const [referenceBusy, setReferenceBusy] = useState(false)
  const referenceBusyRef = useRef(false)
  const [finishFlightBusy, setFinishFlightBusy] = useState(false)
  const [missionFailureRequested, setMissionFailureRequested] = useState(
    Boolean(mission.failureRequestedAt),
  )
  const [failureRequestBusy, setFailureRequestBusy] = useState(false)
  const [failureDialogOpen, setFailureDialogOpen] = useState(false)
  const [failureReason, setFailureReason] = useState('')
  const [failureDialogError, setFailureDialogError] = useState('')
  const [startFlightBusy, setStartFlightBusy] = useState(false)
  const [streamRevision, setStreamRevision] = useState(0)
  const [controlStatus, setControlStatus] = useState<ControlStatus | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [lidarDetailsOpen, setLidarDetailsOpen] = useState(false)
  const [missionPanelOpen, setMissionPanelOpen] = useState(false)
  const [mediaPanelOpen, setMediaPanelOpen] = useState(false)
  const cameraDefaultAppliedRef = useRef(false)
  const [preflightReady, setPreflightReady] = useState(() => {
    if (missionFlightStarted) return true
    if (requiresBackendPreflight) return false
    try {
      return window.localStorage.getItem(preflightStorageKey) === 'true'
    } catch {
      return false
    }
  })
  const restrictedZones = useRestrictedZones()
  const restrictedGpsZones = useRestrictedGpsZones()
  const missionId = mission.backendId ?? mission.id
  // Automatic captures finish before the controller advances the waypoint.
  // Reuse its existing telemetry stream; local-only files have no S3 event yet.
  useEffect(() => {
    if (controlStatus?.missionId !== missionId || !controlStatus.autoPlan) return
    notifyFlightLocalMediaChanged(missionId)
  }, [missionId, controlStatus?.missionId, controlStatus?.autoPlan?.currentIndex,
    controlStatus?.autoPlan?.status, controlStatus?.autoPlan?.active])
  useEffect(() => {
    if (mission.failureRequestedAt) setMissionFailureRequested(true)
  }, [mission.failureRequestedAt])
  const completionMonitoring = useMissionMonitoring(missionId)
  const completionReload = useRef(completionMonitoring.reload)
  completionReload.current = completionMonitoring.reload
  // Evidence mutations only revalidate completion; they never replace the
  // Flight page or reset its camera, map, and control state.
  const refreshCompletion = useCallback(() => completionReload.current(), [])
  const completionChecklist = completionMonitoring.data?.checklist
  const hasAssignedChecklist =
    (completionChecklist?.executions.length ?? 0) > 0
  const canFinishFlight =
    !missionFailureRequested &&
    !completionMonitoring.loading &&
    !completionMonitoring.error &&
    hasAssignedChecklist &&
    completionChecklist?.evidenceQuantity?.ready !== false &&
    completionChecklist?.readyForSubmission === true
  const finishFlightBlockedReason = missionFailureRequested
    ? t.status.failurePending
    : !hasAssignedChecklist
    ? 'Phải gắn checklist trước khi hoàn thành chuyến bay.'
    : completionMonitoring.loading
      ? 'Đang kiểm tra trạng thái checklist và evidence.'
      : completionMonitoring.error
        ? 'Không thể xác minh checklist. Hãy tải lại và thử lại.'
        : 'Phải hoàn thành checklist, tải lên và gắn đủ ảnh/video riêng biệt.'

  const thermalEnabled = controlStatus?.thermalEnabled === true
  const streamUrl = useMemo(
    () =>
      `${controlBaseUrl}/${thermalEnabled ? 'thermal-stream.mjpg' : 'stream.mjpg'}?viewer=operator&v=${streamRevision}`,
    [streamRevision, thermalEnabled],
  )
  const remaining = Math.max(0, mission.estimatedMinutes * 60 - elapsed)
  const {
    geofenceStatus,
    geofenceAlertActive,
    geofenceTone,
    geofenceMessage,
    footerStatusColor,
    footerStatusDot,
  } = useGeofence({ controlStatus, restrictedZones })

  usePreflightReadyStorage({
    missionFlightStarted,
    requiresBackendPreflight,
    setPreflightReady,
    preflightStorageKey,
  })

  useElapsedClock({ setElapsed, setProgress })

  useControlStatus({ setControlStatus, setIsOnline, setStreamRevision })

  const { sendCommand: executeFlightCommand } = useFlightCommand({
    normalFlightAllowed,
    setLastCommand,
    preflightReady,
    mission,
    controlStatus,
    restrictedGpsZones,
    setBusyCommand,
    drone,
    setIsOnline,
    onRTB,
    onEmergency,
  })
  const sendCommand = useCallback(async (...args: Parameters<typeof executeFlightCommand>) => {
    const [command] = args
    const session = authSession.capture()
    await executeFlightCommand(...args)
    if (command === 'photo' || command === 'video_toggle') {
      notifyFlightLocalMediaChanged(missionId, session)
    }
  }, [executeFlightCommand, missionId])

  useCockpitAutomation({
    preflightReady,
    cameraDefaultAppliedRef,
    sendCommand,
    autoStartPlan,
    setLastCommand,
    onAutoStartPlanConsumed,
    mission,
  })

  const {
    cameraTelemetry,
    telemetryBattery,
    batteryDisplay,
    batteryState,
    showBatteryWarning,
    thermalRows,
  } = useFlightTelemetry({ controlStatus })
  const isConstructionChecklist = isConstructionChecklistMission(
    mission.serviceLabel,
  )
  const autoPlan = controlStatus?.autoPlan
  const autoPlanStatus = autoPlan?.status?.toUpperCase()
  const autoPlanProgress =
    autoPlan?.total && autoPlan.total > 0
      ? Math.min(
          100,
          (Math.max(0, autoPlan.currentIndex ?? 0) / autoPlan.total) * 100,
        )
      : null
  const displayedProgress = isConstructionChecklist
    ? ['LANDING', 'COMPLETE', 'COMPLETED'].includes(autoPlanStatus ?? '')
      ? 100
      : (autoPlanProgress ?? progress)
    : progress
  const constructionChecklistAutoPilot =
    isConstructionChecklist &&
    (autoPlan?.active === true ||
      ['RETURNING', 'LANDING'].includes(autoPlanStatus ?? ''))
  const [openNoteWeatherPreset, setActiveWeatherPreset] =
    useState<WeatherPreset>('CLEAR_DAY')
  const handleOnline = useCallback(() => setIsOnline(true), [])
  const handleOffline = useCallback(() => setIsOnline(false), [])
  const handleToggleMore = useCallback(() => setMoreOpen((value) => !value), [])
  const {
    handleReviewMedia,
    handleStartFlight,
    handleFinishFlight,
    handleReferenceCapture,
    handleCommand,
    handleWeatherPreset,
    handlePreflightReady,
  } = useMissionActions({
    mission,
    onReviewMedia,
    onStartFlight,
    startFlightBusy,
    setStartFlightBusy,
    setLastCommand,
    finishFlightBusy,
    setFinishFlightBusy,
    drone,
    normalFlightAllowed,
    referenceBusyRef,
    setReferenceBusy,
    controlStatus,
    setLidarDetailsOpen,
    sendCommand,
    setIsOnline,
    onPreflightReady,
    preflightStorageKey,
    setPreflightReady,
  })

  const closeFailureDialog = useCallback(() => {
    if (failureRequestBusy) return
    setFailureDialogOpen(false)
    setFailureReason('')
    setFailureDialogError('')
  }, [failureRequestBusy])

  const handleRequestMissionFailure = useCallback(async () => {
    if (!onFailureRequested || failureRequestBusy || missionFailureRequested) return
    setFailureReason('')
    setFailureDialogError('')
    setFailureDialogOpen(true)
  }, [failureRequestBusy, missionFailureRequested, onFailureRequested])

  const handleWeatherSelect = useCallback(
    (preset: WeatherPreset) => {
      setActiveWeatherPreset(preset)
      void handleWeatherPreset(preset)
    },
    [handleWeatherPreset],
  )

  const handleConfirmMissionFailure = useCallback(async () => {
    if (!onFailureRequested || failureRequestBusy || missionFailureRequested) return
    const reason = failureReason.trim()
    if (!reason) {
      setFailureDialogError(t.toolbar.failureReasonRequired)
      return
    }

    setFailureRequestBusy(true)
    setFailureDialogError('')
    let requestSaved = false
    try {
      const wasAirborne = controlStatus?.inAir === true
      await onFailureRequested(reason, wasAirborne)
      requestSaved = true
      setMissionFailureRequested(true)
      setLastCommand(t.status.failurePending)
      setFailureDialogOpen(false)
      setFailureReason('')
      if (wasAirborne) {
        await sendCommand('return_to_base', { emergencyReturn: true })
      }
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : getLanguage() === 'en'
            ? 'Could not record the mission failure request'
            : 'Không thể ghi nhận yêu cầu thất bại của Mission'
      setLastCommand(message)
      if (!requestSaved) setFailureDialogError(message)
    } finally {
      setFailureRequestBusy(false)
    }
  }, [
    failureReason,
    failureRequestBusy,
    missionFailureRequested,
    controlStatus?.inAir,
    onFailureRequested,
    sendCommand,
    t.status.failurePending,
    t.toolbar.failureReasonRequired,
  ])

  const failureDialog = failureDialogOpen ? (
    <div className="mission-cockpit-dialog-theme mission-failure-dialog-theme">
      <Modal
        title={t.toolbar.failureTitle}
        tone="danger"
        icon="shield"
        width={520}
        onClose={closeFailureDialog}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={closeFailureDialog}
              disabled={failureRequestBusy}
            >
              {t.toolbar.failureCancel}
            </Button>
            <Button
              variant="danger"
              icon="shield"
              onClick={() => void handleConfirmMissionFailure()}
              loading={failureRequestBusy}
            >
              {failureRequestBusy
                ? t.toolbar.failureSaving
                : t.toolbar.failureSubmit}
            </Button>
          </>
        }
      >
        <p>{t.toolbar.failureConfirm}</p>
        <FormField
          id="mission-failure-reason"
          label={t.toolbar.failureReasonLabel}
          required
          error={failureDialogError || undefined}
        >
          <textarea
            id="mission-failure-reason"
            className="mission-failure-reason-input"
            rows={4}
            maxLength={1000}
            autoFocus
            value={failureReason}
            placeholder={t.toolbar.failureReasonPlaceholder}
            disabled={failureRequestBusy}
            aria-invalid={Boolean(failureDialogError)}
            aria-describedby={
              failureDialogError ? 'mission-failure-reason-error' : undefined
            }
            onChange={(event) => {
              setFailureReason(event.target.value)
              if (failureDialogError) setFailureDialogError('')
            }}
          />
        </FormField>
        <p className="mission-failure-reason-limit">
          {t.toolbar.failureReasonLimit}
        </p>
      </Modal>
    </div>
  ) : null

  const droneStillAirborne = isOnline && controlStatus?.inAir === true
  const failureNotice = missionFailureRequested ? (
    <div role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 12 }}>
      {t.status.failurePending}
      {onFailureLanded && (
        <button
          type="button"
          className="odm-btn odm-btn-rd"
          disabled={droneStillAirborne}
          onClick={onFailureLanded}
        >
          {droneStillAirborne
            ? t.status.failureWaitingForLanding
            : t.status.failureConfirmStop}
        </button>
      )}
    </div>
  ) : null

  if (import.meta.env.VITE_FLIGHT_MAP_ONLY === 'true') {
    return (
      <>
        <GpsCockpitView
          mission={mission}
          controlStatus={controlStatus}
          isOnline={isOnline}
          lastCommand={lastCommand}
          telemetryBattery={telemetryBattery}
          cameraTelemetry={cameraTelemetry}
          busyCommand={busyCommand}
          normalFlightAllowed={normalFlightAllowed}
          preflightReady={preflightReady}
          referenceBusy={referenceBusy}
          handleCommand={handleCommand}
          handleReviewMedia={handleReviewMedia}
          onStartFlight={onStartFlight}
          handleStartFlight={handleStartFlight}
          startFlightBusy={startFlightBusy}
          handleFinishFlight={handleFinishFlight}
          finishFlightBusy={finishFlightBusy}
          handleRequestMissionFailure={handleRequestMissionFailure}
          failureRequestBusy={failureRequestBusy}
          missionFailureRequested={missionFailureRequested}
          canFinishFlight={canFinishFlight}
          finishFlightBlockedReason={finishFlightBlockedReason}
          handleReferenceCapture={handleReferenceCapture}
          drone={drone}
          handlePreflightReady={handlePreflightReady}
        />
        {failureNotice}
        {failureDialog}
      </>
    )
  }

  return (
    <div
      className="mission-control-root"
      style={{
        flex: 1,
        minHeight: '100vh',
        height: '100vh',
        display: 'grid',
        gridTemplateRows: '76px 1fr 42px',
        background: '#020617',
        color: '#e5edf8',
        overflow: 'hidden',
        colorScheme: 'dark',
      }}
    >
      <MissionControlHeader
        drone={drone}
        isOnline={isOnline}
        progress={displayedProgress}
        elapsed={elapsed}
        remaining={remaining}
      />

      <main
        className="mission-control-workspace"
        style={{
          minHeight: 0,
          height: '100%',
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns:
            'minmax(0, 1.45fr) minmax(360px, 0.74fr) minmax(280px, 0.62fr)',
          gridTemplateRows: 'minmax(350px, 1fr) auto',
          alignItems: 'stretch',
          gap: 12,
          padding: '10px 14px 10px',
          background:
            'radial-gradient(circle at 28% 10%, rgba(37, 99, 235, 0.12), transparent 34%), #020617',
        }}
      >
        <MissionControlCamera
          streamUrl={streamUrl}
          isOnline={isOnline}
          handleOnline={handleOnline}
          handleOffline={handleOffline}
          controlStatus={controlStatus}
          thermalEnabled={thermalEnabled}
          thermalRows={thermalRows}
          showBatteryWarning={showBatteryWarning}
          geofenceAlertActive={geofenceAlertActive}
          batteryState={batteryState}
          batteryDisplay={batteryDisplay}
          lastCommand={lastCommand}
          geofenceTone={geofenceTone}
          geofenceStatus={geofenceStatus}
          geofenceMessage={geofenceMessage}
          weatherPreset={openNoteWeatherPreset}
        />

        <section
          className="mission-control-lidar"
          style={{
            minWidth: 0,
            minHeight: 0,
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: 8,
            overflowX: 'hidden',
            overflowY: 'auto',
            paddingRight: 2,
            scrollbarGutter: 'stable',
          }}
        >
          <LidarRadarOverlay
            status={controlStatus}
            displayOnly={constructionChecklistAutoPilot}
          />
          <AirPressurePanel status={controlStatus} />
        </section>

        <section
          className="mission-control-controls"
          style={{
            gridColumn: '1 / 3',
            minWidth: 0,
            overflow: 'visible',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {failureNotice}
          <FlightControls
            missionId={missionId}
            canFly={normalFlightAllowed && preflightReady}
            busyCommand={busyCommand}
            lidarDetailsOpen={lidarDetailsOpen}
            moreOpen={moreOpen}
            status={controlStatus}
            onCommand={handleCommand}
            onWeatherPreset={handleWeatherSelect}
            onToggleMore={handleToggleMore}
            onReviewMedia={handleReviewMedia}
            onFinishFlight={handleFinishFlight}
            finishFlightBusy={finishFlightBusy}
            onFailMission={handleRequestMissionFailure}
            failMissionBusy={failureRequestBusy}
            missionFailureRequested={missionFailureRequested}
            canFinishFlight={canFinishFlight}
            finishFlightBlockedReason={finishFlightBlockedReason}
            onReferenceCapture={handleReferenceCapture}
            referenceBusy={referenceBusy}
          />
        </section>

        {missionPanelOpen ? (
          <MissionChecklistPanel
            mission={mission}
            progress={displayedProgress}
            onChecklistChanged={refreshCompletion}
          />
        ) : mediaPanelOpen ? (
          <MissionCapturedMediaPanel mission={mission} />
        ) : (
          <MissionControlSide
            controlStatus={controlStatus}
            lidarDetailsOpen={lidarDetailsOpen}
            view="overview"
            progress={displayedProgress}
            mission={mission}
          />
        )}

        {!preflightReady && normalFlightAllowed && (
          <PreflightRequiredNotice
            mission={mission}
            drone={drone}
            handlePreflightReady={handlePreflightReady}
          />
        )}
      </main>

      <MissionControlFooter
        mission={mission}
        footerStatusColor={footerStatusColor}
        footerStatusDot={footerStatusDot}
        geofenceMessage={geofenceMessage}
        missionPanelOpen={missionPanelOpen}
        mediaPanelOpen={mediaPanelOpen}
        onShowChecklist={() => {
          setMissionPanelOpen(true)
          setMediaPanelOpen(false)
        }}
        onShowMedia={() => {
          setMissionPanelOpen(false)
          setMediaPanelOpen(true)
        }}
        onShowOverview={() => {
          setMissionPanelOpen(false)
          setMediaPanelOpen(false)
        }}
      />
      {failureDialog}
    </div>
  )
}

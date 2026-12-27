import { FlightPurposeDraftReview } from '../../../../mission/FlightPurposeDraftReview'
import type { OperatorMission } from '../../../types/mission'
import type { MissionPermissions } from '../../../../mission/types/permissions'
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { MissionResultApprovalStatus } from '../../../../mission/types/mission'
import type {
  RuntimePreflightStatus,
  WeatherPreflightStatus,
  PostflightCheckStatus,
} from '../types'
import { Icon } from '../../../../../shared/components/Icon'
import {
  readStoredPreflightState,
  fetchPersistedPreflight,
  fetchLatestPostflightCheck,
} from '../checkData'
import { isAwaitingResponse } from '../missionResponse'
import { MissionMaintenanceAlert } from './MissionMaintenanceAlert'
import { MissionHeader } from './MissionHeader'
import { DecisionSummary } from './DecisionSummary'
import { MissionMapCard } from './MissionMapCard'
import { MissionInfoCard } from './MissionInfoCard'
import { ManagerNoteCard } from './ManagerNoteCard'
import { DroneDeviceCard } from './DroneDeviceCard'
import { PrecheckCard } from './PrecheckCard'
import { WeatherCard } from './WeatherCard'
import { MissionWorkflowProgress } from './MissionWorkflowProgress'
import { PostcheckCard } from './PostcheckCard'
import { MissionUploadedMedia } from '../../../../media/components/MissionUploadedMedia'
import { useI18n } from '../../../../../shared/i18n'
import { missionDetailPageMessages } from '../MissionDetailPage.messages'
import { StatusBadge } from '../../../../../shared/components/odm/StatusBadge'

type MissionTab = 'overview' | 'checklist' | 'checks' | 'weather' | 'media'

// ─── Dashboard shell ──────────────────────────────────────────────────────────

export function MissionDashboard({
  mission,
  submitting,
  weatherStatus,
  weatherLoading,
  showWeatherDuringRefresh = false,
  actionError,
  access,
  responseAccessLoading = false,
  responseAccessError = false,
  monitoringSection,
  resultApprovalStatus,
  refreshWorkspace,
  mediaRevision,
  onAccept,
  onCheckWeather,
  onStartWorkflow,
  onAcceptWeather,
  onCancelMission,
  onOpenReject,
}: {
  mission: OperatorMission
  submitting: boolean
  weatherStatus: WeatherPreflightStatus | null
  weatherLoading: boolean
  showWeatherDuringRefresh?: boolean
  actionError: string | null
  access?: MissionPermissions
  responseAccessLoading?: boolean
  responseAccessError?: boolean
  monitoringSection: ReactNode
  resultApprovalStatus: MissionResultApprovalStatus | null
  refreshWorkspace: () => void
  mediaRevision: number
  onAccept: () => void
  onCheckWeather?: () => void
  onStartWorkflow: () => void
  onAcceptWeather: () => void
  onCancelMission: () => void
  onOpenReject: () => void
}) {
  const { t } = useI18n(missionDetailPageMessages)
  const devices = (mission.deviceAssignments ?? []).filter((device) => device.deviceId)
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const deviceId = devices.some((device) => device.deviceId === selectedDeviceId)
    ? selectedDeviceId
    : devices[0]?.deviceId ?? mission.deviceId
  const [preflightStatus, setPreflightStatus] =
    useState<RuntimePreflightStatus | null>(() =>
      readStoredPreflightState(mission.id, deviceId),
    )
  const [postflightStatus, setPostflightStatus] =
    useState<PostflightCheckStatus | null>(null)
  const [tab, setTab] = useState<MissionTab>('overview')
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const canViewMissionMedia =
    access?.canInspectDevice === true ||
    access?.canUploadMedia === true ||
    mission.status === 'COMPLETED' ||
    (mission.backendStatus === 'AWAITING_REVIEW' ||
      mission.backendStatus === 'PENDING_REVIEW')
  const flightPermitApproved = mission.flightPermitStatus === 'APPROVED'
  const flightPermitRejected = mission.flightPermitStatus === 'REJECTED'
  const tabs: Array<{ id: MissionTab; label: string }> = [
    { id: 'overview', label: t.tabOverview },
    { id: 'checklist', label: t.tabChecklist },
    { id: 'checks', label: t.tabDeviceChecks },
    { id: 'weather', label: t.tabWeatherResults },
    ...(canViewMissionMedia
      ? [{ id: 'media' as const, label: t.tabMedia }]
      : []),
  ]

  useEffect(() => {
    if (!canViewMissionMedia && tab === 'media') setTab('overview')
  }, [canViewMissionMedia, tab])

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
    if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + tabs.length) % tabs.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = tabs.length - 1
    if (nextIndex == null) return

    event.preventDefault()
    const nextTab = tabs[nextIndex]
    setTab(nextTab.id)
    tabButtonRefs.current[nextIndex]?.focus()
  }

  useEffect(() => {
    setPreflightStatus(readStoredPreflightState(mission.id, deviceId))
    setPostflightStatus(null)
    const controller = new AbortController()
    fetchPersistedPreflight(mission.id, controller.signal, deviceId ?? undefined)
      .then((status) => {
        if (status) setPreflightStatus(status)
      })
      .catch(() => {
        // Local precheck cache is still shown if backend history is unavailable.
      })
    fetchLatestPostflightCheck(mission.id, controller.signal, deviceId ?? undefined)
      .then((status) => {
        setPostflightStatus(status)
      })
      .catch(() => {
        setPostflightStatus(null)
      })
    return () => controller.abort()
  }, [deviceId, mission.id])

  if (mission.myResponseStatus === 'REJECTED') {
    return (
      <div className="mds-dashboard">

        <MissionHeader mission={mission} />
        <section className="mds-action-bar" aria-labelledby="declined-mission-heading">
          <div className="mds-action-bar-text">
            <h2 id="declined-mission-heading" className="mds-card-heading">
              {t.declinedHistoryTitle}
            </h2>
            <p>{t.declinedHistoryDescription}</p>
          </div>
        </section>
      </div>
    )
  }

  if (isAwaitingResponse(mission)) {
    return (
      <div className="mds-dashboard mds-pending">
      <FlightPurposeDraftReview missionId={mission.id} canReview={mission.status !== "COMPLETED" && mission.status !== "IN_PROGRESS"} />
        <MissionHeader
          mission={mission}
          access={access}
          resultApprovalStatus={resultApprovalStatus}
        />
        <MissionWorkflowProgress
          mission={mission}
          resultApprovalStatus={resultApprovalStatus}
          canOperatePayload={access?.canOperatePayload}
        />
        <DecisionSummary mission={mission} />
        <div
          className="mds-action-bar"
          role="group"
          aria-labelledby="mission-response-heading"
        >
          <div className="mds-action-bar-text">
            <h2 id="mission-response-heading" className="mds-card-heading">
              {t.acceptPromptTitle}
            </h2>
            {access?.canRespond !== true && (
              <small>
                {responseAccessLoading
                  ? t.responseAccessLoading
                  : responseAccessError
                    ? t.responseAccessError
                    : t.responseAccessDenied}
              </small>
            )}
          </div>
          <div className="mds-action-bar-buttons">
            <button
              type="button"
              className="odm-btn odm-btn-rd"
              onClick={onOpenReject}
              disabled={submitting || access?.canRespond !== true}
            >
              {t.rejectAction}
            </button>
            <button
              type="button"
              className="odm-btn odm-btn-p"
              onClick={onAccept}
              disabled={submitting || access?.canRespond !== true}
            >
              {submitting ? t.processingAction : t.acceptAction}
            </button>
          </div>
        </div>
        {actionError ? (
          <div
            role="alert"
            style={{
              marginBottom: 12,
              padding: '10px 14px',
              borderRadius: 8,
              background: 'var(--red-bg)',
              color: 'var(--red-fg)',
              border: '1px solid var(--red-dot)',
              fontSize: 13,
            }}
          >
            {actionError}
          </div>
        ) : null}
        <div className="mds-pending-grid">
          <div className="mds-col mds-pending-primary">
            <MissionMapCard mission={mission} />
            <details open className="odm-card mds-pending-checklist">
              <summary>
                <span>{t.checklistExecutionTitle}</span>
                <small>
                  <Icon name="lock" width={14} height={14} aria-hidden="true" />
                  {t.checklistPreviewHint}
                </small>
              </summary>
              <div className="mds-pending-checklist-body">
                {monitoringSection}
              </div>
            </details>
          </div>
          <div className="mds-col mds-pending-secondary">
            <MissionInfoCard mission={mission} compact />
            <DroneDeviceCard mission={mission} compact />
            {mission.managerNote ? <ManagerNoteCard mission={mission} /> : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mds-dashboard">
      <FlightPurposeDraftReview missionId={mission.id} canReview={mission.status !== "COMPLETED" && mission.status !== "IN_PROGRESS"} />
      {/* ── Header ── */}
      <MissionHeader
        mission={mission}
        access={access}
        submitting={submitting}
        weatherStatus={weatherStatus}
        weatherLoading={weatherLoading}
        resultApprovalStatus={resultApprovalStatus}
        onStartWorkflow={onStartWorkflow}
      />

      {devices.filter((device) =>
        (device.deviceStatus ?? (device.deviceId === mission.deviceId ? mission.deviceStatus : null)) === 'MAINTENANCE',
      ).map((device) => (
        <MissionMaintenanceAlert
          key={device.id ?? device.deviceId}
          missionId={mission.id}
          device={device}
          canRequest={Boolean(access?.canOperatePayload || access?.canControlFlight) &&
            ['PENDING_CONFIRMATION', 'READY'].includes(mission.backendStatus ?? mission.status)}
          onRequested={refreshWorkspace}
        />
      ))}

      <MissionWorkflowProgress
        mission={mission}
        resultApprovalStatus={resultApprovalStatus}
        canOperatePayload={access?.canOperatePayload}
      />

      {(access?.canStartMission === true || showWeatherDuringRefresh) && flightPermitApproved ? (
        <div className="mds-weather-review">
          <WeatherCard
            weather={weatherStatus}
            location={mission.location || undefined}
            weatherNotBefore={mission.flightPermitUpdatedAt}
            loading={weatherLoading}
            reviewMode
            canCheckWeather
            checkingWeather={submitting || showWeatherDuringRefresh}
            onCheckWeather={onCheckWeather ?? onStartWorkflow}
            canCancelMission={access?.canCancelMission === true}
            onCancelMission={onCancelMission}
            canApproveWeather={access?.canStartMission === true || showWeatherDuringRefresh}
            approvingWeather={submitting || showWeatherDuringRefresh}
            onApproveWeather={onAcceptWeather}
          />
        </div>
      ) : access?.canStartMission === true ? (
        <div className="mds-weather-review">
          <section className="odm-card" aria-labelledby="mds-flight-permit-heading">
            <div className="odm-card-header">
              <h2 id="mds-flight-permit-heading" className="mds-card-heading">
                {t.flightPermitTitle}
              </h2>
              <StatusBadge tone={flightPermitRejected ? 'red' : 'yellow'}>
                {flightPermitRejected
                  ? t.flightPermitRejected
                  : t.flightPermitPending}
              </StatusBadge>
            </div>
            <div className="odm-card-body">
              <p role="status" aria-live="polite">
                {flightPermitRejected
                  ? t.flightPermitRejectedHelp
                  : t.flightPermitPendingHelp}
              </p>
            </div>
          </section>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            borderRadius: 8,
            background: 'var(--red-bg)',
            color: 'var(--red-fg)',
            border: '1px solid var(--red-dot)',
            fontSize: 13,
          }}
        >
          {actionError}
        </div>
      ) : null}

      <div className="mds-tabs" role="tablist" aria-label={t.contentAria}>
        {tabs.map((item, index) => (
          <button
            key={item.id}
            ref={(node) => {
              tabButtonRefs.current[index] = node
            }}
            type="button"
            role="tab"
            id={`mds-tab-${item.id}`}
            aria-controls="mds-tab-panel"
            aria-selected={tab === item.id}
            tabIndex={tab === item.id ? 0 : -1}
            className={`mds-tab${tab === item.id ? ' is-active' : ''}`}
            onClick={() => setTab(item.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        className="mds-tab-panel"
        id="mds-tab-panel"
        role="tabpanel"
        aria-labelledby={`mds-tab-${tab}`}
        tabIndex={0}
      >
        {tab === 'overview' ? (
          <div className="mds-tab-grid mds-overview-grid">
            <div className="mds-col">
              <MissionMapCard mission={mission} />
            </div>
            <div className="mds-col mds-sticky-col">
              <MissionInfoCard mission={mission} overview />
              {mission.managerNote ? (
                <ManagerNoteCard mission={mission} />
              ) : null}
            </div>
            <div className="mds-overview-device">
              <DroneDeviceCard mission={mission} overview />
            </div>
          </div>
        ) : null}

        {tab === 'checklist' ? (
          <div className="mds-checklist-panel">{monitoringSection}</div>
        ) : null}

        {tab === 'checks' ? (
          <div className="mds-device-checks">
            {devices.length > 0 && <div className="mds-device-selector" role="group" aria-label="Chọn thiết bị">
              {devices.map((device) => <button type="button" key={device.deviceId}
                aria-pressed={deviceId === device.deviceId}
                onClick={() => setSelectedDeviceId(device.deviceId!)}>
                <strong>{device.deviceCode || device.deviceSerialNumber || 'Drone'}</strong>
                <span>{device.deviceName}</span>
              </button>)}
            </div>}
          <div className="mds-tab-grid mds-checks-grid">
            <div className="mds-col">
              <PrecheckCard
                preflight={preflightStatus}
                weather={weatherStatus}
              />
              {access?.canStartMission !== true && !flightPermitApproved ? (
                <section className="odm-card" aria-labelledby="mds-flight-permit-checks-heading">
                  <div className="odm-card-header">
                    <h2 id="mds-flight-permit-checks-heading" className="mds-card-heading">
                      {t.flightPermitTitle}
                    </h2>
                    <StatusBadge tone={flightPermitRejected ? 'red' : 'yellow'}>
                      {flightPermitRejected
                        ? t.flightPermitRejected
                        : t.flightPermitPending}
                    </StatusBadge>
                  </div>
                  <div className="odm-card-body">
                    <p role="status">
                      {flightPermitRejected
                        ? t.flightPermitRejectedHelp
                        : t.flightPermitPendingHelp}
                    </p>
                  </div>
                </section>
              ) : null}
            </div>
            <div className="mds-col">
              <PostcheckCard postflight={postflightStatus} />
            </div>
          </div>
          </div>
        ) : null}

        {tab === 'weather' ? (
          <WeatherCard
            weather={weatherStatus}
            location={mission.location || undefined}
            weatherNotBefore={mission.flightPermitUpdatedAt}
            loading={weatherLoading}
          />
        ) : null}

        {tab === 'media' && canViewMissionMedia ? (
          <MissionUploadedMedia
            missionId={mission.id}
            reviewStatus={resultApprovalStatus}
            onChanged={refreshWorkspace}
            refreshKey={mediaRevision}
          />
        ) : null}
      </div>
    </div>
  )
}

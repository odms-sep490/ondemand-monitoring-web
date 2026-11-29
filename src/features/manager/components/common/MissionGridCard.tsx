import {
  ApartmentOutlined,
  ArrowRightOutlined,
  BulbOutlined,
  CloseOutlined,
  LoadingOutlined,
  SendOutlined,
} from '@ant-design/icons'
import { useEffect, useRef, useState } from 'react'
import type { OrderChecklistSnapshot, OrderDetail } from '../../types/orders'
import type { MissionRecommendationsResponse, MissionResponse } from '../../types/missions'
import type { ExecutionPlan } from '../../types/planning'
import { StatusBadge, toUiTone } from '../../../../shared/components/ui'
import {
  missionStatusLabel,
  missionStatusTone,
} from '../../../../shared/lib/statusTone'
import { managerHref } from '../../routes'
import { OrderIcon } from './OrderIcon'
import { planningSchedule } from './planningSchedule'
import { planningApi } from '../../api/planningApi'
import { missionsApi } from '../../api/missionsApi'
import { planningError } from '../../lib/planningErrors'
import { getVisibleMissionStaffAssignments } from '../../lib/missionStaffAssignments'
import { canAssignMissionDrone } from '../../lib/missionDroneAssignments'
import { droneApi, type AvailableDrone } from '../../../staff/api/droneApi'
import { MissionUpdatePanel } from './MissionUpdatePanel'
import {
  MissionGridDeviceList,
  MissionGridStaffList,
} from './MissionGridResourceLists'
import { MissionGridAddDeviceForm } from './MissionGridAddDeviceForm'
import { MissionGridFlyingDrone } from './MissionGridDroneSprite'
import { useDroneAssignmentAnimation } from './useDroneAssignmentAnimation'
import { useI18n } from '../../../../shared/i18n'
import { missionGridCardMessages } from './MissionGridCard.messages'
import './MissionGridCard.css'
import './MissionGridDroneAssignment.css'

interface MissionGridCardProps {
  planningHref?: string
  sourceMission?: { id: string; code?: string }

  mission: MissionResponse
  order: OrderDetail
  plan: ExecutionPlan
  orderChecklistItems: OrderChecklistSnapshot[]
  disabled: boolean
  onPlanChanged: () => void
  onRequestReason: (
    title: string,
    hint: string,
    onConfirm: (reason: string) => Promise<void>,
  ) => void
  onEditMission?: (mission: MissionResponse) => void
}

export function MissionGridCard({
  mission,
  order,
  plan,
  orderChecklistItems,
  disabled,
  onPlanChanged,
  onRequestReason,
  onEditMission,
  planningHref,
  sourceMission,
}: MissionGridCardProps) {
  const { t } = useI18n(missionGridCardMessages)
  const isPlanning = mission.status === 'PLANNING'
  const isReady = mission.status === 'READY'
  const isCancelled = mission.status === 'CANCELLED'
  const canEditResources = !disabled && isPlanning
  const hasFlightWindow = Boolean(
    mission.scheduledStartAt && mission.scheduledEndAt,
  )
  const requiresScheduleBeforeAssignment =
    canEditResources && !hasFlightWindow
  const cardRef = useRef<HTMLElement>(null)
  const missionIdRef = useRef(mission.id)
  missionIdRef.current = mission.id
  const animation = useDroneAssignmentAnimation(cardRef)
  const sourceRefs = useRef(new Map<string, HTMLDivElement>())
  const assignmentAttemptRef = useRef(0)
  const recommendationAttemptRef = useRef(0)
  const deviceLoadAttemptRef = useRef(0)
  const assignmentInProgressRef = useRef(false)
  const revealTimerRef = useRef<number | null>(null)

  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [recommendationData, setRecommendationData] = useState<MissionRecommendationsResponse | null>(null)
  const [recommendationError, setRecommendationError] = useState('')
  const [generatingRecommendations, setGeneratingRecommendations] = useState(false)
  const [activeDeviceId, setActiveDeviceId] = useState('')
  const [revealedDeviceId, setRevealedDeviceId] = useState<string | null>(null)

  // Add Device Popover state
  const [showAddDevice, setShowAddDevice] = useState(false)
  const [availableDrones, setAvailableDrones] = useState<AvailableDrone[]>([])
  const [selectedDeviceRole, setSelectedDeviceRole] = useState('MAIN')
  const [loadingDevices, setLoadingDevices] = useState(false)

  useEffect(() => {
    return () => {
      assignmentAttemptRef.current += 1
      recommendationAttemptRef.current += 1
      deviceLoadAttemptRef.current += 1
      assignmentInProgressRef.current = false
      animation.cancel()
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current)
      }
      sourceRefs.current.clear()
    }
  }, [animation.cancel, mission.id])

  useEffect(() => {
    animation.reset()
  }, [animation.reset, mission.id])

  useEffect(() => {
    setRecommendationData(null)
    setRecommendationError('')
    setErrorMsg('')
  }, [mission.id, hasFlightWindow])

  useEffect(() => {
    if (animation.phase !== 'SUCCESS') return
    const timer = window.setTimeout(() => animation.reset(), 1800)
    return () => window.clearTimeout(timer)
  }, [animation.phase, animation.reset])

  // Assigned checklists for this mission
  const scope = plan.missions.find((m) => m.missionId === mission.id)
  const assignedChecklistIds: string[] = scope?.checklistItemIds || []
  const assignedChecklists = orderChecklistItems.filter((item) =>
    assignedChecklistIds.includes(item.id),
  )

  // Staff and device counts
  const assignedStaff = getVisibleMissionStaffAssignments(
    mission.status,
    mission.staffAssignments,
  )
  const assignedStaffCount = new Set(
    assignedStaff.map((assignment) => assignment.staffId),
  ).size
  const currentDevices =
    mission.deviceAssignments && mission.deviceAssignments.length > 0
      ? mission.deviceAssignments
      : mission.droneId || mission.deviceId
        ? [
            {
              id: mission.deviceId || mission.droneId || 'default-device',
              deviceId: mission.deviceId || mission.droneId || '',
              deviceCode: mission.deviceCode || mission.droneCode || null,
              deviceName: mission.deviceName || mission.deviceCode || 'Drone',
              deviceSerialNumber: null,
              deviceStatus: null,
              deviceRole: 'MAIN' as const,
              checkupStatus: 'PENDING' as const,
              assignedAt: null,
            },
          ]
        : []
  const assignedDeviceIds = new Set(
    currentDevices
      .map((assignment) => assignment.deviceId)
      .filter((deviceId): deviceId is string => Boolean(deviceId)),
  )
  const assignableDrones = availableDrones.filter(
    (drone) => !assignedDeviceIds.has(drone.id),
  )
  const maxStaff = 10
  const maxDevices = 10

  // 1. Remove Checklist Item (Click [X])
  async function handleRemoveChecklist(itemId: string) {
    if (disabled || busy || !isPlanning || mission.purpose === 'REWORK') return
    const remainingIds = assignedChecklistIds.filter(
      (id: string) => id !== itemId,
    )
    if (remainingIds.length === 0) {
      setErrorMsg(t.errMinWork)
      return
    }
    setBusy(true)
    setErrorMsg('')
    try {
      await planningApi.updateMissionChecklistAssignments(
        mission.id,
        plan.revision,
        remainingIds,
      )
      onPlanChanged()
    } catch (err: unknown) {
      setErrorMsg(planningError(err))
    } finally {
      setBusy(false)
    }
  }

  // 3. Open Add Device
  async function handleOpenAddDevice() {
    if (!hasFlightWindow) {
      setErrorMsg(t.scheduleRequiredForDevices)
      return
    }
    const missionId = mission.id
    const requestId = ++deviceLoadAttemptRef.current
    setShowAddDevice(true)
    setAvailableDrones([])
    setLoadingDevices(true)
    setErrorMsg('')
    try {
      const drones = await droneApi.getAvailable(missionId)
      if (
        requestId !== deviceLoadAttemptRef.current ||
        missionId !== missionIdRef.current
      ) return
      setAvailableDrones(drones)
    } catch (err: unknown) {
      if (
        requestId !== deviceLoadAttemptRef.current ||
        missionId !== missionIdRef.current
      ) return
      setErrorMsg(planningError(err))
    } finally {
      if (
        requestId === deviceLoadAttemptRef.current &&
        missionId === missionIdRef.current
      ) setLoadingDevices(false)
    }
  }

  // Submit Add Device
  function handleConfirmAddDevice(deviceId: string) {
    if (!deviceId || busy || assignmentInProgressRef.current) return
    const missionId = mission.id
    const intentId = assignmentAttemptRef.current
    const doAssign = async () => {
      if (
        missionId !== missionIdRef.current ||
        intentId !== assignmentAttemptRef.current
      ) return
      if (assignmentInProgressRef.current) return
      assignmentInProgressRef.current = true
      const requestId = ++assignmentAttemptRef.current
      const isCurrentRequest = () =>
        requestId === assignmentAttemptRef.current &&
        missionId === missionIdRef.current
      setBusy(true)
      setActiveDeviceId(deviceId)
      setErrorMsg('')
      const requestSettled = { current: false }
      try {
        const flight = animation.flyToTarget(
          sourceRefs.current.get(deviceId) ?? null,
          animation.targetRef.current,
          () => {
            if (isCurrentRequest() && !requestSettled.current) {
              animation.awaitConfirmation()
            }
          },
        )
        const assignment = missionsApi
          .assignDevice(missionId, deviceId, selectedDeviceRole)
          .then(
            (response) => {
              requestSettled.current = true
              return response
            },
            (error: unknown) => {
              requestSettled.current = true
              throw error
            },
          )
        await Promise.all([assignment, flight])
        if (!isCurrentRequest()) return
        await animation.land()
        if (!isCurrentRequest()) return
        setRevealedDeviceId(deviceId)
        setShowAddDevice(false)
        try {
          await onPlanChanged()
        } catch {
          // Assignment is already confirmed by the server. Keep the success state;
          // the parent query owns refresh errors and remains the source of truth.
        }
        if (!isCurrentRequest()) return
        if (revealTimerRef.current !== null) {
          window.clearTimeout(revealTimerRef.current)
        }
        revealTimerRef.current = window.setTimeout(() => {
          setRevealedDeviceId((current) =>
            current === deviceId ? null : current,
          )
        }, 900)
      } catch (err: unknown) {
        if (!isCurrentRequest()) return
        await animation.rollback()
        if (!isCurrentRequest()) return
        setErrorMsg(planningError(err))
      } finally {
        if (isCurrentRequest()) {
          requestSettled.current = true
          assignmentInProgressRef.current = false
          setActiveDeviceId('')
          setBusy(false)
        }
      }
    }

    if (isReady) {
      onRequestReason(
        t.reasonAddDeviceTitle,
        t.reasonAddDeviceHint,
        async () => {
          await doAssign()
        },
      )
    } else {
      void doAssign()
    }
  }

  // Remove Device
  function handleRemoveDevice(assignmentId: string) {
    if (disabled || busy) return
    const doRemove = async () => {
      setBusy(true)
      setErrorMsg('')
      try {
        await missionsApi.removeDevice(mission.id, assignmentId)
        onPlanChanged()
      } catch (err: unknown) {
        setErrorMsg(planningError(err))
      } finally {
        setBusy(false)
      }
    }

    if (isReady) {
      onRequestReason(
        t.reasonRemoveDeviceTitle,
        t.reasonRemoveDeviceHint,
        async () => {
          await doRemove()
        },
      )
    } else {
      void doRemove()
    }
  }

  // 4. Cancel Mission
  function handleCancelMission() {
    onRequestReason(
      t.cancelMission(mission.missionCode ?? ''),
      t.reasonCancelHint,
      async (reason) => {
        setBusy(true)
        try {
          await planningApi.cancelMission(mission.id, {
            expectedPlanRevision: plan.revision,
            reason: reason.trim(),
          })
          onPlanChanged()
        } catch (err: unknown) {
          setErrorMsg(planningError(err))
        } finally {
          setBusy(false)
        }
      },
    )
  }

  async function handleConfirmPlanning() {
    if (disabled || busy || !isPlanning || plan.planStatus !== 'FINALIZED')
      return
    setBusy(true)
    setErrorMsg('')
    try {
      await missionsApi.confirmMissionPlanning(mission.id)
      onPlanChanged()
    } catch (err: unknown) {
      setErrorMsg(planningError(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleGenerateRecommendations() {
    if (generatingRecommendations) return
    const missionId = mission.id
    const requestId = ++recommendationAttemptRef.current
    setGeneratingRecommendations(true)
    setRecommendationError('')
    setRecommendationData(null)
    try {
      const result = await missionsApi.generateRecommendations(missionId)
      if (
        requestId !== recommendationAttemptRef.current ||
        missionId !== missionIdRef.current
      ) return
      setRecommendationData(result)
    } catch (err: unknown) {
      if (
        requestId !== recommendationAttemptRef.current ||
        missionId !== missionIdRef.current
      ) return
      setRecommendationError(planningError(err))
    } finally {
      if (
        requestId === recommendationAttemptRef.current &&
        missionId === missionIdRef.current
      ) {
        setGeneratingRecommendations(false)
      }
    }
  }

  const cardStatusClass = isCancelled
    ? 'is-cancelled'
    : isReady
      ? 'is-ready'
      : 'is-planning'

  return (
    <article
      ref={cardRef}
      className={`odm-mission-grid-card ${cardStatusClass}`}
      aria-label={mission.missionCode}
    >
      {/* Header */}
      <div className="odm-mcard-header">
        <div className="odm-mcard-title-group">
          <strong>
            <a
              href={managerHref({
                screen: 'missionDetail',
                missionId: mission.id,
              })}
            >
              {mission.missionCode || t.mission}
            </a>
          </strong>
          <span>{mission.scopeLabel || mission.orderTitle || t.orderScope}</span>
          {(sourceMission || mission.inspectionSourceMissionId || mission.resultRevisionCaseId) && (
            <div className="odm-mcard-origin">
              <span>{t.originLabel}</span>
              {sourceMission || mission.inspectionSourceMissionId ? (
                <a href={managerHref({ screen: 'missionDetail', missionId: sourceMission?.id ?? mission.inspectionSourceMissionId! })}>
                  {sourceMission?.code ?? t.viewSourceMission}
                </a>
              ) : <span>{t.customerRequest}</span>}
            </div>
          )}
        </div>
        <div className="odm-mcard-inline">
          <StatusBadge tone={mission.purpose === 'REWORK' ? 'warning' : 'info'}>
            {mission.inspectionCorrectionId ? t.internalSupplement : mission.purpose === 'REWORK' ? t.customerRework : t.originalMission}
          </StatusBadge>
          <StatusBadge
            tone={toUiTone(missionStatusTone[mission.status] ?? 'gray')}
          >
            {missionStatusLabel[mission.status] ?? mission.status}
          </StatusBadge>
          <button
            type="button"
            className="odm-btn odm-btn-sm odm-mcard-ai-estimate"
            onClick={() => void handleGenerateRecommendations()}
            disabled={disabled || !isPlanning || generatingRecommendations}
            title={t.recommendationTitle}
          >
            {generatingRecommendations ? (
              <LoadingOutlined spin aria-hidden="true" />
            ) : (
              <BulbOutlined aria-hidden="true" />
            )}
            <span>{generatingRecommendations ? t.recommendationGenerating : t.recommendationButton}</span>
          </button>
          {isPlanning &&
            mission.purpose !== 'REWORK' &&
            plan.planStatus === 'FINALIZED' &&
            !disabled && (
              <button
                type="button"
                className="odm-btn odm-btn-sm odm-btn-p"
                disabled={busy}
                onClick={() => void handleConfirmPlanning()}
                title={t.confirmMissionTitle(mission.missionCode ?? '')}
              >
                {busy ? t.confirmingMission : t.confirmMission}
              </button>
            )}
          {isPlanning &&
            !disabled &&
            (onEditMission ? (
              <button
                type="button"
                className="odm-btn odm-btn-sm"
                disabled={disabled || busy}
                onClick={() => onEditMission(mission)}
                title={t.editTitle(mission.missionCode ?? '')}
              >
                {t.edit}
              </button>
            ) : (
              <MissionUpdatePanel
                mission={mission}
                order={order}
                plan={plan}
                orderChecklistItems={orderChecklistItems}
                disabled={disabled || busy}
                onUpdated={onPlanChanged}
              />
            ))}
        </div>
      </div>

      {errorMsg && (
        <div className="odm-mcard-error" role="alert">
          {planningError(new Error(errorMsg))}
        </div>
      )}

      {recommendationError && (
        <p className="odm-mcard-error" role="alert">
          {planningError(new Error(recommendationError))}
        </p>
      )}
      {recommendationData && (
        <section className="odm-mcard-ai-estimate-result odm-mcard-recommendations">
          <div className="odm-mcard-recommendations-heading">
            <span>{t.recommendationTitle}</span>
            <small>{recommendationData.aiEstimation.model}</small>
          </div>
          <div className="odm-mcard-recommendation-results">
            <p>{t.recommendationSearchWindow(recommendationData.searchWindow.from, recommendationData.searchWindow.to)}</p>
            <p>{t.recommendationWindow(
              recommendationData.fixedTimeWindow.start,
              recommendationData.fixedTimeWindow.end,
              recommendationData.fixedTimeWindow.timezone,
            )}</p>
            <div className="odm-mcard-recommendation-ai">
              <strong>{t.recommendationEstimate(
                recommendationData.aiEstimation.minimumSuggestedDevices,
                recommendationData.aiEstimation.recommendedDevices,
              )}</strong>
              <details className="odm-recommendation-details"><summary>{t.recommendationReason}</summary>
              {recommendationData.aiEstimation.reason && <p>{recommendationData.aiEstimation.reason}</p>}
              {recommendationData.aiEstimation.assumptions.length > 0 && (
                <ul>{recommendationData.aiEstimation.assumptions.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
              )}
              {recommendationData.aiEstimation.warnings.length > 0 && (
                <div><b>{t.recommendationWarnings}</b><ul>{recommendationData.aiEstimation.warnings.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>
              )}
              </details>
            </div>
            {recommendationData.recommendations.length === 0 ? (
              <p>{t.recommendationEmpty}</p>
            ) : recommendationData.recommendations.map((option) => (
              <article className="odm-mcard-recommendation-option" key={option.id}>
                <div className="odm-mcard-recommendation-option-head">
                  <strong>{new Date(`${option.date}T12:00:00`).toLocaleDateString()}</strong>
                  <span className={`is-${option.riskLevel.toLowerCase()}`}>{t.risk[option.riskLevel]}</span>
                </div>
                <p>{t.recommendationAvailability(option.availableDeviceCount, option.availableStaffCount)}</p>
                <p>{t.recommendationDeviceCandidates(option.capabilityCompatibleDeviceCount, option.recommendedDeviceCount, option.deviceShortageCount)}</p>
                <p>{t.recommendationStaffShortage(option.staffShortageCount)}</p>
                <p>{t.recommendationRatios}: {Math.round(option.effectiveAvailabilityRatio * 100)}%</p>
                {option.requiredCapabilities.length > 0 && <p>{t.recommendationCovered}: {option.requiredCapabilities.join(', ')}</p>}
                <details className="odm-recommendation-details"><summary>{t.recommendationDevices(option.deviceCandidates.length)}</summary>
                <ul className="odm-mcard-recommendation-pairs">
                  {option.deviceCandidates.map((device) => (
                    <li key={device.id}>
                      <span>{device.name || device.code || device.id}</span>
                      {device.code && <small>{device.code}</small>}
                      {device.capabilityCodes.length > 0 && <small>{device.capabilityCodes.join(', ')}</small>}
                    </li>
                  ))}
                </ul>
                </details>
                {option.warnings.length > 0 && <ul className="odm-mcard-recommendation-warnings">{option.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul>}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Schedule Section */}
      <div className="odm-mcard-section odm-mcard-section--schedule">
        <div className="odm-mcard-sec-head">
          <span>{t.schedule}</span>
          {requiresScheduleBeforeAssignment && isPlanning && onEditMission && (
            <button
              type="button"
              className="odm-btn odm-btn-sm odm-btn-p"
              disabled={busy}
              onClick={() => onEditMission(mission)}
            >
              {t.scheduleUpdateButton}
            </button>
          )}
        </div>
        <div
          className={`odm-mcard-schedule${
            requiresScheduleBeforeAssignment ? ' is-schedule-missing' : ''
          }`}
        >
          <OrderIcon name="calendar" size={14} />
          <span>
            {planningSchedule(mission.scheduledStartAt, mission.scheduledEndAt)}
          </span>
        </div>
      </div>

      {/* Work items Section */}
      <div className="odm-mcard-section odm-mcard-section--work">
        <div className="odm-mcard-sec-head">
          <span>{t.work(assignedChecklists.length)}</span>
        </div>
        <div className="odm-mcard-checklist-list">
          {assignedChecklists.length === 0 ? (
            <p className="odm-mission-meta odm-mcard-note">{t.workEmpty}</p>
          ) : (
            assignedChecklists.map((item) => (
              <div key={item.id} className="odm-mcard-ch-item">
                <span>{item.content}</span>
                {isPlanning && mission.purpose !== 'REWORK' && (
                  <button
                    type="button"
                    className="odm-mcard-ch-remove"
                    title={t.workRemoveTitle}
                    aria-label={t.workRemoveTitle}
                    onClick={() => handleRemoveChecklist(item.id)}
                    disabled={disabled || busy}
                  >
                    <CloseOutlined aria-hidden="true" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Staff Section */}
      <div className="odm-mcard-section odm-mcard-section--staff">
        <div className="odm-mcard-sec-head odm-mcard-staff-head">
          <span>{t.staffHead(assignedStaffCount, maxStaff)}</span>
          <div className="odm-mcard-staff-actions">
            {requiresScheduleBeforeAssignment ? (
              <span className="odm-mcard-sec-badge is-warn">
                {t.scheduleRequiredBadge}
              </span>
            ) : (
              <a
                href={managerHref({
                  screen: 'schedule',
                  assignmentMissionId: mission.id,
                  assignmentCanEdit: canEditResources,
                  assignmentReturnOrderId: order.id,
                })}
                className="odm-mcard-office-link"
                title={
                  !canEditResources
                    ? t.office3dViewLinkTitle
                    : t.office3dLinkTitle
                }
              >
                <ApartmentOutlined aria-hidden="true" />
                <span>
                  {!canEditResources ? t.office3dViewLink : t.office3dLink}
                </span>
                <ArrowRightOutlined aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {requiresScheduleBeforeAssignment && assignedStaff.length === 0 ? (
          <p className="odm-mission-meta odm-mcard-note">
            {t.scheduleRequiredForStaff}
          </p>
        ) : (
          <MissionGridStaffList t={t} staff={assignedStaff} />
        )}
      </div>

      {/* Device Section */}
      <div className="odm-mcard-section odm-mcard-section--devices">
        <div className="odm-mcard-sec-head odm-mcard-staff-head">
          <span>{t.deviceHead(currentDevices.length, maxDevices)}</span>
          <div className="odm-mcard-staff-actions">
            {requiresScheduleBeforeAssignment ? (
              <span className="odm-mcard-sec-badge is-warn">
                {t.scheduleRequiredBadge}
              </span>
            ) : (
              <>
                {canEditResources && canAssignMissionDrone(mission) && (
                  <a
                    href={managerHref({
                      screen: 'drones',
                      assignmentMissionId: mission.id,
                    })}
                    className="odm-mcard-office-link"
                    title={t.droneTeamLinkTitle}
                  >
                    <SendOutlined aria-hidden="true" />
                    <span>{t.droneTeamLink}</span>
                    <ArrowRightOutlined aria-hidden="true" />
                  </a>
                )}
                {canEditResources &&
                  hasFlightWindow &&
                  currentDevices.length < maxDevices && (
                    <button
                      type="button"
                      className="odm-btn odm-btn-sm"
                      onClick={handleOpenAddDevice}
                      disabled={busy}
                    >
                      {t.add}
                    </button>
                  )}
              </>
            )}
          </div>
        </div>

        {requiresScheduleBeforeAssignment && currentDevices.length === 0 ? (
          <p className="odm-mission-meta odm-mcard-note">
            {t.scheduleRequiredForDevices}
          </p>
        ) : (
          <>
            <MissionGridDeviceList
              t={t}
              devices={currentDevices}
              canRemove={canEditResources}
              busy={busy}
              onRemove={handleRemoveDevice}
              enteringDeviceId={revealedDeviceId}
            />

            {canEditResources &&
              hasFlightWindow &&
              currentDevices.length < maxDevices &&
              (showAddDevice || animation.phase !== 'IDLE') && (
                <div
                  ref={animation.targetRef}
                  className={`mg-drone-assignment-target${
                    animation.phase !== 'IDLE' &&
                    animation.phase !== 'SUCCESS' &&
                    animation.phase !== 'ERROR'
                      ? ' is-active'
                      : ''
                  }`}
                >
                  <span className="mg-drone-target-pulse mg-drone-target-pulse--first" />
                  <span className="mg-drone-target-pulse mg-drone-target-pulse--second" />
                  <span className="mg-drone-target-crosshair" aria-hidden="true">
                    <i />
                  </span>
                  <span className="mg-drone-target-copy">
                    <strong>{t.deviceAssignTarget}</strong>
                    <span>{t.deviceAssignTargetHint}</span>
                  </span>
                </div>
              )}

            {canEditResources && showAddDevice && hasFlightWindow && (
              <MissionGridAddDeviceForm
                t={t}
                loading={loadingDevices}
                busy={busy}
                role={selectedDeviceRole}
                onRoleChange={setSelectedDeviceRole}
                drones={assignableDrones}
                activeDeviceId={activeDeviceId}
                onCancel={() => {
                  deviceLoadAttemptRef.current += 1
                  setShowAddDevice(false)
                  setErrorMsg('')
                }}
                onAssign={handleConfirmAddDevice}
                onSourceRef={(deviceId, element) => {
                  if (element) sourceRefs.current.set(deviceId, element)
                  else sourceRefs.current.delete(deviceId)
                }}
              />
            )}

            {!disabled &&
              !isCancelled &&
              hasFlightWindow &&
              (showAddDevice || animation.phase !== 'IDLE') && (
                <p
                  className={`mg-drone-assignment-feedback is-${animation.phase.toLowerCase()}`}
                  role="status"
                  aria-live="polite"
                >
                {animation.phase === 'IDLE'
                  ? t.deviceAssignIdle
                  : animation.phase === 'PREPARING'
                    ? t.deviceAssignPreparing
                    : animation.phase === 'FLYING'
                      ? t.deviceAssignFlying
                      : animation.phase === 'AWAITING_CONFIRMATION'
                        ? t.deviceAssignWaiting
                        : animation.phase === 'LANDING'
                          ? t.deviceAssignLanding
                          : animation.phase === 'SUCCESS'
                            ? t.deviceAssignSuccess
                            : animation.phase === 'ROLLING_BACK'
                              ? t.deviceAssignRollback
                              : errorMsg || t.errAssignDevice}
              </p>
            )}
          </>
        )}
      </div>

      <div className="odm-mcard-navigation">
        <div className="odm-mcard-permit">
          <span>{t.permitLabel}</span>
          <StatusBadge tone={mission.flightPermitStatus === 'APPROVED' ? 'success' : mission.flightPermitStatus === 'REJECTED' ? 'danger' : 'warning'}>
            {mission.flightPermitStatus === 'APPROVED' ? t.permitApproved : mission.flightPermitStatus === 'REJECTED' ? t.permitRejected : t.permitPending}
          </StatusBadge>
        </div>
        <div className="odm-mcard-navigation-actions">
          <a className="odm-btn odm-btn-sm" href={managerHref({ screen: 'missionDetail', missionId: mission.id })}>{t.viewMission}</a>
          {planningHref && <a className="odm-btn odm-btn-sm odm-btn-p" href={planningHref}>{t.openPlanning}</a>}
        </div>
      </div>

      <MissionGridFlyingDrone overlayRef={animation.overlayRef} />

      {/* Footer / Cancel Button for READY Missions */}
      {isReady && !disabled && (
        <div className="odm-mcard-footer">
          <button
            type="button"
            className="odm-btn odm-btn-danger-soft odm-mcard-block-btn"
            onClick={handleCancelMission}
            disabled={busy}
          >
            {t.cancelMission(mission.missionCode ?? '')}
          </button>
        </div>
      )}

      {isCancelled && (
        <div className="odm-mcard-stack">
          <div className="odm-mcard-cancelled-note">
            <strong>{t.cancelledPrefix}</strong>{' '}
            {mission.failureReason ||
              mission.rejectionReason ||
              t.cancelledDefault}
          </div>
        </div>
      )}
    </article>
  )
}

import { savePreflightTelemetry } from '../savePreflightTelemetry'
import type { PreflightSuggestions } from '../preflightTelemetry'
import { maintenanceWorkflowApi } from '../../../../maintenance-workflow/api/maintenanceWorkflowApi'
import { MaintenanceTicketDialog } from '../../Postflight/components/MaintenanceTicketDialog'
import { subscribeMissionWorkspaceEvents } from '../../../../notifications/notificationRealtime'
import { useState, useRef, useEffect } from 'react'
import {
  readStoredPreflightState,
  readStoredPreflightSession,
} from '../preflightStorage'
import type {
  RuntimePreflightStatus,
  PersistedPreflightStatus,
} from '../preflightTypes'
import { usePreflightBackendSync } from '../usePreflightBackendSync'
import { usePreflightActions } from '../usePreflightActions'
import { usePreflightRuntimeEffects } from '../usePreflightRuntimeEffects'
import { usePreflightPersistenceEffects } from '../usePreflightPersistenceEffects'
import { usePreflightGroups } from '../usePreflightGroups'
import { usePreflightProgress } from '../usePreflightProgress'
import { missionApi } from '../../../../mission/api/missionApi'
import { useI18n } from '../../../../../shared/i18n'
import { useConfirm } from '../../../../../shared/components/ui'
import { preflightPageMessages } from '../PreflightPage.messages'
import { PreflightHeader } from './PreflightHeader'
import { PreflightSummary } from './PreflightSummary'
import { PreflightGroupList } from './PreflightGroupList'
import { MANUAL_PREFLIGHT_KEYS, NO_DRONE_SENTINEL, NO_MISSION_SENTINEL } from '../preflightConstants'
import {
  fetchCurrentPersistedPreflight,
  fetchPersistedPreflight,
  runtimeStatusFromPersisted,
  startPersistedPreflight,
  updatePersistedPreflightItem,
} from '../preflightApi'

export function PreflightChecklistPanel({
  missionId,
  missionLabel,
  deviceId,
  deviceAssignmentId,
  deviceAssignedAt,
  deviceLabel,
  missionStatus,
  replacementRequestPending = false,
  onStatusChange,
  readyActionLabel,
  onReady,
  embedded = false,
  manualOnly = false,
}: {
  missionId: string
  missionLabel?: string
  deviceId: string
  deviceAssignmentId?: string | null
  deviceAssignedAt?: string | null
  deviceLabel?: string
  missionStatus?: string | null
  replacementRequestPending?: boolean
  onStatusChange?: (passed: boolean) => void
  readyActionLabel?: string
  onReady?: () => void
  embedded?: boolean
  manualOnly?: boolean
}) {
  const { t, lang } = useI18n(preflightPageMessages)
  const confirm = useConfirm()
  const { RUNTIME_GROUPS, ALL_ITEMS, storageKey } = usePreflightGroups({
    missionId,
    deviceId,
    deviceAssignmentId,
  })
  const [checkId, setCheckId] = useState<string | null>(null)
  const [runtimeStatus, setRuntimeStatus] =
    useState<RuntimePreflightStatus | null>(() =>
      manualOnly ? null : readStoredPreflightState(storageKey),
    )
  const [error, setError] = useState<string | null>(null)
  const [backendPreflightMessage, setBackendPreflightMessage] = useState<
    string | null
  >(null)
  const [backendPreflightRegistering, setBackendPreflightRegistering] =
    useState(false)
  const backendPreflightRegisteredRef = useRef(false)
  const [triggering, setTriggering] = useState(false)
  const [telemetrySuggestions, setTelemetrySuggestions] =
    useState<PreflightSuggestions>({})
  const replacementAssignmentKey = [
    missionId,
    deviceAssignmentId ?? '',
    deviceAssignedAt ?? '',
    deviceId,
  ].join(':')
  const [replacementRequestState, setReplacementRequestState] = useState(
    () => ({
      assignmentKey: replacementAssignmentKey,
      requested: replacementRequestPending,
    }),
  )
  const replacementRequested =
    replacementRequestState.assignmentKey === replacementAssignmentKey
      ? replacementRequestState.requested
      : replacementRequestPending
  const [
    replacementRequestingAssignmentKey,
    setReplacementRequestingAssignmentKey,
  ] = useState<string | null>(null)
  const replacementRequesting =
    replacementRequestingAssignmentKey === replacementAssignmentKey
  const [replacementRequestErrorState, setReplacementRequestErrorState] =
    useState<{
      assignmentKey: string
      message: string
    } | null>(null)
  const replacementRequestError =
    replacementRequestErrorState?.assignmentKey === replacementAssignmentKey
      ? replacementRequestErrorState.message
      : null
  const validatedStoredCheckRef = useRef(false)
  const controllerOfflineMissesRef = useRef(0)
  const [controllerOnline, setControllerOnline] = useState(false)
  const [, setConnectedDeviceId] = useState<string | null>(null)
  const [runtimeSessionId, setRuntimeSessionId] = useState<string | null>(() =>
    manualOnly ? null : readStoredPreflightSession(storageKey),
  )
  const [persistedPreflightId, setPersistedPreflightId] = useState<
    string | null
  >(null)
  const [persistedPreflightStatus, setPersistedPreflightStatus] =
    useState<PersistedPreflightStatus | null>(null)
  useEffect(() => {
    if (persistedPreflightStatus)
      onStatusChange?.(persistedPreflightStatus === 'PASSED')
  }, [persistedPreflightStatus, onStatusChange])
  const [updatingItem, setUpdatingItem] = useState<string | null>(null)
  const syncedPersistedItemsRef = useRef<Record<string, string>>({})
  const syncingPersistedItemsRef = useRef(false)

  useEffect(() => {
    validatedStoredCheckRef.current = false
    controllerOfflineMissesRef.current = 0
    setControllerOnline(false)
    setConnectedDeviceId(null)
    syncedPersistedItemsRef.current = {}
    syncingPersistedItemsRef.current = false
    setPersistedPreflightId(null)
    setPersistedPreflightStatus(null)
    setRuntimeSessionId(
      manualOnly ? null : readStoredPreflightSession(storageKey),
    )
  }, [deviceId, manualOnly, missionId, storageKey])

  useEffect(() => {
    if (
      !manualOnly ||
      missionId === NO_MISSION_SENTINEL ||
      deviceId === NO_DRONE_SENTINEL
    ) {
      return
    }
    let alive = true
    const controller = new AbortController()
    const assignmentTime = Date.parse(deviceAssignedAt ?? '')

    void fetchCurrentPersistedPreflight(missionId, controller.signal, deviceId)
      .then(async (persisted) => {
        if (!alive || !persisted) return
        if (persisted.deviceId && persisted.deviceId !== deviceId) return
        if (
          persisted.deviceAssignmentId &&
          deviceAssignmentId &&
          persisted.deviceAssignmentId !== deviceAssignmentId
        ) {
          return
        }
        const startedAt = Date.parse(persisted.startedAt ?? '')
        if (
          Number.isFinite(assignmentTime) &&
          Number.isFinite(startedAt) &&
          startedAt < assignmentTime
        ) {
          return
        }
        setPersistedPreflightId(persisted.id)
        setPersistedPreflightStatus(persisted.status)
        setRuntimeStatus(runtimeStatusFromPersisted(persisted))
        if (
          persisted.status === 'CHECKING' &&
          persisted.items.some((item) => item.status === 'PENDING')
        ) {
          setTriggering(true)
          try {
            await savePreflightTelemetry(
              missionId,
              deviceId,
              persisted,
              controller.signal,
              (saved) => {
                if (!alive) return
                setRuntimeStatus(runtimeStatusFromPersisted(saved))
                setPersistedPreflightStatus(saved.status)
              },
              (values) => {
                if (alive) setTelemetrySuggestions(values)
              },
            )
          } catch (cause) {
            if (alive && !controller.signal.aborted)
              setError(cause instanceof Error ? cause.message : t.triggerFailed)
          } finally {
            if (alive) setTriggering(false)
          }
        }
      })
      .catch(() => undefined)

    return () => {
      alive = false
      controller.abort()
    }
  }, [deviceAssignedAt, deviceAssignmentId, deviceId, manualOnly, missionId])

  useEffect(() => {
    setReplacementRequestState((current) => {
      if (current.assignmentKey !== replacementAssignmentKey) {
        return {
          assignmentKey: replacementAssignmentKey,
          requested: replacementRequestPending,
        }
      }
      if (replacementRequestPending && !current.requested) {
        return { ...current, requested: true }
      }
      return current
    })
  }, [replacementAssignmentKey, replacementRequestPending])

  useEffect(() => {
    if (!persistedPreflightId) return
    const activePersistedPreflightId = persistedPreflightId
    let alive = true
    const controller = new AbortController()

    async function refreshPersistedCheck() {
      if (updatingItem || syncingPersistedItemsRef.current) return
      const persisted = await fetchPersistedPreflight(
        activePersistedPreflightId,
        controller.signal,
      ).catch(() => null)
      if (!alive || !persisted) return
      const nextRuntimeStatus = runtimeStatusFromPersisted(persisted)
      setPersistedPreflightStatus(persisted.status)
      setRuntimeStatus(nextRuntimeStatus)
    }

    void refreshPersistedCheck()
    const unsubscribe = subscribeMissionWorkspaceEvents((event) => {
      if (!event || event.missionId === missionId) void refreshPersistedCheck()
    })
    return () => {
      alive = false
      controller.abort()
      unsubscribe()
    }
  }, [missionId, persistedPreflightId, updatingItem])

  const {
    itemStates,
    nOk,
    nTotal,
    failedItems,
    runtimeItemsReady,
    progress,
    hasTriggered,
    canContinueToHandover,
    isAlreadyInFlight,
    isFailed,
  } = usePreflightProgress({
    runtimeStatus,
    ALL_ITEMS,
    persistedPreflightStatus,
    checkId,
    triggering,
    missionStatus,
  })

  const { syncRuntimeStatusToBackend } = usePreflightBackendSync({
    backendPreflightRegisteredRef,
    setBackendPreflightMessage,
    missionId,
    deviceId,
    syncingPersistedItemsRef,
    syncedPersistedItemsRef,
    setPersistedPreflightStatus,
  })

  const { handleTriggerCheck } = usePreflightActions({
    deviceId,
    setTriggering,
    setError,
    setCheckId,
    setPersistedPreflightId,
    setPersistedPreflightStatus,
    syncedPersistedItemsRef,
    syncingPersistedItemsRef,
    backendPreflightRegisteredRef,
    missionId,
    storageKey,
    setRuntimeStatus,
    ALL_ITEMS,
    setTelemetrySuggestions,
  })

  const confirmingAll = useRef(false)
  const savingIndividualItem = useRef(false)
  const ticketStorageKey = 'odms:preflight-maintenance:' + replacementAssignmentKey
  const [ticketOpen, setTicketOpen] = useState(false)
  const [ticketSubmitting, setTicketSubmitting] = useState(false)
  const [sentTicketKey, setSentTicketKey] = useState<string | null>(null)
  const [ticketError, setTicketError] = useState<string | null>(null)
  let ticketSent = sentTicketKey === ticketStorageKey
  try {
    ticketSent ||= window.localStorage.getItem(ticketStorageKey) === 'sent'
  } catch {
    // The in-memory marker still covers the current screen.
  }
  const ticketLocked = ticketSent || ticketSubmitting
  const failedDescription = failedItems.map((item) => {
    const state = itemStates[item.key]
    const reason = state?.message || state?.detail
    return reason ? item.label + ': ' + reason : item.label
  }).join('\n')

  async function handleConfirmAll() {
    if (ticketLocked || confirmingAll.current || savingIndividualItem.current || updatingItem || isFailed ||
        missionId === NO_MISSION_SENTINEL || deviceId === NO_DRONE_SENTINEL) return
    confirmingAll.current = true
    try {
      const accepted = await confirm({
        title: t.confirmAllManual,
        description: t.confirmAllManualPrompt,
        confirmLabel: t.confirmAllManual,
      })
      if (!accepted) return
      syncingPersistedItemsRef.current = true
      setTriggering(true)
      setError(null)
      const current = persistedPreflightId
        ? await fetchPersistedPreflight(persistedPreflightId)
        : await startPersistedPreflight(missionId, deviceId)
      if (!current || current.status !== 'CHECKING') throw new Error(t.confirmAllManualFailed)
      const apply = (result: typeof current) => {
        setPersistedPreflightId(result.id)
        setPersistedPreflightStatus(result.status)
        setRuntimeStatus(runtimeStatusFromPersisted(result))
      }
      let latest = current
      apply(latest)
      for (const item of ALL_ITEMS) {
        if (latest.status !== 'CHECKING') break
        if (item.key === 'battery_health' || !MANUAL_PREFLIGHT_KEYS.has(item.key) ||
            !latest.items.some((row) => row.checkType === item.key &&
              row.source === 'MANUAL' && row.status === 'PENDING')) continue
        latest = await updatePersistedPreflightItem(latest.id, item.key, {
          status: 'PASSED',
          message: t.confirmAllManualRecorded,
        })
        apply(latest)
      }
    } catch {
      setError(t.confirmAllManualFailed)
    } finally {
      syncingPersistedItemsRef.current = false
      confirmingAll.current = false
      setTriggering(false)
    }
  }

  async function handleRequestDroneReplacement() {
    if (
      !isFailed ||
      failedItems.length === 0 ||
      replacementRequesting ||
      replacementRequested
    )
      return
    const assignmentKey = replacementAssignmentKey
    setReplacementRequestingAssignmentKey(assignmentKey)
    setReplacementRequestErrorState(null)
    try {
      const reason = failedItems
        .map((item) => item.label)
        .join(', ')
        .slice(0, 500)
      await missionApi.requestDeviceReplacement(
        missionId,
        reason,
        deviceAssignmentId,
      )
      setReplacementRequestState({ assignmentKey, requested: true })
    } catch (cause) {
      setReplacementRequestErrorState({
        assignmentKey,
        message:
          cause instanceof Error
            ? cause.message
            : t.droneReplacementRequestFailed,
      })
    } finally {
      setReplacementRequestingAssignmentKey((current) =>
        current === assignmentKey ? null : current,
      )
    }
  }

  useEffect(() => {
    if (canContinueToHandover) {
      setReplacementRequestState((current) =>
        current.assignmentKey === replacementAssignmentKey && current.requested
          ? { ...current, requested: false }
          : current,
      )
      setReplacementRequestErrorState((current) =>
        current?.assignmentKey === replacementAssignmentKey ? null : current,
      )
    }
  }, [canContinueToHandover, replacementAssignmentKey])

  async function handleUpdateItem(
    checkType: string,
    status: 'PASSED' | 'FAILED',
    message: string,
    measuredValue?: string,
  ) {
    if (ticketLocked || confirmingAll.current || savingIndividualItem.current || isAlreadyInFlight) return
    if (!persistedPreflightId && (
      !manualOnly || missionId === NO_MISSION_SENTINEL || deviceId === NO_DRONE_SENTINEL
    )) {
      setError(t.precheckNotStarted)
      return
    }
    savingIndividualItem.current = true
    setUpdatingItem(checkType)
    setError(null)
    try {
      let checkId = persistedPreflightId
      if (!checkId) {
        const started = await startPersistedPreflight(missionId, deviceId)
        checkId = started.id
        setPersistedPreflightId(started.id)
        setPersistedPreflightStatus(started.status)
        setRuntimeStatus(runtimeStatusFromPersisted(started))
      }
      const persisted = await updatePersistedPreflightItem(
        checkId,
        checkType,
        { status, message, measuredValue },
      )
      setPersistedPreflightStatus(persisted.status)
      setRuntimeStatus(runtimeStatusFromPersisted(persisted))
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Không thể lưu kết quả kiểm tra.',
      )
      throw cause
    } finally {
      savingIndividualItem.current = false
      setUpdatingItem(null)
    }
  }

  usePreflightRuntimeEffects({
    enabled: !manualOnly,
    missionId,
    missionLabel,
    deviceId,
    deviceAssignedAt,
    controllerOfflineMissesRef,
    setRuntimeSessionId,
    setCheckId,
    setRuntimeStatus,
    setPersistedPreflightId,
    setPersistedPreflightStatus,
    syncedPersistedItemsRef,
    syncingPersistedItemsRef,
    setBackendPreflightMessage,
    backendPreflightRegisteredRef,
    validatedStoredCheckRef,
    storageKey,
    setControllerOnline,
    setConnectedDeviceId,
    controllerOnline,
    runtimeSessionId,
    checkId,
    syncRuntimeStatusToBackend,
    persistedPreflightId,
    setError,
  })

  usePreflightPersistenceEffects({
    manualOnly,
    runtimeItemsReady,
    persistedPreflightId,
    persistedPreflightStatus,
    setPersistedPreflightStatus,
    runtimeStatus,
    syncedPersistedItemsRef,
    syncRuntimeStatusToBackend,
    validatedStoredCheckRef,
    checkId,
    triggering,
    setRuntimeStatus,
    storageKey,
    runtimeSessionId,
    setCheckId,
    missionId,
    canContinueToHandover,
    isAlreadyInFlight,
    backendPreflightRegisteredRef,
    deviceId,
    setBackendPreflightRegistering,
    setBackendPreflightMessage,
  })

  return (
    <div
      className="odm-card"
      style={{
        marginBottom: 0,
        height: embedded ? '100%' : undefined,
        display: embedded ? 'flex' : undefined,
        flexDirection: embedded ? 'column' : undefined,
        overflow: embedded ? 'hidden' : undefined,
      }}
    >
      <PreflightHeader
        missionLabel={missionLabel}
        missionId={missionId}
        isAlreadyInFlight={isAlreadyInFlight}
        deviceId={deviceId}
        deviceLabel={deviceLabel}
      />
      <div
        style={{
          padding: '18px 22px',
          overflow: embedded ? 'auto' : undefined,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <PreflightSummary
            nOk={nOk}
            nTotal={nTotal}
            progress={progress}
            canContinueToHandover={canContinueToHandover}
            isFailed={isFailed}
            failedItems={failedItems}
            error={error}
            hasTriggered={hasTriggered}
            triggering={triggering}
            handleTriggerCheck={async () => { if (!ticketLocked) await handleTriggerCheck() }}
            onConfirmAll={manualOnly && !ticketLocked ? handleConfirmAll : undefined}
            hasManualItemsToConfirm={ALL_ITEMS.some((item) =>
              item.key !== 'battery_health' &&
              MANUAL_PREFLIGHT_KEYS.has(item.key) &&
              !itemStates[item.key]?.result,
            )}
            readyActionLabel={readyActionLabel}
            onReady={onReady}
            missionId={missionId}
            backendPreflightMessage={backendPreflightMessage}
            backendPreflightRegistering={backendPreflightRegistering}
            replacementRequesting={replacementRequesting}
            replacementRequested={replacementRequested}
            replacementRequestError={replacementRequestError}
            onRequestDroneReplacement={handleRequestDroneReplacement}
            ticketSent={ticketSent}
            maintenanceAction={!ticketSent && failedItems.length > 0 ? (
              <button
                type="button"
                className="odm-btn"
                disabled={Boolean(updatingItem) || triggering || ticketSubmitting}
                onClick={() => setTicketOpen(true)}
              >
                {lang === 'vi' ? 'Lập phiếu bảo trì' : 'Create maintenance ticket'} ({failedItems.length})
              </button>
            ) : undefined}
          />
          {persistedPreflightId && !ticketSent && (
            <p className="preflight-telemetry-notice" role="status">
              {triggering
                ? lang === 'vi'
                  ? 'Đang kết nối và đọc telemetry…'
                  : 'Connecting and reading telemetry…'
                : Object.keys(telemetrySuggestions).length > 0 ||
                    runtimeStatus?.checks.some((item) =>
                      item.message.startsWith('Đã ghi nhận từ telemetry:'),
                    )
                  ? lang === 'vi'
                    ? 'Đã ghi nhận các mục có dữ liệu telemetry vào tiến độ kiểm tra. Bạn có thể chọn lại nếu cần.'
                    : 'Available telemetry results are recorded in the inspection progress. You can change them if needed.'
                  : lang === 'vi'
                    ? 'Chưa có telemetry hợp lệ. Hãy kiểm tra và nhập kết quả bằng tay.'
                    : 'No valid telemetry is available. Inspect and enter the results manually.'}
            </p>
          )}
          {ticketOpen && isFailed && !ticketSent && (
            <MaintenanceTicketDialog
              droneCode={deviceLabel ?? deviceId}
              missionId={missionLabel ?? missionId}
              defaultIssueType="PHYSICAL_DAMAGE"
              defaultDescription={failedDescription}
              submitting={ticketSubmitting}
              error={ticketError}
              onCancel={() => setTicketOpen(false)}
              onConfirm={async (issueType, severity, description) => {
                if (ticketLocked || savingIndividualItem.current || confirmingAll.current) return
                setTicketSubmitting(true)
                setTicketError(null)
                try {
                  const ticketDescription = description.includes(failedDescription)
                    ? description
                    : [failedDescription, description].filter(Boolean).join('\n\n')
                  await maintenanceWorkflowApi.createAndSubmitHandover({
                    deviceId, issueType, severity, description: ticketDescription,
                  })
                  setSentTicketKey(ticketStorageKey)
                  try {
                    window.localStorage.setItem(ticketStorageKey, 'sent')
                  } catch {
                    // The in-memory marker still covers the current screen.
                  }
                  setTicketOpen(false)
                } catch (cause) {
                  setTicketError(cause instanceof Error ? cause.message : 'Không gửi được phiếu bảo trì.')
                } finally {
                  setTicketSubmitting(false)
                }
              }}
            />
          )}
          <PreflightGroupList
            RUNTIME_GROUPS={RUNTIME_GROUPS}
            itemStates={itemStates}
            telemetrySuggestions={telemetrySuggestions}
            disabled={triggering}
            onUpdateItem={handleUpdateItem}
            updatingItem={updatingItem}
            allowEditing={!ticketLocked && !isAlreadyInFlight && persistedPreflightStatus !== 'CANCELLED'}
          />
        </div>
      </div>
    </div>
  )
}

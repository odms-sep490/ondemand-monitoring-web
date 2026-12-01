import { useEffect } from 'react'
import { subscribeControllerEvents } from '../../api/controllerEvents'
import { NO_MISSION_SENTINEL } from './preflightConstants'
import {
  clearStoredPreflightState,
  writeStoredPreflightState,
} from './preflightStorage'
import {
  fetchCurrentPersistedPreflight,
  runtimeStatusFromPersisted,
} from './preflightApi'
import { preflightPageMessages } from './PreflightPage.messages'
import { useI18n } from '../../../../shared/i18n'
import type { RefObject, Dispatch, SetStateAction } from 'react'
import type {
  RuntimePreflightStatus,
  PersistedPreflightStatus,
} from './preflightTypes'

export function usePreflightRuntimeEffects({
  enabled = true,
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
}: {
  enabled?: boolean
  missionId: string
  missionLabel: string | undefined
  deviceId: string
  deviceAssignedAt?: string | null
  controllerOfflineMissesRef: RefObject<number>
  setRuntimeSessionId: Dispatch<SetStateAction<string | null>>
  setCheckId: Dispatch<SetStateAction<string | null>>
  setRuntimeStatus: Dispatch<SetStateAction<RuntimePreflightStatus | null>>
  setPersistedPreflightId: Dispatch<SetStateAction<string | null>>
  setPersistedPreflightStatus: Dispatch<
    SetStateAction<PersistedPreflightStatus | null>
  >
  syncedPersistedItemsRef: RefObject<Record<string, string>>
  syncingPersistedItemsRef: RefObject<boolean>
  setBackendPreflightMessage: Dispatch<SetStateAction<string | null>>
  backendPreflightRegisteredRef: RefObject<boolean>
  validatedStoredCheckRef: RefObject<boolean>
  storageKey: string
  setControllerOnline: Dispatch<SetStateAction<boolean>>
  setConnectedDeviceId: Dispatch<SetStateAction<string | null>>
  controllerOnline: boolean
  runtimeSessionId: string | null
  checkId: string | null
  syncRuntimeStatusToBackend: (
    status: RuntimePreflightStatus,
    persistedId: string | null,
  ) => Promise<void>
  persistedPreflightId: string | null
  setError: Dispatch<SetStateAction<string | null>>
}) {
  const { t } = useI18n(preflightPageMessages)
  useEffect(() => {
    if (!enabled) return
    let alive = true

    function checkControllerOnline(payload: Parameters<Parameters<typeof subscribeControllerEvents>[0]>[0]['status']) {
      try {
        if (!payload.online) throw new Error('Controller offline')
        const boundToCurrentMission =
          !payload?.missionId ||
          payload.missionId === missionId ||
          payload.missionCode === missionLabel
        const boundToCurrentDevice =
          !payload?.deviceId || payload.deviceId === deviceId
        if (!alive) return
        if (!boundToCurrentMission || !boundToCurrentDevice) {
          throw new Error('Controller bound to another mission')
        }
        const nextRuntimeSessionId =
          typeof payload?.runtimeSessionId === 'string'
            ? payload.runtimeSessionId
            : null
        controllerOfflineMissesRef.current = 0
        setRuntimeSessionId((currentSessionId) => {
          if (
            currentSessionId &&
            nextRuntimeSessionId &&
            currentSessionId !== nextRuntimeSessionId
          ) {
            setCheckId(null)
            setRuntimeStatus(null)
            setPersistedPreflightId(null)
            setPersistedPreflightStatus(null)
            syncedPersistedItemsRef.current = {}
            syncingPersistedItemsRef.current = false
            setBackendPreflightMessage(null)
            backendPreflightRegisteredRef.current = false
            validatedStoredCheckRef.current = false
            clearStoredPreflightState(storageKey)
          }
          return nextRuntimeSessionId ?? currentSessionId
        })
        setControllerOnline(true)
        setConnectedDeviceId(deviceId)
      } catch {
        if (!alive) return
        setControllerOnline(false)
        setConnectedDeviceId(null)
        controllerOfflineMissesRef.current += 1
        if (controllerOfflineMissesRef.current >= 3) {
          setRuntimeSessionId(null)
          setCheckId(null)
          setRuntimeStatus(null)
          setPersistedPreflightId(null)
          setPersistedPreflightStatus(null)
          syncedPersistedItemsRef.current = {}
          syncingPersistedItemsRef.current = false
          setBackendPreflightMessage(null)
          backendPreflightRegisteredRef.current = false
          validatedStoredCheckRef.current = false
          clearStoredPreflightState(storageKey)
        }
      }
    }

    const unsubscribe = subscribeControllerEvents(({ status }) => checkControllerOnline(status), () => {
      if (alive) { setControllerOnline(false); setConnectedDeviceId(null) }
    })
    return () => { alive = false; unsubscribe() }
  }, [deviceId, enabled, missionId, missionLabel, storageKey])

  useEffect(() => {
    if (!enabled) return
    if (!controllerOnline) return
    if (!missionId || missionId === NO_MISSION_SENTINEL) return
    let alive = true
    const controller = new AbortController()

    async function loadMissionPreflightState() {
      const persisted = await fetchCurrentPersistedPreflight(
        missionId,
        controller.signal,
      ).catch(() => null)
      if (!alive || !persisted) return
      if (persisted.deviceId && persisted.deviceId !== deviceId) return
      const assignmentTime = Date.parse(deviceAssignedAt ?? '')
      const checkTime = Date.parse(persisted.startedAt ?? '')
      if (
        Number.isFinite(assignmentTime) &&
        Number.isFinite(checkTime) &&
        checkTime < assignmentTime
      ) {
        return
      }
      const persistedRuntime = runtimeStatusFromPersisted(persisted)
      setPersistedPreflightId(persisted.id)
      setPersistedPreflightStatus(persisted.status)
      setRuntimeStatus((current) => {
        if (current?.checkId === persisted.id) return current
        writeStoredPreflightState(
          storageKey,
          persistedRuntime,
          runtimeSessionId,
        )
        return persistedRuntime
      })
    }

    void loadMissionPreflightState()
    return () => {
      alive = false
      controller.abort()
    }
  }, [controllerOnline, deviceAssignedAt, deviceId, enabled, missionId, runtimeSessionId, storageKey])

  useEffect(() => {
    if (!enabled) return
    if (!checkId) return
    let alive = true

    const unsubscribe = subscribeControllerEvents(({ preflight: payload }) => {
      if (!alive || !payload || payload.checkId !== checkId) return
      setRuntimeStatus(payload)
      writeStoredPreflightState(storageKey, payload, runtimeSessionId)
      void syncRuntimeStatusToBackend(payload, persistedPreflightId)
      if (payload.status === 'READY' || payload.status === 'FAILED') setCheckId(null)
    }, () => { if (alive) setError(t.precheckConnectionLost) })
    return () => { alive = false; unsubscribe() }
  }, [checkId, enabled, persistedPreflightId, runtimeSessionId, storageKey])
}

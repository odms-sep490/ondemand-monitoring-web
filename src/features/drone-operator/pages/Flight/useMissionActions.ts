import { useCallback } from 'react'
import { markActiveMissionFlowStep } from '../../api/liveMission'
import { navigateOperator } from './navigateOperator'
import { operatorHref } from '../../routes'
import { getLanguage, useI18n } from '../../../../shared/i18n'
import { missionApi } from '../../../mission/api/missionApi'
import { checklistExecutionApi } from '../../../mission/api/checklistExecutionApi'
import { flightControlApi } from '../../api/flightControlApi'
import type { FlightCommand } from './inFlightTypes'
import { inFlightControlMessages } from './components/InFlightControl.messages'
import type { Mission, Drone } from '../../types/omss'
import type { Dispatch, SetStateAction, RefObject } from 'react'
import type { ControlStatus } from './inFlightTypes'

export function useMissionActions({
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
  sendCommand,
  onPreflightReady,
  preflightStorageKey,
  setPreflightReady,
}: {
  mission: Mission
  onReviewMedia: (() => void) | undefined
  onStartFlight: (() => Promise<void>) | undefined
  startFlightBusy: boolean
  setStartFlightBusy: Dispatch<SetStateAction<boolean>>
  setLastCommand: Dispatch<SetStateAction<string>>
  finishFlightBusy: boolean
  setFinishFlightBusy: Dispatch<SetStateAction<boolean>>
  drone: Drone
  normalFlightAllowed: boolean
  referenceBusyRef: RefObject<boolean>
  setReferenceBusy: Dispatch<SetStateAction<boolean>>
  controlStatus: ControlStatus | null
  sendCommand: (command: FlightCommand) => Promise<void>
  onPreflightReady: (() => Promise<void>) | undefined
  preflightStorageKey: string
  setPreflightReady: Dispatch<SetStateAction<boolean>>
}) {
  const { t } = useI18n(inFlightControlMessages)
  const handleReviewMedia = useCallback(() => {
    const missionId = mission.backendId ?? mission.id
    markActiveMissionFlowStep(missionId, 5)
    if (onReviewMedia) {
      onReviewMedia()
      return
    }
    navigateOperator(operatorHref({ screen: 'checklist', missionId }))
  }, [mission.backendId, mission.id, onReviewMedia])
  const handleStartFlight = useCallback(async () => {
    if (!onStartFlight || startFlightBusy) return
    setStartFlightBusy(true)
    setLastCommand(
      getLanguage() === 'en'
        ? 'Starting flight...'
        : 'Đang bắt đầu chuyến bay...',
    )
    try {
      await onStartFlight()
      setLastCommand(
        getLanguage() === 'en'
          ? 'Mission is in flight'
          : 'Mission đã chuyển sang Đang bay',
      )
    } catch (error) {
      setLastCommand(
        error instanceof Error ? error.message : t.status.controllerOffline,
      )
    } finally {
      setStartFlightBusy(false)
    }
  }, [onStartFlight, startFlightBusy, t.status.controllerOffline])
  const handleFinishFlight = useCallback(async () => {
    if (finishFlightBusy) return
    const missionId = mission.backendId ?? mission.id
    setFinishFlightBusy(true)
    setLastCommand(t.status.finishingFlight)
    try {
      const checklist =
        await checklistExecutionApi.getMissionChecklistExecutions(missionId)
      if (checklist.executions.length === 0) {
        throw new Error(
          getLanguage() === 'en'
            ? 'A checklist must be assigned before the flight can be completed.'
            : 'Phải gắn checklist trước khi có thể hoàn thành chuyến bay.',
        )
      }
      if (checklist.evidenceQuantity?.ready === false || !checklist.readyForSubmission) {
        throw new Error(
          getLanguage() === 'en'
            ? 'Complete every checklist item and attach enough distinct validated images/videos before finishing the flight.'
            : 'Hãy hoàn thành checklist, tải lên và gắn đủ ảnh/video riêng biệt trước khi hoàn thành chuyến bay.',
        )
      }
      await missionApi.markReturning(missionId)
      await missionApi.startPostflight(missionId)
      markActiveMissionFlowStep(missionId, 5)
      setLastCommand(t.status.flightFinished)
      navigateOperator(operatorHref({ screen: 'postflight', missionId }))
    } catch (error) {
      setLastCommand(
        error instanceof Error ? error.message : t.status.controllerOffline,
      )
    } finally {
      setFinishFlightBusy(false)
    }
  }, [
    finishFlightBusy,
    mission.backendId,
    mission.id,
    t,
  ])
  const handleReferenceCapture = useCallback(async () => {
    if (!normalFlightAllowed) return
    if (referenceBusyRef.current) return
    referenceBusyRef.current = true
    setReferenceBusy(true)
    const en = getLanguage() === 'en'
    setLastCommand(en ? 'Getting drone position…' : 'Đang lấy vị trí drone...')
    try {
      const missionKey = mission.backendId ?? mission.id
      // The telemetry sender only publishes GPS once the flight controller is bound to this mission.
      let justBound = false
      if (
        controlStatus?.missionId !== missionKey ||
        controlStatus?.deviceId !== drone.id
      ) {
        await flightControlApi.bindSession(missionKey, drone.id)
        justBound = true
      }
      const waitMs = (ms: number) =>
        new Promise((resolve) => window.setTimeout(resolve, ms))
      if (justBound) await waitMs(3000)
      let result: Awaited<
        ReturnType<typeof missionApi.captureReferenceImage>
      > | null = null
      for (let attempt = 0; attempt < 4 && !result; attempt += 1) {
        try {
          result = await missionApi.captureReferenceImage(missionKey)
        } catch (error) {
          const waitingForTelemetry =
            error instanceof Error && /vị trí GPS|quá cũ/i.test(error.message)
          if (!waitingForTelemetry || attempt === 3) throw error
          await waitMs(2500)
        }
      }
      if (!result)
        throw new Error(
          en
            ? 'Cannot capture reference image.'
            : 'Không thể chụp ảnh tham chiếu.',
        )
      const distance =
        result.distanceMeters == null ? null : Math.round(result.distanceMeters)
      setLastCommand(
        en
          ? `Reference image saved${distance == null ? '' : ` (${distance} m from drone)`}.`
          : `Đã lưu ảnh tham chiếu${distance == null ? '' : ` · cách drone ${distance} m`}.`,
      )
    } catch (error) {
      setLastCommand(
        error instanceof Error && error.message
          ? error.message
          : en
            ? 'Cannot capture reference image.'
            : 'Không thể chụp ảnh tham chiếu.',
      )
    } finally {
      referenceBusyRef.current = false
      setReferenceBusy(false)
    }
  }, [
    normalFlightAllowed,
    controlStatus?.missionId,
    controlStatus?.deviceId,
    drone.id,
    mission.backendId,
    mission.id,
  ])
  const handleCommand = useCallback(
    (command: FlightCommand) => {
      void sendCommand(command)
    },
    [sendCommand],
  )
  const handlePreflightReady = useCallback(async () => {
    if (!normalFlightAllowed)
      throw new Error('Mission đang dừng hoặc chưa có quyền bay.')
    await onPreflightReady?.()
    try {
      window.localStorage.setItem(preflightStorageKey, 'true')
    } catch {
      // Ignore storage failures; the current screen can still continue.
    }
    setPreflightReady(true)
    setLastCommand(t.status.preflightCompleted)
  }, [normalFlightAllowed, onPreflightReady, preflightStorageKey, t])
  return {
    handleReviewMedia,
    handleStartFlight,
    handleFinishFlight,
    handleReferenceCapture,
    handleCommand,
    handlePreflightReady,
  }
}

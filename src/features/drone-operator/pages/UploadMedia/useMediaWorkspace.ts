import { uploadStaffMediaBatch } from '../../../media/upload/uploadStaffMediaBatch'
import type { StaffFileSelection } from '../../../media/capture/captureTime'
import {
  type LocalMedia,
  operatorMediaApi,
} from '../../../media/api/operatorMediaApi'
import { resolveUploadState } from '../../../media/upload/resolveUploadState'
import { checklistExecutionApi } from '../../../mission/api/checklistExecutionApi'
import { checklistEvidenceApi } from '../../../mission/api/checklistEvidenceApi'
import type {
  EvidenceCandidate,
  MissionChecklistResponse,
} from '../../../mission/types/checklistExecution'
import {
  evidenceEligibleUploadStatuses,
  successfullyUploadedStatuses,
} from './uploadMediaHelpers'
import type { MediaFile } from '../../types/mission'
import { formatDeviceLabel } from '../../lib/deviceLabel'
import { missionResultActions } from '../../components/common/MissionResultActions'
import { missionApi } from '../../../mission/api/missionApi'
import { uploadMediaPageMessages } from './UploadMediaPage.messages'
import { defineMessages, getLanguage, useI18n } from '../../../../shared/i18n'
import type { Dispatch, SetStateAction, RefObject } from 'react'
import type { UseApiQueryState } from '../../../../shared/hooks/useApiQuery'
import type { MissionResult } from '../../../mission/types/mission'
import type { MissionPermissions } from '../../../mission/types/permissions'
import type { BackendMission } from '../../api/liveMission'

const mediaWorkspaceMessages = defineMessages({
  vi: {
    checklistItemNotInMission: 'Mục checklist không còn thuộc Mission này.',
    chooseOne: 'Chọn một mục để gắn bằng chứng.',
    owned: 'Tệp đã gắn vào mục khác. Mở mục đó để chuyển bằng chứng.',
    attachFailed: 'Không gắn được bằng chứng.',
    pcBackupUploadFailed: 'Không upload được bản sao PC',
    filesQueuedForValidation: (count: number) =>
      `${count} tệp đã được gửi vào luồng xác thực.`,
    unknownDevice: 'chưa rõ',
    resultSummary: (code: string, device: string) =>
      `Mission ${code} đã hoàn thành. Thiết bị: ${device}.`,
    resultNotes: 'Nghiệm thu viên xác nhận kết quả giám sát.',
  },
  en: {
    checklistItemNotInMission:
      'The checklist item no longer belongs to this Mission.',
    chooseOne: 'Choose one checklist item for this file.',
    owned: 'This file is attached to another item. Open that item to move the evidence.',
    attachFailed: 'Unable to attach evidence.',
    pcBackupUploadFailed: 'Unable to upload PC backup copy',
    filesQueuedForValidation: (count: number) =>
      `${count} file(s) were sent for validation.`,
    unknownDevice: 'unknown',
    resultSummary: (code: string, device: string) =>
      `Mission ${code} completed. Device: ${device}.`,
    resultNotes: 'The inspector confirmed the monitoring results.',
  },
})

export function useMediaWorkspace({
  serverOnly = false,
  missionId,
  inspectionCorrectionId,
  setBusyId,
  setError,
  uploadedMediaIds,
  setStatuses,
  setItems,
  itemsRef,
  selectedTargets,
  setAttachFailures,
  setChecklistRevision,
  monitoring,
  refresh,
  batchUploading,
  setBatchUploading,
  statuses,
  items,
  attemptNumbers,
  activeMission,
  permissions,
  busyId,
  completionSubmitting,
  filter,
  sort,
  setResultError,
  setCompletionSubmitting,
  setUploadInfo,
}: {
  missionId: string | null
  serverOnly?: boolean
  inspectionCorrectionId?: string
  setBusyId: Dispatch<SetStateAction<string | null>>
  setError: Dispatch<SetStateAction<string | null>>
  uploadedMediaIds: RefObject<Record<string, string>>
  setStatuses: Dispatch<SetStateAction<Record<string, string>>>
  setItems: Dispatch<SetStateAction<LocalMedia[]>>
  itemsRef: RefObject<LocalMedia[]>
  selectedTargets: Record<string, string[]>
  setAttachFailures: Dispatch<SetStateAction<Record<string, string>>>
  setChecklistRevision: Dispatch<SetStateAction<number>>
  monitoring: UseApiQueryState<{
    checklist: MissionChecklistResponse
    result: MissionResult | null
    permissions: MissionPermissions
  }>
  refresh: (
    options?: { background?: boolean | undefined } | undefined,
  ) => Promise<void>
  batchUploading: boolean
  setBatchUploading: Dispatch<SetStateAction<boolean>>
  statuses: Record<string, string>
  items: LocalMedia[]
  attemptNumbers: Record<string, number>
  activeMission: {
    data: BackendMission | undefined
    missionId: string
    loading: boolean
    error: unknown
    allMissions: BackendMission[]
    postflightMissions: BackendMission[]
    selectMission: (id: string) => void
    reload: () => void
  }
  permissions: UseApiQueryState<MissionPermissions>
  busyId: string | null
  completionSubmitting: boolean
  filter: 'all' | 'pending' | 'uploaded'
  sort: 'newest' | 'oldest'
  setResultError: Dispatch<unknown>
  setCompletionSubmitting: Dispatch<SetStateAction<boolean>>
  setUploadInfo: Dispatch<SetStateAction<string | null>>
}) {
  const { t } = useI18n(uploadMediaPageMessages)
  async function approve(item: LocalMedia, manual = false) {
    if (!canManageMedia || !missionId) return false
    setBusyId(item.localMediaId)
    setError(null)
    try {
      const mediaId = await operatorMediaApi.upload(
        { ...item, missionId },
        manual,
      )
      uploadedMediaIds.current[item.localMediaId] = mediaId
      setStatuses((previous) => ({
        ...previous,
        [mediaId]: previous[mediaId] ?? 'VALIDATING',
      }))
      setItems((previous) => {
        const next = previous.map((entry) =>
          entry.localMediaId === item.localMediaId
            ? {
                ...entry,
                backendMediaId: mediaId,
                status: 'VALIDATING' as const,
              }
            : entry,
        )
        itemsRef.current = next
        return next
      })
      await attachSelected(item, mediaId)
      refreshWorkspace()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.uploadFailed)
      return false
    } finally {
      setBusyId(null)
    }
  }

  async function attachSelected(
    item: LocalMedia,
    mediaId: string,
    explicitTargets?: string[],
  ) {
    const ids = explicitTargets ?? selectedTargets[item.localMediaId] ?? []
    if (!missionId || ids.length === 0) return true
    try {
      // Fetch fresh package/versions for an explicit attach retry, never re-transfer the file.
      const latest =
        await checklistExecutionApi.getMissionChecklistExecutions(missionId)
      if (ids.length !== 1) throw new Error(mediaWorkspaceMessages[getLanguage()].chooseOne)
      const owners = latest.executions.filter(row => row.evidence?.some(link => link.mediaId === mediaId))
      if (owners.some(row => row.id !== ids[0])) throw new Error(mediaWorkspaceMessages[getLanguage()].owned)
      const row = latest.executions.find(execution => execution.id === ids[0])
      if (!row || row.fulfilledByMissionId)
        throw new Error(mediaWorkspaceMessages[getLanguage()].checklistItemNotInMission)
      if (!owners.length)
        await checklistEvidenceApi.batch(missionId, mediaId, [
          { executionId: row.id, expectedVersion: row.version },
        ])
      setAttachFailures((previous) => {
        const next = { ...previous }
        delete next[item.localMediaId]
        return next
      })
      return true
    } catch (cause) {
      setAttachFailures((previous) => ({
        ...previous,
        [item.localMediaId]:
          cause instanceof Error
            ? cause.message
            : mediaWorkspaceMessages[getLanguage()].attachFailed,
      }))
      return false
    } finally {
      refreshWorkspace()
    }
  }

  async function loadEvidenceCandidates(page: number) {
    if (!missionId) return []
    const uploadedCandidates = (
      await checklistEvidenceApi.candidates(missionId, page)
    ).map((candidate) =>
      candidate.status === 'REJECTED'
        ? {
            ...candidate,
            attachable: false,
            eligibleForOperationalReadiness: false,
            eligibleForFinalApproval: false,
            ineligibilityReason: 'MEDIA_REJECTED' as const,
          }
        : candidate,
    )
    if (serverOnly) return uploadedCandidates.map(candidate => ({
      ...candidate,
      attachable: candidate.attachable && candidate.eligibleForOperationalReadiness,
    }))
    if (page > 0) return uploadedCandidates

    const backendIds = new Set(
      uploadedCandidates.map((candidate) => candidate.mediaId),
    )
    const localCandidates: EvidenceCandidate[] = itemsRef.current
      .filter(
        (item) =>
          (canManageMedia && item.localAvailable !== false) ||
          !item.backendMediaId ||
          !backendIds.has(item.backendMediaId),
      )
      .map((item) => {
        const backendCandidate = uploadedCandidates.find((candidate) => candidate.mediaId === item.backendMediaId)
        const status = effectiveStatus(item)
        const sourceEligible =
          item.sourceType === 'DRONE_CAMERA' ||
          item.sourceType === 'SATELLITE_SNAPSHOT' ||
          item.sourceType === 'MANUAL_UPLOAD'
        const attachable =
          canManageMedia &&
          status !== 'REJECTED' &&
          item.localAvailable !== false &&
          sourceEligible &&
          (item.mediaType === 'IMAGE' || item.mediaType === 'VIDEO')
        return {
          mediaId: `local:${item.localMediaId}`,
          fileName: item.fileName,
          mediaType: item.mediaType,
          contentType: item.contentType,
          status:
            status === 'REJECTED'
              ? 'REJECTED'
              : evidenceEligibleUploadStatuses.has(status)
                ? status === 'AVAILABLE'
                  ? 'AVAILABLE'
                  : 'PENDING_MANAGER_APPROVAL'
                : status === 'VALIDATING' || status === 'UPLOADING'
                  ? 'VALIDATING'
                  : 'UPLOAD_PENDING',
          sourceType: item.sourceType ?? null,
          capturedAt: item.capturedAt,
          validatedAt: null,
          attachable,
          eligibleForOperationalReadiness: false,
          eligibleForFinalApproval: false,
          ineligibilityReason:
            status === 'REJECTED'
              ? 'MEDIA_REJECTED'
              : attachable
                ? null
                : 'EVIDENCE_SOURCE_NOT_ELIGIBLE',
          previewUrl: backendCandidate?.previewUrl ?? (item.localAvailable === false
              ? null
              : operatorMediaApi.previewUrl(item.localMediaId)),
          thumbnailUrl: backendCandidate?.thumbnailUrl ?? (item.localAvailable === false || item.mediaType !== 'IMAGE'
              ? null
              : operatorMediaApi.previewUrl(item.localMediaId)),
          urlExpiresAt: null,
          alreadyAttachedExecutionIds:
            uploadedCandidates.find(
              (candidate) => candidate.mediaId === item.backendMediaId,
            )?.alreadyAttachedExecutionIds ?? [],
        }
      })
    const localBackendIds = new Set(
      itemsRef.current
        .filter((item) => canManageMedia && item.localAvailable !== false)
        .map((item) => item.backendMediaId),
    )
    return [
      ...localCandidates,
      ...uploadedCandidates.filter(
        (item) => !localBackendIds.has(item.mediaId),
      ),
    ]
  }

  async function discard(item: LocalMedia) {
    if (!canManageMedia || batchUploading || item.uploadChannel === 'STAFF_FILE') return
    if (!window.confirm(t.confirmDiscard(item.fileName))) return
    setBusyId(item.localMediaId)
    try {
      await operatorMediaApi.discard(item.localMediaId)
      refreshWorkspace()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.deleteFailed)
    } finally {
      setBusyId(null)
    }
  }

  async function transferEvidenceCandidate(
    candidate: EvidenceCandidate,
    onPrepared: (mediaId: string) => Promise<void>,
  ) {
    if (!missionId || !permissions.data?.canUploadMedia)
      throw new Error('MEDIA_UPLOAD_NOT_ALLOWED')
    const item = itemsRef.current.find(
      (entry) =>
        `local:${entry.localMediaId}` === candidate.mediaId ||
        entry.backendMediaId === candidate.mediaId,
    )
    if (!item || item.localAvailable === false)
      throw new Error('LOCAL_MEDIA_UNAVAILABLE')
    try {
      await operatorMediaApi.upload(
        { ...item, missionId },
        false,
        async (id) => {
          uploadedMediaIds.current[item.localMediaId] = id
          setItems((previous) => {
            const next = previous.map((entry) =>
              entry.localMediaId === item.localMediaId
                ? { ...entry, backendMediaId: id }
                : entry,
            )
            itemsRef.current = next
            return next
          })
          await onPrepared(id)
        },
      )
    } finally {
      refreshWorkspace()
    }
  }

  async function transferEvidenceBackup(
    candidate: EvidenceCandidate,
    file: File,
    onPrepared: (mediaId: string) => Promise<void>,
  ) {
    if (!missionId || !permissions.data?.canUploadMedia)
      throw new Error('MEDIA_UPLOAD_NOT_ALLOWED')
    const latest = serverOnly ? await operatorMediaApi.workspaceLibrary(missionId) : await operatorMediaApi.reviewItems(missionId)
    const item = latest.find(
      (entry) =>
        `local:${entry.localMediaId}` === candidate.mediaId ||
        entry.backendMediaId === candidate.mediaId,
    )
    if (!item) throw new Error('LOCAL_MEDIA_UNAVAILABLE')
    try {
      await operatorMediaApi.uploadPcBackup(
        { ...item, missionId },
        file,
        onPrepared,
      )
    } finally {
      refreshWorkspace()
    }
  }

  async function uploadPc(item: LocalMedia, file: File) {
    if (!canManageMedia || batchUploading || !missionId) return
    setBusyId(item.localMediaId)
    setError(null)
    try {
      const mediaId = await operatorMediaApi.uploadPcBackup(
        { ...item, missionId },
        file,
      )
      await attachSelected(item, mediaId)
      refreshWorkspace()
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : mediaWorkspaceMessages[getLanguage()].pcBackupUploadFailed,
      )
    } finally {
      setBusyId(null)
    }
  }

  async function uploadStaffFiles(selectedFiles: StaffFileSelection[]) {
    const deviceId = activeMission.data?.deviceId
    if (!canManageMedia || !missionId || !deviceId || selectedFiles.length === 0) return
    setError(null)
    setUploadInfo(null)
    setBatchUploading(true)
    try {
      const result = await uploadStaffMediaBatch({ missionId, deviceId, files: selectedFiles, inspectionCorrectionId,
        onFileStart: index => setBusyId(`staff-file-${index}`),
        onPrepared: async (mediaId, item) => {
          uploadedMediaIds.current[item.localMediaId] = mediaId
          const next = [...itemsRef.current]
          const currentIndex = next.findIndex(entry => entry.localMediaId === item.localMediaId)
          const prepared = { ...item, backendMediaId: mediaId }
          if (currentIndex >= 0) next[currentIndex] = { ...next[currentIndex], ...prepared }
          else next.unshift(prepared)
          itemsRef.current = next
          setItems(next)
          setStatuses(previous => ({ ...previous, [mediaId]: item.status }))
        },
      })
      if (result.submitted) {
        setUploadInfo(mediaWorkspaceMessages[getLanguage()].filesQueuedForValidation(result.submitted))
      }
      return result
    } finally {
      setBusyId(null)
      setBatchUploading(false)
      refreshWorkspace()
    }
  }

  const effectiveStatus = (item: LocalMedia) =>
    resolveUploadState(
      item.status,
      item.backendMediaId ? statuses[item.backendMediaId] : undefined,
    )
  const approvable = items.filter(
    (item) =>
      item.localAvailable !== false &&
      [
        'REVIEW_PENDING',
        'UPLOAD_FAILED',
        'RETRY_REQUIRED',
        'UPLOAD_PENDING',
      ].includes(effectiveStatus(item)),
  )
  const files: MediaFile[] = items.map((item) => {
    const status = effectiveStatus(item)
    const uploadFinished = successfullyUploadedStatuses.has(status)
    const transferring = busyId === item.localMediaId
    return {
      id: item.localMediaId,
      name: item.fileName,
      type: item.mediaType === 'IMAGE' ? 'PHOTO' : 'VIDEO',
      sizeBytes: item.fileSize,
      // The API exposes state transitions, not byte-level transfer progress.
      progressPct: uploadFinished ? 100 : 0,
      attempt: item.backendMediaId
        ? (attemptNumbers[item.backendMediaId] ?? 0)
        : 0,
      maxAttempts: 3,
      status:
        transferring || status === 'UPLOADING'
          ? 'UPLOADING'
          : status === 'UPLOAD_FAILED' ||
              status === 'RETRY_REQUIRED' ||
              status === 'MANUAL_UPLOAD_REQUIRED'
            ? 'FAILED'
            : uploadFinished
              ? (status as MediaFile['status'])
              : 'PENDING_UPLOAD',
      manualTaskCreated: status === 'MANUAL_UPLOAD_REQUIRED',
      validationPending: status === 'VALIDATING',
    }
  })
  const uploaded = files.filter((item) =>
    successfullyUploadedStatuses.has(item.status),
  ).length
  const uploading = files.filter((item) => item.status === 'UPLOADING').length
  const validating = files.filter((item) => item.status === 'VALIDATING').length
  const manual = files.filter((item) => item.manualTaskCreated).length
  const deviceLabel = activeMission.data
    ? formatDeviceLabel(activeMission.data)
    : items[0]?.deviceId
  // Permissions and the Mission stay usable while a background reload runs; only a failure or a first load removes them.
  const canManageMedia =
    !permissions.error && permissions.data?.canUploadMedia === true
  const missionStatus =
    activeMission.error || activeMission.data?.id !== missionId
      ? undefined
      : activeMission.data?.status
  const actions = missionResultActions(
    missionId ?? '',
    missionStatus,
    monitoring,
  )
  const isBusy = !!busyId || batchUploading || completionSubmitting
  const visibleItems = items
    .filter((item) => effectiveStatus(item) !== 'REMOVED')
    .filter((item) => {
      if (filter === 'all') return true
      const done = successfullyUploadedStatuses.has(effectiveStatus(item))
      return filter === 'uploaded' ? done : !done
    })
    .sort((a, b) => {
      const diff =
        (Date.parse(a.capturedAt) || 0) - (Date.parse(b.capturedAt) || 0)
      return sort === 'newest' ? -diff : diff
    })
  function buildMissionResultPayload() {
    const wsText = mediaWorkspaceMessages[getLanguage()]
    const mission = activeMission.data
    return {
      status: 'COMPLETED' as const,
      startedAt: null,
      endedAt: null,
      completedAt: new Date().toISOString(),
      summary: wsText.resultSummary(
        String(mission?.missionCode ?? missionId),
        deviceLabel ?? wsText.unknownDevice,
      ),
      notes: wsText.resultNotes,
    }
  }

  function refreshWorkspace(clearError = true) {
    if (clearError) setResultError(null)
    activeMission.reload()
    monitoring.reload()
    permissions.reload()
    setChecklistRevision((value) => value + 1)
    void refresh()
  }

  async function runResultAction(operation: 'complete' | 'submit') {
    if (
      !missionId ||
      completionSubmitting ||
      isBusy ||
      (operation === 'complete' ? !actions.completeReady : !actions.submitReady)
    )
      return
    setCompletionSubmitting(true)
    setResultError(null)
    setUploadInfo(null)
    try {
      if (operation === 'complete') {
        await missionApi.completeMission(missionId)
      } else {
        await missionApi.submitMissionResult(
          missionId,
          buildMissionResultPayload(),
        )
      }
    } catch (cause) {
      setResultError(cause)
    } finally {
      refreshWorkspace(false)
      setCompletionSubmitting(false)
    }
  }
  return {
    transferEvidenceCandidate,
    transferEvidenceBackup,
    approve,
    loadEvidenceCandidates,
    discard,
    uploadPc,
    uploadStaffFiles,
    effectiveStatus,
    approvable,
    files,
    uploaded,
    uploading,
    validating,
    manual,
    deviceLabel,
    canManageMedia,
    missionStatus,
    actions,
    isBusy,
    visibleItems,
    refreshWorkspace,
    runResultAction,
  }
}

import { Skeleton } from 'antd'
import { EmptyState, LoadingState } from '../../../../shared/components/odm/StateView'
import { hasInspectionWorkspaceAccess } from '../../../mission/types/permissions'
import { withStaffLocalEvidence } from '../../../media/upload/staffEvidencePresentation'
import { mediaFeedback } from '../../../media/i18n/mediaFeedback'
import { StaffMediaImportPanel } from './components/StaffMediaImportPanel'
import { useEffect, useRef, useState } from 'react'

import { useI18n } from '../../../../shared/i18n'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useMissionEvidenceQueue } from '../../../mission/hooks/useMissionEvidenceQueue'
import { checklistEvidenceApi } from '../../../mission/api/checklistEvidenceApi'
import { operatorHref } from '../../routes'
import { QueueStatusPanel } from './components/QueueStatusPanel'
import type {
  EvidenceCandidate,
  ChecklistEvidenceRejections,
  MissionChecklistExecution,
} from '../../../mission/types/checklistExecution'
import { type LocalMedia } from '../../../media/api/operatorMediaApi'
import { operatorMissionMediaApi } from '../../../media/api/operatorMissionMediaApi'
import { missionApi } from '../../../mission/api/missionApi'
import {
  getActiveMissionId,
  markActiveMissionFlowStep,
  setActiveMissionId,
} from '../../api/liveMission'
import { useActiveMission } from '../../api/useActiveMission'
import { FlightStepHeader } from '../../components/common/FlightStepper'
import { uploadMediaPageMessages } from './UploadMediaPage.messages'
import { MonitoringChecklistSection } from '../../../mission/components/MonitoringChecklistSection'
import {
  staffResultError,
} from '../../components/common/MissionResultActions'
import './UploadMediaPage.css'
import { useMissionMonitoring } from '../../../mission/hooks/useMissionMonitoring'
import { successfullyUploadedStatuses } from './uploadMediaHelpers'
import { useLocalMediaList } from './useLocalMediaList'
import { useMediaWorkspace } from './useMediaWorkspace'
import { UploadMediaBar } from './components/UploadMediaBar'
import { MediaToolbar } from './components/MediaToolbar'
import { MediaCard } from './components/MediaCard'
import { MediaFileTable } from './components/MediaFileTable'
import { PreviewLightbox } from './components/PreviewLightbox'
import { ReworkMissionContextPanel } from './components/ReworkMissionContextPanel'

type WorkspaceOptions = { embedded?: boolean; correctionStage?: 'evidence' | 'review'; inspectionCorrectionId?: string; completionReadiness?: Readonly<Record<string, boolean>>; evidenceRejections?: ChecklistEvidenceRejections; executionIds?: string[]; onBusyChange?: (busy: boolean) => void; onEvidenceChanged?: () => void }

export function UploadMediaPage({
  missionId,
  mode = 'media',
  ...workspaceOptions
}: {
  missionId?: string
  mode?: 'checklist' | 'media'
} & WorkspaceOptions) {
  return (
    <UploadMediaContent
      key={missionId ?? 'active'}
      missionId={missionId}
      mode={mode}
      {...workspaceOptions}
    />
  )
}

function UploadMediaContent({
  missionId: routeMissionId,
  mode,
  embedded = false,
  correctionStage,
  inspectionCorrectionId,
  completionReadiness,
  evidenceRejections,
  executionIds,
  onBusyChange,
  onEvidenceChanged,
}: {
  missionId?: string
  mode: 'checklist' | 'media'
} & WorkspaceOptions) {
  const { t, lang } = useI18n(uploadMediaPageMessages)
  const [fallbackMissionId] = useState(() => getActiveMissionId())
  const missionId = routeMissionId ?? fallbackMissionId
  const activeMission = useActiveMission(missionId ?? undefined, embedded)
  const permissions = useApiQuery(
    () =>
      missionId
        ? missionApi.getPermissions(missionId)
        : Promise.reject(new Error('Select a mission first.')),
    [missionId, activeMission.data?.status],
  )
  const [items, setItems] = useState<LocalMedia[]>([])
  const [statuses, setStatuses] = useState<Record<string, string>>({})
  const [attemptNumbers, setAttemptNumbers] = useState<Record<string, number>>(
    {},
  )
  const [busyId, setBusyId] = useState<string | null>(null)
  const [batchUploading, setBatchUploading] = useState(false)
  const [checklistRevision, setChecklistRevision] = useState(0)
  const monitoring = useMissionMonitoring(missionId ?? '', checklistRevision, {
    autoRefresh: false,
  })
  const [selectedTargets, setSelectedTargets] = useState<
    Record<string, string[]>
  >({})
  const [attachFailures, setAttachFailures] = useState<Record<string, string>>(
    {},
  )
  const [preview, setPreview] = useState<LocalMedia | null>(null)
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  // Reference images (Mapillary) are stored by the backend directly, so they are already "uploaded".
  const [referenceCount, setReferenceCount] = useState(0)
  const [uploadFailures, setUploadFailures] = useState<string[]>([])
  const [uploadInfo, setUploadInfo] = useState<string | null>(null)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [filter, setFilter] = useState<'all' | 'pending' | 'uploaded'>('all')
  const [completionSubmitting, setCompletionSubmitting] = useState(false)
  const [resultError, setResultError] = useState<unknown>(null)
  const itemsRef = useRef<LocalMedia[]>([])
  const uploadedMediaIds = useRef<Record<string, string>>({})
  useEffect(() => {
    setSelectedTargets({})
    setAttachFailures({})
    setItems([])
    setSelectedMediaId(null)
    itemsRef.current = []
    uploadedMediaIds.current = {}
  }, [missionId])

  useEffect(() => {
    if (!missionId) return
    setActiveMissionId(missionId)
    if (!embedded) markActiveMissionFlowStep(missionId, 5)
  }, [missionId, embedded])

  const { refresh } = useLocalMediaList({
    serverOnly: embedded,
    autoRefresh: true,
    missionId,
    setLoading,
    permissions,
    activeMission,
    itemsRef,
    setAttemptNumbers,
    setStatuses,
    uploadedMediaIds,
    setItems,
    setError,
    setReferenceCount,
    items,
    statuses,
    setChecklistRevision,
  })

  const {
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
    actions,
    isBusy,
    visibleItems,
    refreshWorkspace,
  } = useMediaWorkspace({
    serverOnly: embedded,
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
  })

  const totalMedia = files.length + referenceCount
  const loadedMedia = uploaded + referenceCount
  const pendingMedia = Math.max(0, totalMedia - loadedMedia)
  const missionLabel =
    activeMission.data?.missionCode ?? missionId ?? t.openingMission

  const [backendPage, setBackendPage] = useState(0)
  const backend = useApiQuery(async () => {
    if (!missionId) return null
    return operatorMissionMediaApi.list(missionId, backendPage)
  }, [missionId, checklistRevision, backendPage])
  const queue = useMissionEvidenceQueue(
    missionId ?? '',
    !embedded && permissions.data?.canUploadMedia ? transferEvidenceCandidate : undefined,
    permissions.data?.canUploadMedia ? transferEvidenceBackup : undefined,
  )
  useEffect(() => {
    onBusyChange?.(isBusy || queue.busy)
    return () => onBusyChange?.(false)
  }, [isBusy, queue.busy, onBusyChange])
  const preparedIdentities = queue.jobs
    .map(
      (job) => `${job.payload.candidate.mediaId}:${job.payload.mediaId ?? ''}`,
    )
    .join('|')
  useEffect(() => {
    const identities = new Map(
      queue.jobs
        .filter(
          (job) =>
            job.payload.candidate.mediaId.startsWith('local:') &&
            job.payload.mediaId,
        )
        .map((job) => [
          job.payload.candidate.mediaId.slice(6),
          job.payload.mediaId!,
        ]),
    )
    identities.forEach((id, localId) => {
      uploadedMediaIds.current[localId] = id
    })
    setItems((previous) => {
      if (
        !previous.some(
          (item) =>
            identities.has(item.localMediaId) &&
            item.backendMediaId !== identities.get(item.localMediaId),
        )
      )
        return previous
      const next = previous.map((item) =>
        identities.has(item.localMediaId)
          ? { ...item, backendMediaId: identities.get(item.localMediaId) }
          : item,
      )
      itemsRef.current = next
      return next
    })
  }, [preparedIdentities, items, queue.jobs])
  const refreshRef = useRef(refreshWorkspace)
  refreshRef.current = refreshWorkspace
  const finished = queue.jobs
    .filter((job) => job.stage === 'DONE' || job.stage === 'FAILED')
    .map((job) => `${job.id}:${job.stage}`)
    .join('|')
  useEffect(() => {
    if (finished) refreshRef.current(false)
  }, [finished])
  const remoteItems = (backend.data?.items ?? [])
    .filter(
      (remote) =>
        !items.some((local) => local.backendMediaId === remote.mediaId),
    )
    .filter(
      (remote) =>
        filter === 'all' ||
        (filter === 'uploaded'
          ? successfullyUploadedStatuses.has(remote.status ?? 'UNKNOWN')
          : !successfullyUploadedStatuses.has(remote.status ?? 'UNKNOWN')),
    )
  async function attachTargets(item: LocalMedia, ids: string[]) {
    if (executionIds && ids.some(id => !executionIds.includes(id))) throw new Error(t.missingChecklistItem)
    if (
      permissions.data?.canUploadMedia !== true &&
      (!item.backendMediaId ||
        !successfullyUploadedStatuses.has(effectiveStatus(item)))
    )
      throw new Error(t.uploadPermissionNote)
    if (
      item.localAvailable === false &&
      !successfullyUploadedStatuses.has(effectiveStatus(item)) &&
      effectiveStatus(item) !== 'VALIDATING'
    )
      throw new Error(t.localUnavailable)
    const candidate: EvidenceCandidate = {
      mediaId:
        item.localAvailable !== false
          ? `local:${item.localMediaId}`
          : item.backendMediaId!,
      fileName: item.fileName,
      mediaType: item.mediaType,
      contentType: item.contentType,
      sourceType: item.sourceType ?? null,
      capturedAt: item.capturedAt,
      validatedAt: null,
      status: null,
      attachable: true,
      eligibleForOperationalReadiness: false,
      eligibleForFinalApproval: false,
      ineligibilityReason: null,
      previewUrl: null,
      urlExpiresAt: null,
      alreadyAttachedExecutionIds: [],
    }
    const execution = monitoring.data?.checklist.executions.find(row => row.id === ids[0])
    if (ids.length !== 1 || !execution) throw new Error(t.missingChecklistItem)
    await queue.add(execution, [candidate])
  }
  async function detach(executionId: string, mediaId: string) {
    const row = monitoring.data?.checklist.executions.find(
      (item) => item.id === executionId,
    )
    const link = row?.evidence?.find((item) => item.mediaId === mediaId)
    if (!row || !link || !missionId) throw new Error(t.missingChecklistItem)
    await checklistEvidenceApi.detach(
      missionId,
      row.id,
      link.evidenceId,
      row.version,
    )
    await queue.forget(row.id, mediaId)
    refreshWorkspace()
  }
  const canReviewMedia =
    correctionStage !== 'evidence' &&
    actions.known &&
    monitoring.data?.permissions.canAssessMonitoringChecklist === true &&
    !(
      monitoring.data?.result?.approvalStatus === 'APPROVED' &&
      monitoring.data.result.inspectorConfirmed === true
    )
  const scopedChecklist = monitoring.data?.checklist ? {
    ...monitoring.data.checklist,
    executions: monitoring.data.checklist.executions.filter(row => !executionIds || executionIds.includes(row.id)),
  } : undefined
  const previousEvidenceVersion = useRef<string | undefined>(undefined)
  const evidenceVersion = scopedChecklist?.executions.map(row => `${row.id}:${row.version}`).join('|')
  useEffect(() => {
    if (evidenceVersion === undefined) return
    const changed = previousEvidenceVersion.current !== undefined && previousEvidenceVersion.current !== evidenceVersion
    previousEvidenceVersion.current = evidenceVersion
    if (changed) onEvidenceChanged?.()
  }, [evidenceVersion, onEvidenceChanged])
  const importingFiles = correctionStage === 'evidence' && mode === 'media'
  const serverKnown = (item: LocalMedia) => Boolean(item.backendMediaId || uploadedMediaIds.current[item.localMediaId])
  const libraryItems = importingFiles ? items.filter(serverKnown) : items
  const libraryVisibleItems = importingFiles ? visibleItems.filter(serverKnown) : visibleItems
  const uploadContextPending = importingFiles &&
    ((!permissions.data && !permissions.error) || (!activeMission.data && !activeMission.error))
  const uploadContextFailed = importingFiles && Boolean(permissions.error || activeMission.error)
  const retiredDossierRoute = !embedded && mode === 'checklist'
    && Boolean(activeMission.data?.actualEndAt || activeMission.data?.completedAt)
  const replacementRoute = hasInspectionWorkspaceAccess(permissions.data) ? 'inspection' : 'missionDetail'
  useEffect(() => {
    if (retiredDossierRoute && missionId && !permissions.loading && !permissions.error && permissions.data)
      window.location.hash = operatorHref({ screen: replacementRoute, missionId })
  }, [retiredDossierRoute, missionId, permissions.loading, permissions.error, permissions.data, replacementRoute])
  if (retiredDossierRoute && permissions.error) return <EmptyState title={t.permissionsLoadFailed}
    action={<button type="button" className="odm-btn" onClick={permissions.reload}>{t.retryTask}</button>} />
  if (retiredDossierRoute) return <LoadingState />

  const checklist = missionId ? (
    <MonitoringChecklistSection
      completionReadiness={completionReadiness}
      evidenceRejections={evidenceRejections}
      canReviewCorrections={monitoring.data?.permissions.canAccessMissionInspection}
      showInspectionCorrections={!embedded}
      hideWorkflowPanels={embedded}
      compact={embedded}
      hideImplementationHints={embedded}
      hideAssessment={embedded && !canReviewMedia}
      assessmentOnly={embedded && canReviewMedia === true}
      missionId={missionId}
      data={loading ? undefined : embedded ? scopedChecklist : withStaffLocalEvidence(scopedChecklist, items, missionId)}
      loading={loading || (monitoring.loading && !monitoring.data)}
      error={monitoring.error}
      resultKnown={actions.known}
      resultStatus={monitoring.data?.result?.approvalStatus}
      resultNote={monitoring.data?.result?.reviewNote}
      canExecute={
        correctionStage !== 'review' && monitoring.data?.permissions.canExecuteMonitoringChecklist &&
        !queue.busy
      }
      canSelectForCustomer={
        correctionStage !== 'evidence' && monitoring.data?.permissions.canAssessMonitoringChecklist === true &&
        !queue.busy
      }
      canAssess={
        correctionStage !== 'evidence' && monitoring.data?.permissions.canAssessMonitoringChecklist === true &&
        !queue.busy
      }
      canAttach={correctionStage !== 'review' && monitoring.data?.permissions.canAttachChecklistEvidence}
      canDetach={
        correctionStage !== 'review' && monitoring.data?.permissions.canDetachChecklistEvidence && !queue.busy
      }
      refresh={refreshWorkspace}
      loadEvidenceCandidates={loadEvidenceCandidates}
      attachEvidenceCandidates={async (
        selected: EvidenceCandidate[],
        row: MissionChecklistExecution,
      ) => queue.add(row, selected)}
      evidenceDetached={async (executionId: string, mediaId: string) =>
        queue.forget(executionId, mediaId)
      }
    />
  ) : null
  return (
    <div className={`odm-card upload-media-page${embedded ? ' is-embedded' : ''}${importingFiles ? ' is-correction-upload' : ''}`} style={{ marginBottom: 0 }}>
      {!embedded && <FlightStepHeader
        title={mode === 'checklist' ? t.checklistTitle : t.mediaTitle}
        missionId={missionLabel}
        idTitle={missionId ?? undefined}
        active={6}
        right={
          <span className="upload-media-device">{deviceLabel ?? '—'}</span>
        }
      />}
      <div className="upload-media-body">
        {!embedded && <nav className="mission-evidence-nav" aria-label={t.workspaceNav}>
          <div>
            <a
              className={mode === 'checklist' ? 'is-active' : ''}
              aria-current={mode === 'checklist' ? 'page' : undefined}
              href={operatorHref({
                screen: 'checklist',
                missionId: missionId ?? undefined,
              })}
            >
              {t.checklistTitle}
            </a>
            <a
              className={mode === 'media' ? 'is-active' : ''}
              aria-current={mode === 'media' ? 'page' : undefined}
              href={operatorHref({
                screen: 'upload',
                missionId: missionId ?? undefined,
              })}
            >
              {t.mediaTitle}
            </a>
          </div>
        </nav>}
        {!correctionStage && <QueueStatusPanel
          jobs={queue.jobs}
          retry={queue.retry}
          remove={queue.remove}
          backup={queue.retryBackup}
          onRefresh={refreshWorkspace}
        />}
        {missionId && activeMission.data?.purpose === 'REWORK' && !activeMission.data?.inspectionCorrectionId && (
          <ReworkMissionContextPanel missionId={missionId} />
        )}
        {Boolean(resultError) && (
          <p role="alert" className="upload-media-notice is-danger">
            {staffResultError(resultError)}
          </p>
        )}
        {error && (
          <p role="alert" className="upload-media-notice is-danger">
            {mediaFeedback(error, lang)}
          </p>
        )}
        {uploadInfo && <p role="status">{mediaFeedback(uploadInfo, lang, 'info')}</p>}
        {mode === 'checklist' ? (
          checklist
        ) : (
          <section className="upload-media-panel" aria-label={t.mediaTitle}>
            {!importingFiles && <p className="upload-media-help">{t.autoAttachHint}</p>}
            {importingFiles && import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(location.hostname) &&
              location.origin !== 'http://localhost:5173' && import.meta.env.VITE_USE_MOCK_API !== 'true' && (
                <p className="upload-media-notice" role="note">{t.localOrigin}</p>
              )}
            {uploadContextPending ? (
              <section className="staff-media-import upload-media-import-placeholder" role="status" aria-label={t.loadingUploadContext}>
                <Skeleton active title={{ width: 160 }} paragraph={{ rows: 2 }} />
                <span className="upload-media-sr">{t.loadingUploadContext}</span>
              </section>
            ) : uploadContextFailed ? (
              <div className="upload-media-notice is-danger" role="alert">
                {t.uploadContextFailed}
                <button type="button" className="odm-btn" onClick={() => { permissions.reload(); activeMission.reload() }}>{t.retryTask}</button>
              </div>
            ) : canManageMedia && activeMission.data?.deviceId && (
              <StaffMediaImportPanel disabled={isBusy || queue.busy}
                capturePolicy={inspectionCorrectionId ? 'DOSSIER_ADJUSTMENT' : 'FLIGHT'}
                flightStart={activeMission.data.actualStartAt ?? activeMission.data.scheduledStartAt}
                flightEnd={activeMission.data.actualEndAt ?? activeMission.data.scheduledEndAt}
                onReset={() => { setUploadFailures([]); setUploadInfo(null) }}
                onUpload={async files => {
                  setUploadFailures([])
                  const result = await uploadStaffFiles(files)
                  if (!result) return
                  setUploadFailures(result.failures)
                  return result.failedIndexes
                }} />
            )}
            {uploadFailures.length > 0 && (
              <div role="alert" className="upload-media-notice is-danger">
                {uploadFailures.map((message, index) => <div key={index}>{mediaFeedback(message, lang)}</div>)}
              </div>
            )}
            <div className={importingFiles ? 'upload-media-correction-library' : undefined}>
            <MediaToolbar
              items={libraryItems}
              filter={filter}
              setFilter={setFilter}
              sort={sort}
              setSort={setSort}
              view={view}
              setView={setView}
            />
            {loading && <p role="status">{t.loadingMedia}</p>}
            {Boolean(backend.error) && (
              <p role="alert">
                {t.mediaLibraryFailed}
                <button
                  type="button"
                  className="odm-btn"
                  onClick={backend.reload}
                >
                  {t.refresh}
                </button>
              </p>
            )}
            {!loading && !libraryVisibleItems.length && !remoteItems.length && (
              <p className="upload-media-empty">{inspectionCorrectionId ? t.emptyCorrectionMedia : importingFiles ? t.emptyLibrary : t.emptyMedia}</p>
            )}
            <div
              className={`upload-media-grid${view === 'list' ? ' is-list' : ''}`}
            >
              {[
                ...libraryVisibleItems.map((item) => {
                  const id = item.backendMediaId ?? uploadedMediaIds.current[item.localMediaId]
                  const remote = (backend.data?.items ?? []).find((media) => media.mediaId === id)
                  return {
                    item,
                    remote: remote?.previewUrl ?? item.previewUrl ?? undefined,
                    thumbnail: remote?.thumbnailUrl ?? item.thumbnailUrl ?? undefined,
                  }
                }),
                ...remoteItems.map((remote) => ({
                  item: {
                    localMediaId: `backend:${remote.mediaId}`,
                    backendMediaId: remote.mediaId,
                    missionId: missionId!,
                    deviceId: remote.deviceId,
                    mediaType: remote.mediaType,
                    fileName: remote.fileName,
                    contentType: remote.contentType,
                    fileSize: remote.fileSize,
                    checksumSha256: '',
                    capturedAt: remote.capturedAt,
                    status: remote.status,
                    sourceType: remote.sourceType,
                    localAvailable: false,
                  } as LocalMedia,
                  remote: remote.previewUrl ?? undefined,
                  thumbnail: remote.thumbnailUrl ?? undefined,
                })),
              ].map(({ item, remote, thumbnail }) => (
                <MediaCard
                  key={item.localMediaId}
                  item={item}
                  canRemoveMedia={canManageMedia}
                  onMediaRemoved={(mediaId) => {
                    setStatuses(previous => ({ ...previous, [mediaId]: 'REMOVED' }))
                    const remaining = itemsRef.current.filter(entry => entry.backendMediaId !== mediaId)
                    itemsRef.current = remaining
                    setItems(remaining)
                    setPreview(null)
                    refreshWorkspace()
                    backend.reload()
                  }}
                  remotePreviewUrl={remote}
                  remoteThumbnailUrl={thumbnail}
                  setPreview={setPreview}
                  onOpenPreview={(selectedItem) => {
                    setSelectedMediaId(selectedItem.localMediaId)
                    setPreview({ ...selectedItem, previewUrl: remote, thumbnailUrl: thumbnail })
                  }}
                  isSelected={selectedMediaId === item.localMediaId}
                  status={effectiveStatus(item)}
                  canManageMedia={
                    canManageMedia && !item.localMediaId.startsWith('backend:')
                  }
                  isBusy={isBusy || queue.busy}
                  approve={approve}
                  canApprove={approvable.includes(item)}
                  busyId={busyId}
                  canDiscard={
                    ['REVIEW_PENDING', 'UPLOAD_FAILED'].includes(item.status) ||
                    successfullyUploadedStatuses.has(effectiveStatus(item))
                  }
                  discard={discard}
                  monitoring={scopedChecklist && monitoring.data ? { ...monitoring, data: { ...monitoring.data, checklist: scopedChecklist } } : monitoring}
                  selectedTargets={selectedTargets}
                  setSelectedTargets={setSelectedTargets}
                  attachTargets={attachTargets}
                  transferContext={missionId && !queue.busy ? { missionId, refresh: refreshWorkspace, forget: queue.forget } : undefined}
                  detachTarget={
                    monitoring.data?.permissions.canDetachChecklistEvidence
                      ? detach
                      : undefined
                  }
                  attachFailures={attachFailures}
                  uploadPc={uploadPc}
                  showChecklistAttachment={!importingFiles}
                  requireStartedChecklist={activeMission.data?.status === 'IN_PROGRESS'}
                  automaticAttach
                  serverOnly={importingFiles}
                  reviewMedia={
                    canReviewMedia
                      ? async (mediaId) => {
                          if (!missionId) return
                          setBusyId(mediaId)
                          try {
                            await operatorMissionMediaApi.approve(
                              missionId,
                              mediaId,
                            )
                            setUploadInfo(t.evidenceApproved)
                            refreshWorkspace(false)
                          } catch (cause) {
                            setError(
                              cause instanceof Error
                                ? cause.message
                                : t.reviewFailed,
                            )
                          } finally {
                            setBusyId(null)
                          }
                        }
                      : undefined
                  }
                />
              ))}
            </div>
            {backend.data && backend.data.totalPages > 1 && (
              <div className="mission-evidence-pagination">
                <button
                  className="odm-btn"
                  disabled={backend.loading || backendPage === 0}
                  onClick={() => setBackendPage((page) => page - 1)}
                >
                  {t.previousPage}
                </button>
                <span>
                  {backendPage + 1}/{backend.data.totalPages}
                </span>
                <button
                  className="odm-btn"
                  disabled={backend.loading || backend.data.last}
                  onClick={() => setBackendPage((page) => page + 1)}
                >
                  {t.nextPage}
                </button>
              </div>
            )}
            </div>
          </section>
        )}
        {!importingFiles && (!embedded || mode === 'media') && <details className="upload-media-transfer">
          <summary>{t.transferDetails}</summary>
          <UploadMediaBar
            loadedMedia={loadedMedia}
            totalMedia={totalMedia}
            pendingMedia={pendingMedia}
            uploading={uploading}
            validating={validating}
            manual={manual}
            refreshWorkspace={refreshWorkspace}
            canManageMedia={canManageMedia}
            missionId={missionId}
            isBusy={isBusy || queue.busy}
            setUploadInfo={setUploadInfo}
            approvable={approvable}
            setBatchUploading={setBatchUploading}
            approve={approve}
          />
          {canManageMedia && (
            <MediaFileTable
              files={files}
              busyId={busyId}
              isBusy={isBusy || queue.busy}
              items={libraryItems}
              approve={approve}
              effectiveStatus={effectiveStatus}
            />
          )}
        </details>}
      </div>
      {preview && (
        <PreviewLightbox
          setPreview={setPreview}
          preview={preview}
        />
      )}
    </div>
  )
}

import { useStaffLocalEvidence } from '../../../../media/upload/useStaffLocalEvidence'
import { evidenceQueueFeedback } from '../../../../media/i18n/evidenceQueueFeedback'
import { loadStaffEvidenceCandidates } from '../../../../media/upload/loadStaffEvidenceCandidates'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useAuthSession } from '../../../../auth/hooks/useAuthSession'
import { notifyFlightLocalMediaChanged } from './MissionCapturedMediaPanel'
import type { Mission } from '../../../types/omss'
import { useI18n } from '../../../../../shared/i18n'
import { useMissionMonitoring } from '../../../../mission/hooks/useMissionMonitoring'
import { MonitoringChecklistSection } from '../../../../mission/components/MonitoringChecklistSection'
import { useMissionEvidenceQueue } from '../../../../mission/hooks/useMissionEvidenceQueue'
import { operatorMediaApi } from '../../../../media/api/operatorMediaApi'
import type {
  EvidenceCandidate,
  EvidenceCandidateLoader,
} from '../../../../mission/types/checklistExecution'
import { operatorHref } from '../../../routes'
import { inFlightControlMessages } from './InFlightControl.messages'
import './MissionChecklistPanel.css'

const evidenceQueueStageLabel: Record<string, string> = {
  QUEUED: 'Đang chờ tải lên',
  PREPARING: 'Đang chuẩn bị media',
  TRANSFERRING: 'Đang tải media lên',
  ATTACHING: 'Đang gắn vào checklist',
  VALIDATING: 'Đang xác thực media',
}

type MissionChecklistPanelProps = {
  mission: Mission
  progress?: number
  onChecklistChanged?: () => void
}

export function MissionChecklistPanel(props: MissionChecklistPanelProps) {
  const { user, sessionKey } = useAuthSession()
  const missionId = props.mission.backendId ?? props.mission.id
  return <MissionChecklistContent key={`${sessionKey}:${user?.id ?? 'anonymous'}:${missionId}`} {...props} />
}

function MissionChecklistContent({
  mission,
  onChecklistChanged,
}: MissionChecklistPanelProps) {
  const { t, locale } = useI18n(inFlightControlMessages)
  const missionId = mission.backendId ?? mission.id
  const missionAliases = useMemo(
    () => (mission.id !== missionId ? [mission.id] : []),
    [mission.id, missionId],
  )
  const monitoring = useMissionMonitoring(missionId)
  const localEvidence = useStaffLocalEvidence(missionId, missionAliases, monitoring.error ? undefined : monitoring.data?.checklist)
  // A new evidence ID requires a local-source lookup. Keep the existing rows
  // mounted until it resolves, without carrying them across users or Missions.
  const previousEvidence = useRef<typeof localEvidence.data>(undefined)
  if (localEvidence.data?.missionId === missionId) previousEvidence.current = localEvidence.data
  const checklistData = previousEvidence.current
  const canUploadMedia =
    !monitoring.error && monitoring.data?.checklist.missionId === missionId &&
    monitoring.data.permissions.canUploadMedia === true
  const transferLocalEvidence = useCallback(
    async (
      candidate: EvidenceCandidate,
      onPrepared: (mediaId: string) => Promise<void>,
    ) => {
      if (!canUploadMedia) throw new Error('MEDIA_UPLOAD_NOT_ALLOWED')
      const localId = candidate.mediaId.startsWith('local:')
        ? candidate.mediaId.slice('local:'.length)
        : undefined
      if (!localId) throw new Error('LOCAL_MEDIA_UNAVAILABLE')
      const media = await operatorMediaApi.list(missionId, missionAliases)
      const item = media.find((entry) => entry.localMediaId === localId)
      if (!item || item.localAvailable === false)
        throw new Error('LOCAL_MEDIA_UNAVAILABLE')
      await operatorMediaApi.upload({ ...item, missionId }, false, onPrepared)
    },
    [canUploadMedia, missionAliases, missionId],
  )
  const evidenceQueue = useMissionEvidenceQueue(
    missionId,
    canUploadMedia ? transferLocalEvidence : undefined,
  )
  const loadEvidenceCandidates = useCallback<EvidenceCandidateLoader>(
    (page, signal) => loadStaffEvidenceCandidates({
      missionId, missionAliases, page, signal, canUploadMedia,
      executions: monitoring.data?.checklist.executions ?? [],
    }),
    [canUploadMedia, missionAliases, missionId, monitoring.data?.checklist],
  )
  const finishedEvidenceJobs = evidenceQueue.jobs
    .filter((job) => job.stage === 'DONE' || job.stage === 'FAILED')
    .map((job) => `${job.id}:${job.stage}`)
    .join('|')
  const refreshCallbacks = useRef({ reload: monitoring.reload, onChecklistChanged })
  refreshCallbacks.current = { reload: monitoring.reload, onChecklistChanged }
  useEffect(() => {
    if (!finishedEvidenceJobs) return
    refreshCallbacks.current.reload()
    refreshCallbacks.current.onChecklistChanged?.()
    notifyFlightLocalMediaChanged(missionId)
  }, [finishedEvidenceJobs, missionId])
  const refreshChecklist = useCallback(() => {
    refreshCallbacks.current.reload()
    refreshCallbacks.current.onChecklistChanged?.()
  }, [])
  const visibleEvidenceJobs = evidenceQueue.jobs.filter(
    (job) => job.stage !== 'DONE',
  )
  return (
    <aside
      className="mission-control-side mission-checklist-side"
      aria-label={t.missionPanel.title}
      style={{
        minWidth: 0,
        minHeight: 0,
        height: '100%',
        maxHeight: '100%',
        overflowX: 'hidden',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        paddingRight: 4,
        scrollbarGutter: 'stable',
      }}
    >
      <div
        className="mission-checklist-surface"
      >
        <MonitoringChecklistSection
          missionId={missionId}
          data={checklistData}
          loading={monitoring.loading || localEvidence.loading}
          error={monitoring.error}
          canExecute={
            monitoring.data?.permissions.canExecuteMonitoringChecklist === true
          }
          canAttach={
            monitoring.data?.permissions.canAttachChecklistEvidence === true
          }
          canDetach={
            monitoring.data?.permissions.canDetachChecklistEvidence === true &&
            !evidenceQueue.busy
          }
          evidenceDetached={(executionId, mediaId) =>
            evidenceQueue.forget(executionId, mediaId)
          }
          resultStatus={monitoring.data?.result?.approvalStatus ?? null}
          resultNote={monitoring.data?.result?.reviewNote}
          resultKnown={Boolean(monitoring.data)}
          refresh={refreshChecklist}
          loadEvidenceCandidates={loadEvidenceCandidates}
          attachEvidenceCandidates={(items, execution) =>
            evidenceQueue.addAndWait(execution, items)
          }
          compact
          compactTitle={t.missionPanel.checklist}
          hideImplementationHints
          hideAssessment
          completionOnly
        />
        {visibleEvidenceJobs.length > 0 && (
          <div className="mission-checklist-upload-status" aria-live="polite">
            {visibleEvidenceJobs.map((job) => (
              <div
                key={job.id}
                className={
                  job.stage === 'FAILED' ? 'is-error' : 'is-progress'
                }
                role={job.stage === 'FAILED' ? 'alert' : 'status'}
              >
                <span>
                  <strong>{job.payload.candidate.fileName}</strong>
                  {job.stage === 'FAILED'
                    ? ` · ${evidenceQueueFeedback(job.errorCode, locale.startsWith('vi') ? 'vi' : 'en')}`
                    : ` · ${evidenceQueueStageLabel[job.stage] ?? 'Đang xử lý'}`}
                </span>
                {job.stage === 'FAILED' && (
                  <>
                    <button
                      type="button"
                      className="odm-btn odm-btn-sm"
                      onClick={() =>
                        void evidenceQueue.retry(job.id).catch(() =>
                          monitoring.reload(),
                        )
                      }
                    >
                      {locale.startsWith('vi') ? 'Thử lại' : 'Retry'}
                    </button>
                    {job.errorCode === 'MANUAL_UPLOAD_REQUIRED' && (
                      <a
                        href={operatorHref({ screen: 'upload', missionId })}
                      >
                        Mở thư viện media
                      </a>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}

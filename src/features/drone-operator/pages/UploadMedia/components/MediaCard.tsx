import { PictureOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { ImagePreview } from '../../../../../shared/components/media/ImagePreview'
import { mediaFeedback } from '../../../../media/i18n/mediaFeedback'
import { useState } from 'react'
import { staffMediaSources } from '../../../../media/upload/staffMediaSources'
import { MediaInspectionAction } from '../../../../media/components/MediaInspectionAction'
import { MediaRemovalAction } from '../../../../media/components/MediaRemovalAction'
import { VideoThumbnail } from '../../../../../shared/components/media/VideoThumbnail'
import { EvidenceTransferControl } from '../../../../mission/components/EvidenceTransferControl'
import { MediaChecklistAttachment } from './MediaChecklistAttachment'
import {
  getUploadMediaTypeLabel,
  getUploadMediaSourceLabel,
  statusTone,
  getUploadMediaStatusLabel,
  successfullyUploadedStatuses,
} from '../uploadMediaHelpers'
import { PcBackupPicker } from '../../../../media/components/PcBackupPicker'
import { uploadMediaPageMessages } from '../UploadMediaPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import type { LocalMedia } from '../../../../media/api/operatorMediaApi'
import type { Dispatch, SetStateAction } from 'react'
import type { UseApiQueryState } from '../../../../../shared/hooks/useApiQuery'
import type { MissionChecklistResponse } from '../../../../mission/types/checklistExecution'
import type { MissionResult } from '../../../../mission/types/mission'
import type { MissionPermissions } from '../../../../mission/types/permissions'

function formatFileSize(bytes?: number | null): string {
  const safe = typeof bytes === 'number' && Number.isFinite(bytes) && bytes >= 0 ? bytes : 0
  if (safe < 1024) return `${safe} B`
  if (safe < 1_000_000) return `${Math.max(1, Math.round(safe / 1024))} KB`
  return `${(safe / 1_000_000).toFixed(2)} MB`
}

export function MediaCard({
  item,
  setPreview,
  onOpenPreview,
  isSelected,
  status,
  canManageMedia,
  isBusy,
  approve,
  canApprove,
  busyId,
  canDiscard,
  discard,
  monitoring,
  selectedTargets,
  setSelectedTargets,
  attachFailures,
  uploadPc,
  attachTargets,
  detachTarget,
  transferContext,
  showChecklistAttachment = true,
  automaticAttach = false,
  serverOnly = false,
  remotePreviewUrl,
  remoteThumbnailUrl,
  reviewMedia,
  onMediaRemoved,
  canRemoveMedia = false,
  requireStartedChecklist = false,
}: {
  onMediaRemoved?: (mediaId: string) => void
  canRemoveMedia?: boolean
  requireStartedChecklist?: boolean
  item: LocalMedia
  setPreview?: (item: LocalMedia) => void
  onOpenPreview?: (item: LocalMedia) => void
  isSelected?: boolean
  status: string
  canManageMedia: boolean
  isBusy: boolean
  approve: (item: LocalMedia, manual?: boolean) => Promise<boolean>
  canApprove: boolean
  busyId: string | null
  canDiscard: boolean
  discard: (item: LocalMedia) => Promise<void>
  monitoring: UseApiQueryState<{
    checklist: MissionChecklistResponse
    result: MissionResult | null
    permissions: MissionPermissions
  }>
  selectedTargets: Record<string, string[]>
  setSelectedTargets: Dispatch<SetStateAction<Record<string, string[]>>>
  attachFailures: Record<string, string>
  uploadPc: (item: LocalMedia, file: File) => Promise<void>
  attachTargets?: (item: LocalMedia, ids: string[]) => Promise<void>
  transferContext?: Pick<Parameters<typeof EvidenceTransferControl>[0], 'missionId' | 'refresh' | 'forget'>
  detachTarget?: (executionId: string, mediaId: string) => Promise<void>
  showChecklistAttachment?: boolean
  automaticAttach?: boolean
  serverOnly?: boolean
  remotePreviewUrl?: string
  remoteThumbnailUrl?: string
  reviewMedia?: (mediaId: string) => Promise<void>
}) {
  const { t, lang } = useI18n(uploadMediaPageMessages)
  const [failedSources, setFailedSources] = useState<string[]>([])
  const [previewVisible, setPreviewVisible] = useState(false)
  const sources = staffMediaSources(serverOnly ? { ...item, localAvailable: false } : item, remotePreviewUrl, remoteThumbnailUrl)
  const imageSource = sources.images.find((url) => !failedSources.includes(url))
  const videoSource = sources.videos[0]
  const failed = ['MANUAL_UPLOAD_REQUIRED', 'RETRY_REQUIRED', 'UPLOAD_FAILED'].includes(status)
  const invalidFormat = failed && item.failureMessage === 'File signature differs from declared content type'
  const canMove = showChecklistAttachment && status !== 'REJECTED' &&
    monitoring.data?.permissions.canAttachChecklistEvidence === true &&
    !monitoring.loading && !monitoring.error && transferContext && detachTarget && item.backendMediaId
  return (
    <article
      className={`upload-media-card${isSelected ? ' is-selected' : ''}`}
      aria-current={isSelected ? 'true' : undefined}
    >
      <div className={`upload-media-thumb${!imageSource && !videoSource ? ' is-placeholder' : ''}`}>
        {failed && serverOnly ? (
          <div className="upload-media-unavailable">
            {item.mediaType === 'VIDEO' ? (
              <VideoCameraOutlined aria-hidden="true" />
            ) : (
              <PictureOutlined aria-hidden="true" />
            )}
            <span>{invalidFormat ? t.wrongFormat : t.noPreview}</span>
          </div>
        ) : item.mediaType === 'IMAGE' ? (
          imageSource ? (
            <span onErrorCapture={(event) => {
              const failed = (event.target as HTMLImageElement).getAttribute('src')
              if (failed) setFailedSources((previous) => previous.includes(failed) ? previous : [...previous, failed])
            }}>
              <ImagePreview
                src={imageSource}
                previewSrc={sources.viewImages.find((url) => !failedSources.includes(url)) ?? imageSource}
                fileName={item.fileName}
                className="upload-media-preview"
                visible={previewVisible}
                onVisibleChange={setPreviewVisible}
              />
            </span>
          )
            : (
              <div className="upload-media-unavailable">
                <PictureOutlined aria-hidden="true" />
                <span>{t.previewPending}</span>
              </div>
            )
        ) : (
          <VideoThumbnail src={videoSource} poster={sources.poster} fallbackPoster={sources.fallbackPoster}
            fileName={item.fileName} fileSize={item.fileSize} fallbackUrl={sources.videos[1]} />
        )}
      </div>
      <div className="upload-media-card-body">
        <div className="upload-media-card-head">
          <div className="odm-mono upload-media-filename" title={item.fileName}>
            {item.fileName}
          </div>
          <span className={`upload-media-status ${statusTone(status)}`}>
            {invalidFormat ? t.wrongFormat : getUploadMediaStatusLabel(status, lang)}
          </span>
        </div>
        <div className="upload-media-meta">
          <span>{getUploadMediaTypeLabel(item.mediaType, lang)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatFileSize(item.fileSize)}</span>
          {item.sourceType ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{getUploadMediaSourceLabel(item.sourceType, lang)}</span>
            </>
          ) : null}
        </div>
        {(item.captureTimeSource || item.uploadChannel) && (
          <div className="upload-media-submeta">
            {item.captureTimeSource ? (
              <span>
                {new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(item.capturedAt))}{' '}
                ({item.captureTimeSource === 'METADATA' ? t.metadataCaptureTime : t.staffCaptureTime})
              </span>
            ) : null}
            {item.uploadChannel ? (
              <span>
                {item.uploadChannel === 'STAFF_FILE'
                  ? t.staffFileChannel
                  : t.flightControllerChannel}
              </span>
            ) : null}
          </div>
        )}
        {status === 'REJECTED' && (
          <p className="upload-media-state-note is-danger" role="status">
            {t.managerRejected(item.reason)}
          </p>
        )}
        {item.previewError && (
          <p role="alert" className="upload-media-notice is-danger">
            {mediaFeedback(item.previewError, lang)}
          </p>
        )}
        {['MANUAL_UPLOAD_REQUIRED', 'RETRY_REQUIRED'].includes(status) && item.failureMessage && (
          <p role="status" className="upload-media-state-note is-danger">
            {invalidFormat ? t.replaceFile : t.staffUploadFailure(mediaFeedback(item.failureMessage, lang))}
          </p>
        )}
        <div className="upload-media-actions">
          {!invalidFormat && <MediaInspectionAction missionId={item.missionId} mediaId={item.backendMediaId}
            mediaType={item.mediaType} fileName={item.fileName} localUrl={sources.localPreview}
            originalReady={!serverOnly || ['AVAILABLE', 'PENDING_MANAGER_APPROVAL', 'REJECTED'].includes(status)} />}
          {onMediaRemoved && <MediaRemovalAction item={{ ...item, status: status as LocalMedia['status'] }} canRemove={canRemoveMedia} disabled={isBusy} onRemoved={onMediaRemoved} />}
          {reviewMedia &&
            item.backendMediaId &&
            status === 'PENDING_MANAGER_APPROVAL' && (
              <button
                type="button"
                className="odm-btn odm-btn-p"
                disabled={isBusy}
                onClick={() => void reviewMedia(item.backendMediaId!)}
              >
                {t.approveEvidence}
              </button>
            )}
          {!serverOnly && !invalidFormat && canManageMedia && item.uploadChannel !== 'STAFF_FILE' && status === 'MANUAL_UPLOAD_REQUIRED' && (
            <button
              type="button"
              className="odm-btn odm-btn-p"
              disabled={isBusy || item.localAvailable === false}
              onClick={() => void approve(item, true)}
            >
              {t.manualUpload}
            </button>
          )}
          {!serverOnly && !invalidFormat && canManageMedia && item.uploadChannel !== 'STAFF_FILE' &&
            (!automaticAttach ||
              ['UPLOAD_FAILED', 'RETRY_REQUIRED'].includes(status)) && (
              <button
                type="button"
                className="odm-btn odm-btn-p"
                disabled={
                  isBusy || !canApprove || item.localAvailable === false
                }
                onClick={() => void approve(item)}
              >
                {busyId === item.localMediaId
                  ? t.uploadingNow
                  : ['UPLOAD_FAILED', 'RETRY_REQUIRED'].includes(status)
                    ? t.retryUpload
                    : t.approveUpload}
              </button>
            )}
          {!serverOnly && item.mediaType === 'IMAGE' &&
            sources.images.length > 0 && (
              <button
                type="button"
                className="odm-btn"
                aria-label={t.openMediaPreview(item.fileName)}
                onClick={() => (onOpenPreview ?? setPreview)?.(item)}
              >
                <span aria-hidden="true">{t.viewShort}</span>
                <span className="upload-media-sr">{t.enlargePreview}</span>
              </button>
            )}
          {(canMove || (!serverOnly && canManageMedia && item.uploadChannel !== 'STAFF_FILE')) && (
            <details className="upload-media-more">
              <summary aria-label={t.moreActions} title={t.moreActions}>
                ⋮
              </summary>
              <div className="upload-media-menu">
            {canMove && transferContext && item.backendMediaId && monitoring.data?.checklist.executions
              .filter(row => row.evidence?.some(link => link.mediaId === item.backendMediaId))
              .map(source => <EvidenceTransferControl key={source.id} {...transferContext}
                source={source} rows={monitoring.data!.checklist.executions} mediaId={item.backendMediaId!}
                fileName={item.fileName} mediaType={item.mediaType} disabled={isBusy} />)}

                {!serverOnly && !invalidFormat && canManageMedia && item.uploadChannel !== 'STAFF_FILE' && <button
                  type="button"
                  className="odm-btn"
                  disabled={isBusy || !canDiscard}
                  onClick={() => void discard(item)}
                >
                  {successfullyUploadedStatuses.has(status)
                    ? t.deleteLocal
                    : t.discard}
                </button>}
              </div>
            </details>
          )}
        </div>
        {showChecklistAttachment && status !== 'REJECTED' &&
          monitoring.data?.permissions.canAttachChecklistEvidence === true &&
          !monitoring.loading &&
          !monitoring.error && (
            <>
            <MediaChecklistAttachment
              fileName={item.fileName}
              mediaId={item.backendMediaId}
              mediaType={item.mediaType}
              requireStarted={requireStartedChecklist}
              executions={monitoring.data.checklist.executions}
              selectedIds={selectedTargets[item.localMediaId] ?? []}
              disabled={isBusy || monitoring.loading}
              autoUpload={automaticAttach}
              onDetach={
                detachTarget && item.backendMediaId
                  ? (executionId) =>
                      detachTarget(executionId, item.backendMediaId!)
                  : undefined
              }
              onSave={async (ids) => {
                setSelectedTargets((previous) => ({
                  ...previous,
                  [item.localMediaId]: ids,
                }))
                if (attachTargets) {
                  await attachTargets(item, ids)
                }
                return true
              }}
            />
            </>
          )}
        {attachFailures[item.localMediaId] && (
          <p role="alert" className="upload-media-notice is-danger">
            {t.attachFailure(mediaFeedback(attachFailures[item.localMediaId], lang))}
          </p>
        )}
        {canManageMedia && !invalidFormat &&
          item.manualTaskId &&
          ['MANUAL_UPLOAD_REQUIRED', 'UPLOAD_PENDING'].includes(status) && (
            <PcBackupPicker
              contentType={item.contentType}
              disabled={isBusy}
              onSelect={(file) => void uploadPc(item, file)}
            />
          )}
      </div>
    </article>
  )
}

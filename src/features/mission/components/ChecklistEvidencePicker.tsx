import { PictureOutlined, SearchOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { ImagePreview } from '../../../shared/components/media/ImagePreview'
import { evidenceQueueFeedback } from '../../media/i18n/evidenceQueueFeedback'
import { MediaInspectionAction } from '../../media/components/MediaInspectionAction'
import { evidenceCandidatePage } from '../lib/evidenceCandidatePage'
import { VideoPoster } from '../../../shared/components/media/VideoThumbnail'
import { useEffect, useRef, useState } from 'react'
import { Button, Checkbox, Input, Modal, Select, Space, Spin } from 'antd'
import { useI18n } from '../../../shared/i18n'
import { checklistEvidenceApi } from '../api/checklistEvidenceApi'
import type { EvidenceCandidate, EvidenceCandidateLoader, EvidenceCandidatePage } from '../types/checklistExecution'
import { checklistEvidencePickerMessages } from './ChecklistEvidencePicker.messages'
import './ChecklistEvidencePanel.css'

export function ChecklistEvidencePicker({
  missionId,
  open,
  requiredType,
  executionId,
  executions,
  alreadyAttached = [],
  loadCandidates,
  onClose,
  onSelect,
  allowManualBackup = false,
  disabled = false,
}: {
  missionId: string
  open: boolean
  requiredType?: string
  executionId?: string
  executions?: ReadonlyArray<{ id: string; content: string; objectName?: string | null }>
  alreadyAttached?: string[]
  loadCandidates?: EvidenceCandidateLoader
  onClose: () => void
  onSelect: (items: EvidenceCandidate[]) => Promise<void>
  allowManualBackup?: boolean
  disabled?: boolean
}) {
  const { t, lang } = useI18n(checklistEvidencePickerMessages)
  const target = executions?.find(row => row.id === executionId)?.content
  const [page, setPage] = useState(0)
  const [items, setItems] = useState<EvidenceCandidate[]>([])
  const [selected, setSelected] = useState<Record<string, EvidenceCandidate>>(
    {},
  )
  const [search, setSearch] = useState('')
  const [type, setType] = useState('ALL')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [attachmentCode, setAttachmentCode] = useState<string | undefined>()
  const [error, setError] = useState<'load' | 'attach' | null>(null)
  const [unavailableSources, setUnavailableSources] = useState<EvidenceCandidatePage['unavailableSources']>([])
  const [hasMore, setHasMore] = useState(false)
  const [revision, setRevision] = useState(0)
  const loader = useRef(loadCandidates)
  loader.current = loadCandidates
  useEffect(() => {
    setSelected({})
    setPage(0)
    setOnlyAvailable(false)
  }, [missionId])
  useEffect(() => {
    if (!open) return
    let current = true
    const abort = new AbortController()
    setLoading(true)
    setItems([])
    setUnavailableSources([])
    setHasMore(false)
    setError(null)
    setAttachmentCode(undefined)
    const request = loader.current
      ? loader.current(page, abort.signal)
      : checklistEvidenceApi.candidates(missionId, page, abort.signal)
    void request
      .then((data) => {
        if (current) {
          const loaded = evidenceCandidatePage(data)
          setItems(loaded.items)
          setUnavailableSources(loaded.unavailableSources)
          setHasMore(loaded.hasMore)
        }
      })
      .catch(() => {
        if (current) {
          setItems([])
          setSelected({})
          setError('load')
        }
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
      abort.abort()
    }
  }, [open, page, missionId, revision])
  const eligible = (item: EvidenceCandidate) =>
    item.attachable &&
    (item.mediaId.startsWith('local:') ||
      ['VALIDATING', 'PENDING_MANAGER_APPROVAL', 'AVAILABLE'].includes(
        item.status ?? '',
      ) ||
      (allowManualBackup && item.status === 'MANUAL_UPLOAD_REQUIRED')) &&
    !alreadyAttached.includes(item.mediaId) &&
    !item.alreadyAttachedExecutionIds?.length &&
    (requiredType === 'IMAGE'
      ? item.mediaType === 'IMAGE'
      : requiredType === 'VIDEO'
        ? item.mediaType === 'VIDEO'
        : true)
  const filtered = items
    .filter(
      (item) =>
        (type === 'ALL' || item.mediaType === type) &&
        (!onlyAvailable || eligible(item)) &&
        item.fileName.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    )
    .sort((a, b) => Number(eligible(b)) - Number(eligible(a)))
  const availableCount = items.filter(
    (item) => (type === 'ALL' || item.mediaType === type) && eligible(item),
  ).length
  async function add() {
    if (disabled || busy || loading) return
    setBusy(true)
    setError(null)
    setAttachmentCode(undefined)
    try {
      await onSelect(Object.values(selected))
      setSelected({})
      onClose()
    } catch (cause) {
      setAttachmentCode(cause && typeof cause === 'object' && 'code' in cause ? String(cause.code) : undefined)
      setError('attach')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      className="checklist-evidence-picker-modal"
      centered
      title={<span className="evidence-picker-title"><PictureOutlined />{t.pick}</span>}
      onCancel={() => {
        if (!busy) onClose()
      }}
      closable={!busy}
      keyboard={!busy}
      maskClosable={!busy}
      width={880}
      footer={
        <Space>
          <Button disabled={busy} onClick={onClose}>
            {t.cancel}
          </Button>
          <Button
            type="primary"
            disabled={disabled || !Object.keys(selected).length || loading || busy || error === 'load'}
            loading={busy}
            onClick={() => void add()}
          >
            {busy
              ? t.attaching
              : error === 'attach'
                ? t.retry
                : t.selected(Object.keys(selected).length)}
          </Button>
        </Space>
      }
    >
      <p className="evidence-picker-context">
        {target || t.uploadHint}
        {requiredType === 'IMAGE' && <span>{t.imagesOnly}</span>}
        {requiredType === 'VIDEO' && <span>{t.videosOnly}</span>}
      </p>
      <div className="evidence-picker-filters">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          aria-label={t.search}
          placeholder={t.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          aria-label={t.evidence}
          value={type}
          onChange={setType}
          options={[
            { value: 'ALL', label: t.all },
            { value: 'IMAGE', label: t.image },
            { value: 'VIDEO', label: t.video },
          ]}
        />
        <Button
          aria-pressed={onlyAvailable}
          type={onlyAvailable ? 'primary' : 'default'}
          onClick={() => setOnlyAvailable((value) => !value)}
        >
          {t.onlyAvailable(availableCount)}
        </Button>
      </div>
      {error === 'load' && (
        <p role="alert">
          {t.error}{' '}
          <Button onClick={() => setRevision((value) => value + 1)}>
            {t.retry}
          </Button>
        </p>
      )}
      {unavailableSources.length > 0 && (
        <div role="status">
          {unavailableSources.map((source) => (
            <p key={source}>{source === 'uploaded' ? t.uploadedUnavailable : t.localUnavailable}</p>
          ))}
          <Button disabled={loading || busy} onClick={() => setRevision((value) => value + 1)}>{t.retry}</Button>
        </div>
      )}
      {error === 'attach' && <p role="alert">{attachmentCode ? evidenceQueueFeedback(attachmentCode, lang) : t.attachError}</p>}
      {loading ? (
        <Spin tip={t.loading}>
          <div style={{ minHeight: 100 }} />
        </Spin>
      ) : (
        <div className="checklist-evidence-picker">
          {!filtered.length && error !== 'load' && <p>{t.empty}</p>}
          {filtered.map((item) => (
            <div
              key={item.mediaId}
              className={`checklist-evidence-picker-row${!eligible(item) ? ' is-unavailable' : ''}`}
            >
              <div className="checklist-evidence-picker-thumbnail">
                <span className="evidence-picker-type">
                  {item.mediaType === 'VIDEO' ? <VideoCameraOutlined /> : <PictureOutlined />}
                  {item.mediaType === 'VIDEO' ? t.video : t.image}
                </span>
                {item.mediaType === 'IMAGE' && (
                  <EvidenceImagePreview
                    candidate={item}
                    unavailableLabel={t.previewUnavailable}
                  />
                )}
                {item.mediaType === 'VIDEO' && <VideoPoster poster={item.localThumbnailUrl ?? item.thumbnailUrl} fallbackPoster={item.thumbnailUrl} fileName={item.fileName} />}
              </div>
              <Checkbox
                className="evidence-picker-file"
                checked={!!selected[item.mediaId]}
                disabled={disabled || !eligible(item) || busy}
                onChange={(event) =>
                  setSelected((previous) => {
                    const next = { ...previous }
                    if (event.target.checked) next[item.mediaId] = item
                    else delete next[item.mediaId]
                    return next
                  })
                }
                aria-label={item.fileName}
              >
                <span title={item.fileName}>{item.fileName}</span>
              </Checkbox>
              <span className="checklist-evidence-picker-info">
                {Boolean(item.alreadyAttachedExecutionIds?.length) && (
                  <small className="checklist-picker-ownership">
                    <span className="checklist-picker-attached">{t.owned}</span>
                    {executions?.filter(row => item.alreadyAttachedExecutionIds.includes(row.id)).map(row => {
                      const label = row.objectName ? `${row.objectName} · ${row.content}` : row.content
                      return (
                        <span key={row.id} className="checklist-picker-owner" title={label}>
                          {label}
                        </span>
                      )
                    })}
                  </small>
                )}
              </span>
              <MediaInspectionAction className="evidence-picker-inspect" missionId={missionId}
                mediaId={item.mediaId.startsWith('local:') ? undefined : item.mediaId}
                mediaType={item.mediaType} fileName={item.fileName} localUrl={item.localPreviewUrl} />
            </div>
          ))}
        </div>
      )}
      {(page > 0 || hasMore) && <Space className="evidence-picker-pages">
        <Button
          disabled={!page || loading || busy}
          onClick={() => setPage((value) => value - 1)}
        >
          {t.previous}
        </Button>
        <strong>{page + 1}</strong>
        <Button
          disabled={!hasMore || loading || busy}
          onClick={() => setPage((value) => value + 1)}
        >
          {t.more}
        </Button>
      </Space>}
    </Modal>
  )
}

function EvidenceImagePreview({
  candidate,
  unavailableLabel,
}: {
  candidate: EvidenceCandidate
  unavailableLabel: string
}) {
  const sources = [...new Set([candidate.localPreviewUrl, candidate.thumbnailUrl, candidate.previewUrl])]
    .filter((source): source is string => Boolean(source))
  const [failedSources, setFailedSources] = useState<string[]>([])
  const [visible, setVisible] = useState(false)
  const currentSource = sources.find((source) => !failedSources.includes(source))

  if (!currentSource) {
    return (
      <span className="checklist-evidence-picker-image-fallback" role="img" aria-label={unavailableLabel}>
        {unavailableLabel}
      </span>
    )
  }

  return (
    <span>
      <button
        type="button"
        className="shared-image-preview checklist-evidence-picker-image"
        aria-label={candidate.fileName}
        onClick={() => setVisible(true)}
      >
        <img
          src={currentSource}
          alt={candidate.fileName}
          loading="lazy"
          decoding="async"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          onError={() => setFailedSources((failed) => [...failed, currentSource])}
        />
      </button>
      <ImagePreview
        src={currentSource}
        previewSrc={sources.find((source) => !failedSources.includes(source) && source !== candidate.thumbnailUrl) ?? currentSource}
        fileName={candidate.fileName}
        viewerOnly
        visible={visible}
        onVisibleChange={setVisible}
      />
    </span>
  )
}

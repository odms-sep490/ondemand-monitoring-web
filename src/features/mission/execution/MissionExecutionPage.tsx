import {
  CheckCircleFilled, ClockCircleOutlined, DownOutlined, EnvironmentOutlined,
  ExclamationCircleFilled, FileOutlined, InfoCircleFilled, OrderedListOutlined,
  PictureOutlined, SafetyCertificateOutlined, VideoCameraOutlined,
} from '@ant-design/icons'
import { Alert, Button, Image, Spin, Tag, theme } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { useApiQuery } from '../../../shared/hooks/useApiQuery'
import { apiRequest } from '../../../shared/api/httpClient'
import { defineMessages, useI18n } from '../../../shared/i18n'
import { LoadingState } from '../../../shared/components/odm/StateView'
import { operatorHref } from '../../drone-operator/routes'
import { markActiveMissionFlowStep, toOperatorMission, type BackendMission } from '../../drone-operator/api/liveMission'
import { finishMissionFlight } from '../../drone-operator/pages/Flight/finishMissionFlight'
import { UploadMediaPage } from '../../drone-operator/pages/UploadMedia'
import { MissionMapCard } from '../../drone-operator/pages/MissionDetail/components/MissionMapCard'
import { checklistExecutionApi } from '../api/checklistExecutionApi'
import { missionApi } from '../api/missionApi'
import { groupChecklistsByObject } from '../lib/checklistGrouping'
import { MediaInspectionAction } from '../../media/components/MediaInspectionAction'
import { ImagePreview } from '../../../shared/components/media/ImagePreview'
import { ExecutionSteps } from './ExecutionSteps'
import './MissionExecutionPage.css'

const messages = defineMessages({
  vi: {
    attached: 'Bằng chứng đã gắn', emptyEvidence: 'Chưa gắn bằng chứng',
    viewVideo: 'Xem video', original: 'Xem ảnh gốc',
    start: 'Bắt đầu', startAll: 'Bắt đầu tất cả', pending: 'Chưa thực hiện', active: 'Đang thực hiện',
    unable: 'Không thể thực hiện', startError: 'Chưa thể bắt đầu một số mục. Hãy kiểm tra lại trạng thái và thử lại.',
    title: 'Thực hiện hạng mục giám sát', back: 'Chi tiết nhiệm vụ', overview: 'Xem yêu cầu',
    media: 'Tải ảnh/video', evidence: 'Gắn bằng chứng', submit: 'Kiểm tra kết quả',
    steps: 'Các bước thực hiện', inputs: 'Kiểm tra trước khi thực hiện', outputs: 'Cần nộp',
    customerRequest: 'Yêu cầu của khách hàng',
    customerMethod: 'Mô tả thực hiện & góc chụp',
    customerAngles: 'Góc chụp',
    customerFocusLocation: 'Vị trí cần chú ý',
    customerVideoRequirement: 'Thời lượng video yêu cầu',
    customerAcceptance: 'Tiêu chí nghiệm thu',
    videoDurationBadge: (seconds: number) => `· ${seconds}s/video`,
    videoDurationText: (count: number, seconds: number) => `${count} video × ${seconds} giây/video`,
    objectDescription: 'Mô tả đối tượng',
    objectHeight: (meters: number) => `Chiều cao ước tính: ${meters} m`,
    objectReferences: (count: number) => `Ảnh tham khảo (${count})`,
    referencePhotoLabel: (index: number) => `Ảnh tham khảo ${index}`,
    managerGuideTitle: 'Hướng dẫn của Quản lý', managerGuidance: 'Lưu ý thực hiện',
    hasManagerGuide: 'Có hướng dẫn của Quản lý',
    generalItems: 'Hạng mục chung',
    itemCount: (count: number) => `${count} hạng mục`,
    startObject: (count: number) => `Bắt đầu đối tượng (${count})`,
    mapTitle: 'Bản đồ vị trí đối tượng',
    viewOnMap: 'Xem trên bản đồ',
    expandGroup: 'Mở rộng đối tượng',
    collapseGroup: 'Thu gọn đối tượng',
    previous: 'Quay lại', finish: 'Hoàn thành bay', reload: 'Làm mới',
    completed: 'Đã thực hiện', missing: 'Chưa hoàn tất', images: 'ảnh', videos: 'video', files: 'tệp',
    blocked: 'Hoàn thành từng mục và gắn đủ bằng chứng riêng biệt đã xác thực trước khi kết thúc.',
    blockedTitle: 'Chưa thể hoàn thành bay',
    blockedProgress: (done: number, total: number) => `Đã xong ${done}/${total} hạng mục`,
    missingMediaSummary: (images: number, videos: number, files: number) => {
      const parts: string[] = []
      if (images > 0) parts.push(`thiếu ${images} ảnh`)
      if (videos > 0) parts.push(`thiếu ${videos} video`)
      if (!parts.length && files > 0) parts.push(`thiếu ${files} tệp`)
      return parts.join(', ')
    },
    goAttachEvidence: 'Đi tới Gắn bằng chứng',
    readyForPilotTitle: 'Đã sẵn sàng hoàn thành bay',
    pilot: 'Phi công được phân công sẽ xác nhận hoàn thành bay.',
    closed: 'Nhiệm vụ không ở giai đoạn thu thập bằng chứng. Quay lại chi tiết nhiệm vụ để xem bước tiếp theo.',
    failure: 'Không thể cập nhật nhiệm vụ. Hãy kiểm tra lại trước khi thử tiếp.',
    post: 'Kiểm tra sau bay', retry: 'Đã ghi nhận kết thúc bay. Tiếp tục kiểm tra sau bay.',
    hint: 'Chỉ những tệp đã xác thực mới có thể gắn vào hạng mục.',
  },
  en: {
    attached: 'Attached evidence', emptyEvidence: 'No evidence attached',
    viewVideo: 'Play video', original: 'View original image',
    start: 'Start', startAll: 'Start all', pending: 'Not started', active: 'In progress',
    unable: 'Unable to perform', startError: 'Some items could not be started. Review their status and try again.',
    title: 'Execute monitoring items', back: 'Mission details', overview: 'Requirements',
    media: 'Upload files', evidence: 'Attach evidence', submit: 'Review results',
    steps: 'Instructions', inputs: 'Before you start', outputs: 'Deliverables',
    customerRequest: 'Customer request',
    customerMethod: 'Instructions & camera angles',
    customerAngles: 'Camera angles',
    customerFocusLocation: 'Focus location',
    customerVideoRequirement: 'Video duration',
    customerAcceptance: 'Acceptance criteria',
    videoDurationBadge: (seconds: number) => `· ${seconds}s/video`,
    videoDurationText: (count: number, seconds: number) => `${count} video(s) × ${seconds}s/video`,
    objectDescription: 'Object description',
    objectHeight: (meters: number) => `Est. height: ${meters} m`,
    objectReferences: (count: number) => `Reference photos (${count})`,
    referencePhotoLabel: (index: number) => `Reference photo ${index}`,
    managerGuideTitle: 'Manager instructions', managerGuidance: 'Execution notes',
    hasManagerGuide: 'Manager guidance',
    generalItems: 'General items',
    itemCount: (count: number) => `${count} items`,
    startObject: (count: number) => `Start object (${count})`,
    mapTitle: 'Object location map',
    viewOnMap: 'View on map',
    expandGroup: 'Expand object',
    collapseGroup: 'Collapse object',
    previous: 'Back', finish: 'Finish flight', reload: 'Refresh',
    completed: 'Completed', missing: 'Incomplete', images: 'images', videos: 'videos', files: 'files',
    blocked: 'Complete each item and attach enough distinct validated files before finishing.',
    blockedTitle: 'Not ready to finish flight',
    blockedProgress: (done: number, total: number) => `${done}/${total} items ready`,
    missingMediaSummary: (images: number, videos: number, files: number) => {
      const parts: string[] = []
      if (images > 0) parts.push(`missing ${images} image(s)`)
      if (videos > 0) parts.push(`missing ${videos} video(s)`)
      if (!parts.length && files > 0) parts.push(`missing ${files} file(s)`)
      return parts.join(', ')
    },
    goAttachEvidence: 'Go to Attach evidence',
    readyForPilotTitle: 'Ready to finish flight',
    pilot: 'The assigned pilot must finish the flight.',
    closed: 'Evidence collection is closed. Return to mission details for the next step.',
    failure: 'Unable to update the mission. Check its status before retrying.',
    post: 'Postflight check', retry: 'Flight end recorded. Continue to postflight checks.',
    hint: 'Choose photos and videos saved on your computer. Wait for validation before attaching them.',
  },
})

const order = ['overview', 'media', 'evidence', 'submit'] as const
type Step = typeof order[number]

function ObjectReferencePhoto({ path, label }: { path: string; label: string }) {
  const [src, setSrc] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    let objectUrl = ''
    apiRequest<Blob>(path, { responseType: 'blob', signal: ctrl.signal })
      .then(blob => {
        if (!ctrl.signal.aborted) {
          objectUrl = URL.createObjectURL(blob)
          setSrc(objectUrl)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setSrc('error')
      })
    return () => {
      ctrl.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path, retry])
  if (src === 'error') {
    return (
      <Button size="small" onClick={() => setRetry(prev => prev + 1)}>
        ↻ {label}
      </Button>
    )
  }
  return src ? (
    <Image
      src={src}
      alt={label}
      width={72}
      height={54}
      className="execution-object-ref-thumb"
    />
  ) : (
    <span className="execution-object-ref-loading">
      <Spin size="small" />
    </span>
  )
}

export function MissionExecutionPage({ missionId, initialStep = 'overview' }: {
  missionId: string; initialStep?: Step
}) {
  const { t } = useI18n(messages)
  const { token } = theme.useToken()
  const [expandedEvidence, setExpandedEvidence] = useState<string | null>(null)
  const [step, setStep] = useState<Step>(initialStep)
  const [mapOpen, setMapOpen] = useState(initialStep === 'overview')
  const [mapFocus, setMapFocus] = useState<{ objectId?: string; nonce: number } | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})
  const mapSectionRef = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const locked = useRef(false)
  const query = useApiQuery(async signal => {
    const [mission, permissions, checklist] = await Promise.all([
      missionApi.getMissionById(missionId, signal),
      missionApi.getPermissions(missionId),
      checklistExecutionApi.getMissionChecklistExecutions(missionId, signal),
    ])
    if (mission.id !== missionId || checklist.missionId !== missionId) throw new Error('Mission mismatch')
    return { mission: mission as unknown as BackendMission, permissions, checklist }
  }, [missionId])
  const { mission, permissions, checklist } = query.data ?? {}
  const disabled = saving || busy
  const index = order.indexOf(step)
  const rows = checklist?.executions ?? []
  const { groups: objectGroups, hasObjectGroups } = groupChecklistsByObject(rows)
  const rowNumberById = new Map(rows.map((row, idx) => [row.id, idx + 1]))
  const ready = !!rows.length && checklist?.readyForSubmission && checklist.evidenceQuantity?.ready !== false
  const operatorMission = mission ? toOperatorMission(mission) : null
  const monitoringObjects = operatorMission?.monitoringObjects ?? []
  const monitoringObjectsById = new Map(monitoringObjects.map(obj => [obj.id, obj]))
  const hasMapLocation = Boolean(
    operatorMission &&
      (monitoringObjects.length > 0 ||
        (operatorMission.latitude != null && operatorMission.longitude != null) ||
        operatorMission.coverageArea),
  )
  const device = mission?.deviceAssignments?.find(a => a.deviceRole === 'MAIN')
  const returning = device?.status === 'RETURNING'
  const ended = !!(mission?.actualEndAt || mission?.completedAt || device?.status === 'COMPLETED')
  const postflight = !ended && (returning || device?.status === 'POSTFLIGHT_CHECKING')
  const open = mission?.status === 'IN_PROGRESS' && !ended && !postflight && !mission.failureRequestedAt &&
    (permissions?.canUploadMedia || permissions?.canExecuteMonitoringChecklist || permissions?.canControlFlight)
  const [startFailed, setStartFailed] = useState(false)
  const pending = rows.filter(row => !row.fulfilledByMissionId && row.executionStatus === 'PENDING')
  const canStart = open && step === 'overview' && permissions?.canExecuteMonitoringChecklist
  const startDisabled = disabled || query.loading || !!query.error
  function toggleGroup(groupKey: string) {
    setCollapsedGroups(prev => ({ ...prev, [groupKey]: !prev[groupKey] }))
  }
  function focusObjectOnMap(objectId?: string) {
    setMapOpen(true)
    setMapFocus(prev => ({ objectId, nonce: (prev?.nonce ?? 0) + 1 }))
    mapSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }
  async function start(items: typeof rows) {
    if (!canStart || locked.current || startDisabled) return
    locked.current = true
    setSaving(true)
    setStartFailed(false)
    try {
      for (const item of items) {
        await checklistExecutionApi.updateMissionChecklistExecution(missionId, item.id, {
          expectedVersion: item.version, executionStatus: 'IN_PROGRESS',
          assessmentStatus: item.assessmentStatus, observation: null, unableToVerifyReason: null,
        })
      }
    } catch {
      setStartFailed(true)
    } finally {
      query.reload()
      locked.current = false
      setSaving(false)
    }
  }
  function go(next: Step) {
    if (disabled || !next) return
    setStartFailed(false)
    setExpandedEvidence(null)
    setStep(next)
    setMapOpen(next === 'overview')
    setFailed(false)
    query.reload()
  }
  async function finish() {
    if (locked.current || disabled || query.loading || query.error || !permissions?.canControlFlight) return
    locked.current = true
    setSaving(true)
    try {
      if (returning) await missionApi.startPostflight(missionId)
      else await finishMissionFlight(missionId)
      markActiveMissionFlowStep(missionId, 5)
      window.location.hash = operatorHref({ screen: 'postflight', missionId })
    } catch {
      setFailed(true)
      query.reload()
    } finally {
      locked.current = false
      setSaving(false)
    }
  }

  function renderExecutionRow(row: (typeof rows)[number]) {
    const rowNumber = rowNumberById.get(row.id) ?? 1
    const done = row.executionStatus === 'COMPLETED' && row.evidenceRequirementSatisfied
    const { executionSteps, inputRequirements, expectedOutputs } = row
    const customerDesc = row.customerRequestDescription?.trim() || ''
    const customerOutputs = (row.customerExpectedOutputs ?? [])
      .map(value => value.trim())
      .filter(value => value.length > 0 && value !== customerDesc)
    const customerAngles = row.customerAngles?.trim() || ''
    const showAngles = Boolean(
      customerAngles && !customerDesc.toLowerCase().includes(customerAngles.toLowerCase()),
    )
    const customerFocusLocation = row.customerFocusLocation?.trim() || ''
    const videoSeconds =
      (row.minimumVideoCount ?? 0) > 0 && (row.requestedVideoDurationSeconds ?? 0) > 0
        ? row.requestedVideoDurationSeconds!
        : null
    const managerDesc =
      row.description?.trim() && row.description.trim() !== customerDesc
        ? row.description.trim()
        : ''
    const distinctOutputs = (expectedOutputs ?? [])
      .map(value => value.trim())
      .filter(
        value =>
          value.length > 0 &&
          value !== managerDesc &&
          !customerOutputs.includes(value),
      )
    const hasCustomerReq = Boolean(
      customerDesc ||
        customerOutputs.length ||
        showAngles ||
        customerFocusLocation ||
        videoSeconds,
    )
    const hasManagerGuide = Boolean(
      managerDesc || executionSteps?.length || inputRequirements?.length || distinctOutputs.length,
    )
    const expandable = step === 'overview' && (hasCustomerReq || hasManagerGuide)
    const previewDesc = customerDesc || managerDesc
    const review = step === 'submit' && Boolean(row.evidence?.length || row.unableToVerifyReason)
    const expanded = review && expandedEvidence === row.id
    const summary = (
      <span className="execution-row__summary">
        <span className="execution-row__number">{String(rowNumber).padStart(2, '0')}</span>
        <span className="execution-row__content">
          <span className="execution-row__title-line">
            <strong style={{ fontSize: token.fontSizeLG }}>{row.content}</strong>
            {step === 'overview' && hasManagerGuide && (
              <Tag color="blue">{t.hasManagerGuide}</Tag>
            )}
          </span>
          {step === 'overview' && previewDesc && (
            <span className="execution-row__preview">{previewDesc}</span>
          )}
        </span>
        <span className="execution-row__counts">
          {!!row.minimumImageCount && (
            <span
              className={`execution-media-chip${(row.eligibleImageCount ?? 0) >= row.minimumImageCount ? ' is-met' : ''}`}
            >
              <PictureOutlined aria-hidden="true" />
              <strong>
                {row.eligibleImageCount ?? 0}/{row.minimumImageCount}
              </strong>
              <span>{t.images}</span>
            </span>
          )}
          {!!row.minimumVideoCount && (
            <span
              className={`execution-media-chip${(row.eligibleVideoCount ?? 0) >= row.minimumVideoCount ? ' is-met' : ''}`}
            >
              <VideoCameraOutlined aria-hidden="true" />
              <strong>
                {row.eligibleVideoCount ?? 0}/{row.minimumVideoCount}
              </strong>
              <span>
                {t.videos}
                {videoSeconds ? ` ${t.videoDurationBadge(videoSeconds)}` : ''}
              </span>
            </span>
          )}
          {!row.minimumImageCount && !row.minimumVideoCount && (
            <span
              className={`execution-media-chip${(row.minimumEvidenceCount ?? 0) > 0 && (row.eligibleEvidenceCount ?? 0) >= (row.minimumEvidenceCount ?? 0) ? ' is-met' : ''}`}
            >
              <FileOutlined aria-hidden="true" />
              <strong>
                {row.eligibleEvidenceCount ?? 0}/{row.minimumEvidenceCount ?? 0}
              </strong>
              <span>{t.files}</span>
            </span>
          )}
          <Tag color={done ? 'success' : 'warning'} icon={done ? <CheckCircleFilled /> : <ClockCircleOutlined />}>
            {done ? t.completed : row.executionStatus === 'PENDING' ? t.pending
              : row.executionStatus === 'UNABLE_TO_VERIFY' ? t.unable
              : row.executionStatus === 'IN_PROGRESS' ? t.active : t.missing}
          </Tag>
        </span>
        {(expandable || review) && <DownOutlined className="execution-row__toggle" />}
      </span>
    )

    return (
      <article key={row.id} className="execution-row">
        {expandable ? (
          <details open={rows.length <= 8 || rowNumber === 1}>
            <summary>{summary}</summary>
            <div className="execution-row__guide">
              {hasCustomerReq && (
                <section className="execution-row__customer">
                  <h3>{t.customerRequest}</h3>
                  {customerDesc && (
                    <div className="execution-row__customer-field">
                      <span className="execution-row__customer-label">{t.customerMethod}</span>
                      <p>{customerDesc}</p>
                    </div>
                  )}
                  {showAngles && (
                    <div className="execution-row__customer-field">
                      <span className="execution-row__customer-label">{t.customerAngles}</span>
                      <p>{customerAngles}</p>
                    </div>
                  )}
                  {customerFocusLocation && (
                    <div className="execution-row__customer-field">
                      <span className="execution-row__customer-label">
                        <EnvironmentOutlined aria-hidden="true" /> {t.customerFocusLocation}
                      </span>
                      <p>{customerFocusLocation}</p>
                    </div>
                  )}
                  {videoSeconds && (
                    <div className="execution-row__customer-field">
                      <span className="execution-row__customer-label">
                        <VideoCameraOutlined aria-hidden="true" /> {t.customerVideoRequirement}
                      </span>
                      <p>{t.videoDurationText(row.minimumVideoCount ?? 1, videoSeconds)}</p>
                    </div>
                  )}
                  {customerOutputs.length > 0 && (
                    <div className="execution-row__customer-outputs">
                      <strong>{t.customerAcceptance}</strong>
                      <ul>{customerOutputs.map((value, i) => <li key={i}>{value}</li>)}</ul>
                    </div>
                  )}
                </section>
              )}
              {hasManagerGuide && (
                <section className="execution-row__manager">
                  <h3><OrderedListOutlined />{t.managerGuideTitle}</h3>
                  {managerDesc && <p className="execution-row__manager-note">{managerDesc}</p>}
                  <div className="execution-row__manager-body">
                    {!!executionSteps?.length && (
                      <section className="execution-row__steps">
                        <h4>{t.steps}</h4>
                        <ol>
                          {executionSteps.map((value, i) => (
                            <li key={i}><span aria-hidden="true">{i + 1}</span>{value}</li>
                          ))}
                        </ol>
                      </section>
                    )}
                    {!!(distinctOutputs.length || inputRequirements?.length) && (
                      <div className="execution-row__requirements">
                        {!!distinctOutputs.length && (
                          <section className="execution-row__outputs">
                            <h4><FileOutlined />{t.outputs}</h4>
                            <ul>{distinctOutputs.map((value, i) => <li key={i}>{value}</li>)}</ul>
                          </section>
                        )}
                        {!!inputRequirements?.length && (
                          <details open className="execution-row__checks">
                            <summary>
                              <SafetyCertificateOutlined />{t.inputs}<DownOutlined className="execution-row__toggle" />
                            </summary>
                            <ul>{inputRequirements.map((value, i) => <li key={i}>{value}</li>)}</ul>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          </details>
        ) : review ? (
          <button type="button" className="execution-review-toggle" aria-expanded={expanded}
            onClick={() => setExpandedEvidence(expanded ? null : row.id)}>
            {summary}
          </button>
        ) : summary}
        {step === 'submit' && !review && !row.fulfilledByMissionId && (
          <div className="execution-evidence is-empty">{t.emptyEvidence}</div>
        )}
        {expanded && (
          <div className="execution-evidence">
            {row.unableToVerifyReason && <p>{row.unableToVerifyReason}</p>}
            {row.evidence?.length ? (
              <ul aria-label={`${t.attached} · ${row.content}`}>
                {row.evidence.map(link => {
                  const video = link.mediaType === 'VIDEO'
                  const image = link.thumbnailUrl || link.previewUrl
                  const readyForViewing = Boolean(link.validatedAt &&
                    ['AVAILABLE', 'PENDING_MANAGER_APPROVAL', 'REJECTED'].includes(link.mediaStatus ?? ''))
                  return (
                    <li key={link.evidenceId}>
                      {image && !video && (
                        <ImagePreview src={image} previewSrc={link.previewUrl || image}
                          fileName={link.fileName} mediaId={link.mediaId} />
                      )}
                      <MediaInspectionAction compact missionId={missionId} mediaId={link.mediaId}
                        mediaType={link.mediaType} fileName={link.fileName} originalReady={readyForViewing}
                        thumbnail={video ? { poster: link.thumbnailUrl } : undefined}
                        buttonLabel={video ? `${t.viewVideo} · ${link.fileName}` : t.original} />
                      <span title={link.fileName}>{link.fileName}</span>
                    </li>
                  )
                })}
              </ul>
            ) : !row.fulfilledByMissionId && <span>{t.emptyEvidence}</span>}
          </div>
        )}
        {canStart && pending.includes(row) && (
          <div style={{ padding: '0 16px 14px', textAlign: 'end' }}>
            <Button disabled={startDisabled} onClick={() => start([row])}>{t.start}</Button>
          </div>
        )}
      </article>
    )
  }

  return <div className="mission-correction-workspace mission-execution"
    style={{ fontFamily: token.fontFamily, fontSize: token.fontSize, lineHeight: token.lineHeight }}>
    <header className="mcw-header">
      <div>
        <a href={operatorHref({ screen: 'missionDetail', missionId })}>← {t.back}</a>
        <h1>{t.title} <span className="execution-code">{mission?.missionCode}</span></h1>
      </div>
      <Button disabled={disabled} loading={query.loading} onClick={query.reload}>{t.reload}</Button>
    </header>
    {(failed || !!query.error) && <Alert type="error" showIcon message={t.failure} />}
    {!query.data ? (query.loading && <LoadingState />) : postflight ? (
      <section className="mcw-section mcw-actions">
        <strong>{t.retry}</strong>
        {returning && permissions?.canControlFlight
          ? <Button type="primary" loading={saving} onClick={finish}>{t.post}</Button>
          : <Button href={operatorHref({ screen: 'postflight', missionId })}>{t.post}</Button>}
      </section>
    ) : !open ? <Alert type="info" showIcon message={t.closed} /> : <>
      <ExecutionSteps title={t.title} steps={order.map(id => ({ id, label: t[id] }))}
        current={step} disabled={() => disabled} onChange={go} />
      {hasMapLocation && operatorMission && (
        <div ref={mapSectionRef} className="execution-map-wrap">
          <MissionMapCard
            mission={operatorMission}
            title={t.mapTitle}
            locationSubtitle={operatorMission.location}
            focusRequest={mapFocus}
            compact
            collapsible
            open={mapOpen}
            onToggleOpen={() => setMapOpen(prev => !prev)}
          />
        </div>
      )}
      <section className="mcw-section">
        <div className="mcw-actions">
          <h2 style={{ fontSize: token.fontSizeXL, margin: 0 }}>{t[step]}</h2>
          {canStart && pending.length > 1 && <Button type="primary" disabled={startDisabled}
            onClick={() => start(pending)}>{t.startAll} ({pending.length})</Button>}
        </div>
        {startFailed && <Alert showIcon type="error" message={t.startError} />}
        {step === 'media' && <p>{t.hint}</p>}
        {step === 'media' || step === 'evidence' ? (
          <UploadMediaPage embedded missionId={missionId} mode={step === 'media' ? 'media' : 'checklist'}
            correctionStage="evidence" onBusyChange={setBusy} onEvidenceChanged={query.reload} />
        ) : <>
          {hasObjectGroups ? (
            <div className="execution-object-groups">
              {objectGroups.map(group => {
                const matchingObject = group.objectId
                  ? monitoringObjectsById.get(group.objectId)
                  : undefined
                const mediaSummary = matchingObject
                  ? [
                      matchingObject.imageCount > 0 ? `${matchingObject.imageCount} ${t.images}` : '',
                      matchingObject.videoCount > 0 ? `${matchingObject.videoCount} ${t.videos}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : ''
                const isCollapsed = Boolean(collapsedGroups[group.key])
                const groupPending = group.rows.filter(
                  r => !r.fulfilledByMissionId && r.executionStatus === 'PENDING',
                )
                const doneCount = group.rows.filter(
                  r => r.executionStatus === 'COMPLETED' && r.evidenceRequirementSatisfied,
                ).length
                return (
                  <section
                    key={group.key}
                    className={`execution-object-group${isCollapsed ? ' is-collapsed' : ''}`}
                  >
                    <header className="execution-object-group__head">
                      <button
                        type="button"
                        className="execution-object-group__trigger"
                        aria-expanded={!isCollapsed}
                        onClick={() => toggleGroup(group.key)}
                      >
                        <span className="execution-object-group__icon" aria-hidden="true">
                          <EnvironmentOutlined />
                        </span>
                        <span className="execution-object-group__info">
                          <strong>{group.label || t.generalItems}</strong>
                          <span className="execution-object-group__meta">
                            <span>{t.itemCount(group.rows.length)}</span>
                            {mediaSummary ? <span>· {mediaSummary}</span> : null}
                            <span className={`execution-object-group__progress${doneCount === group.rows.length ? ' is-done' : ''}`}>
                              · {doneCount}/{group.rows.length} {t.completed.toLocaleLowerCase()}
                            </span>
                          </span>
                        </span>
                      </button>
                      <div className="execution-object-group__actions">
                        {canStart && groupPending.length > 0 ? (
                          <Button
                            type="primary"
                            size="small"
                            disabled={startDisabled}
                            onClick={() => start(groupPending)}
                          >
                            {t.startObject(groupPending.length)}
                          </Button>
                        ) : null}
                        {hasMapLocation && group.objectId && matchingObject ? (
                          <Button
                            size="small"
                            className="execution-object-group__map-btn"
                            icon={<EnvironmentOutlined aria-hidden="true" />}
                            onClick={() => focusObjectOnMap(group.objectId!)}
                          >
                            {t.viewOnMap}
                          </Button>
                        ) : null}
                        <button
                          type="button"
                          className="execution-object-group__chevron-btn"
                          aria-expanded={!isCollapsed}
                          aria-label={`${isCollapsed ? t.expandGroup : t.collapseGroup}: ${group.label || t.generalItems}`}
                          onClick={() => toggleGroup(group.key)}
                        >
                          <DownOutlined
                            aria-hidden="true"
                            className={`execution-object-group__chevron${!isCollapsed ? ' is-open' : ''}`}
                          />
                        </button>
                      </div>
                    </header>
                    {!isCollapsed && (
                      <>
                        {matchingObject &&
                        (matchingObject.description?.trim() ||
                          (matchingObject.estimatedHeightM ?? 0) > 0 ||
                          (matchingObject.referencePhotoUrls?.length ?? 0) > 0) ? (
                          <div className="execution-object-context">
                            <div className="execution-object-context__info">
                              {(matchingObject.estimatedHeightM ?? 0) > 0 ? (
                                <span className="execution-object-height-pill">
                                  {t.objectHeight(matchingObject.estimatedHeightM!)}
                                </span>
                              ) : null}
                              {matchingObject.description?.trim() ? (
                                <div className="execution-object-context__desc">
                                  <span>{t.objectDescription}:</span>
                                  <p>{matchingObject.description.trim()}</p>
                                </div>
                              ) : null}
                            </div>
                            {(matchingObject.referencePhotoUrls?.length ?? 0) > 0 ? (
                              <div className="execution-object-context__refs">
                                <span className="execution-object-context__refs-label">
                                  <PictureOutlined aria-hidden="true" />{' '}
                                  {t.objectReferences(matchingObject.referencePhotoUrls!.length)}
                                </span>
                                <div className="execution-object-ref-list">
                                  <Image.PreviewGroup>
                                    {matchingObject.referencePhotoUrls!.map((url, idx) => (
                                      <ObjectReferencePhoto
                                        key={url}
                                        path={url}
                                        label={t.referencePhotoLabel(idx + 1)}
                                      />
                                    ))}
                                  </Image.PreviewGroup>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                        <div className="execution-object-group__rows">
                          {group.rows.map(renderExecutionRow)}
                        </div>
                      </>
                    )}
                  </section>
                )
              })}
            </div>
          ) : (
            rows.map(renderExecutionRow)
          )}
          {step === 'submit' && (!ready || !permissions?.canControlFlight) && (() => {
            const doneCount = rows.filter(
              r =>
                Boolean(r.fulfilledByMissionId) ||
                (r.executionStatus === 'COMPLETED' && r.evidenceRequirementSatisfied) ||
                (r.executionStatus === 'UNABLE_TO_VERIFY' && Boolean(r.unableToVerifyReason?.trim())),
            ).length
            const eq = checklist?.evidenceQuantity
            const missingDetail =
              !ready && eq
                ? t.missingMediaSummary(
                    eq.missingImages ?? 0,
                    eq.missingVideos ?? 0,
                    eq.missingFiles ?? 0,
                  )
                : ''
            return (
              <div
                className={`execution-submit-notice ${ready ? 'is-info' : 'is-warning'}`}
                role="status"
              >
                <span className="execution-submit-notice__icon" aria-hidden="true">
                  {ready ? <InfoCircleFilled /> : <ExclamationCircleFilled />}
                </span>
                <div className="execution-submit-notice__body">
                  <strong>
                    {ready
                      ? `${t.readyForPilotTitle} (${doneCount}/${rows.length})`
                      : `${t.blockedProgress(doneCount, rows.length)}${missingDetail ? ` (${missingDetail})` : ''}`}
                  </strong>
                  <span>{ready ? t.pilot : t.blocked}</span>
                </div>
                {!ready && (
                  <Button
                    size="small"
                    disabled={disabled}
                    onClick={() => go('evidence')}
                  >
                    {t.goAttachEvidence}
                  </Button>
                )}
              </div>
            )
          })()}
        </>}
        <footer className="mcw-actions">
          {index > 0 && <Button disabled={disabled} onClick={() => go(order[index - 1])}>{t.previous}</Button>}
          {step === 'submit' ? permissions?.canControlFlight &&
            <Button type="primary" loading={saving} disabled={!ready || disabled || query.loading || !!query.error}
              onClick={finish}>{t.finish}</Button>
            : <Button type="primary" style={{ marginInlineStart: 'auto' }} disabled={disabled} onClick={() => go(order[index + 1])}>{t[order[index + 1]]} →</Button>}
        </footer>
      </section>
    </>}
  </div>
}

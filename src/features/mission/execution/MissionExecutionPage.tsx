import {
  CheckCircleFilled, ClockCircleOutlined, DownOutlined, FileOutlined,
  OrderedListOutlined, PictureOutlined, SafetyCertificateOutlined, VideoCameraOutlined,
} from '@ant-design/icons'
import { Alert, Button, Tag, theme } from 'antd'
import { useRef, useState } from 'react'
import { useApiQuery } from '../../../shared/hooks/useApiQuery'
import { defineMessages, useI18n } from '../../../shared/i18n'
import { LoadingState } from '../../../shared/components/odm/StateView'
import { operatorHref } from '../../drone-operator/routes'
import { markActiveMissionFlowStep, type BackendMission } from '../../drone-operator/api/liveMission'
import { finishMissionFlight } from '../../drone-operator/pages/Flight/finishMissionFlight'
import { UploadMediaPage } from '../../drone-operator/pages/UploadMedia'
import { checklistExecutionApi } from '../api/checklistExecutionApi'
import { missionApi } from '../api/missionApi'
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
    title: 'Thực hiện checklist', back: 'Chi tiết nhiệm vụ', overview: 'Xem yêu cầu',
    media: 'Tải ảnh/video', evidence: 'Gắn bằng chứng', submit: 'Kiểm tra kết quả',
    steps: 'Các bước thực hiện', inputs: 'Kiểm tra trước khi thực hiện', outputs: 'Cần nộp',
    previous: 'Quay lại', finish: 'Hoàn thành bay', reload: 'Làm mới',
    completed: 'Đã thực hiện', missing: 'Chưa hoàn tất', images: 'ảnh', videos: 'video', files: 'tệp',
    blocked: 'Hoàn thành từng mục và gắn đủ bằng chứng riêng biệt đã xác thực trước khi kết thúc.',
    pilot: 'Phi công được phân công sẽ xác nhận hoàn thành bay.',
    closed: 'Nhiệm vụ không ở giai đoạn thu thập bằng chứng. Quay lại chi tiết nhiệm vụ để xem bước tiếp theo.',
    failure: 'Không thể cập nhật nhiệm vụ. Hãy kiểm tra lại trước khi thử tiếp.',
    post: 'Kiểm tra sau bay', retry: 'Đã ghi nhận kết thúc bay. Tiếp tục kiểm tra sau bay.',
    hint: 'Chỉ những tệp đã xác thực mới có thể gắn vào checklist.',
  },
  en: {
    attached: 'Attached evidence', emptyEvidence: 'No evidence attached',
    viewVideo: 'Play video', original: 'View original image',
    start: 'Start', startAll: 'Start all', pending: 'Not started', active: 'In progress',
    unable: 'Unable to perform', startError: 'Some items could not be started. Review their status and try again.',
    title: 'Complete checklist', back: 'Mission details', overview: 'Requirements',
    media: 'Upload files', evidence: 'Attach evidence', submit: 'Review results',
    steps: 'Instructions', inputs: 'Before you start', outputs: 'Deliverables',
    previous: 'Back', finish: 'Finish flight', reload: 'Refresh',
    completed: 'Completed', missing: 'Incomplete', images: 'images', videos: 'videos', files: 'files',
    blocked: 'Complete each item and attach enough distinct validated files before finishing.',
    pilot: 'The assigned pilot must finish the flight.',
    closed: 'Evidence collection is closed. Return to mission details for the next step.',
    failure: 'Unable to update the mission. Check its status before retrying.',
    post: 'Postflight check', retry: 'Flight end recorded. Continue to postflight checks.',
    hint: 'Choose photos and videos saved on your computer. Wait for validation before attaching them.',
  },
})

const order = ['overview', 'media', 'evidence', 'submit'] as const
type Step = typeof order[number]

export function MissionExecutionPage({ missionId, initialStep = 'overview' }: {
  missionId: string; initialStep?: Step
}) {
  const { t } = useI18n(messages)
  const { token } = theme.useToken()
  const [expandedEvidence, setExpandedEvidence] = useState<string | null>(null)
  const [step, setStep] = useState<Step>(initialStep)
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
  const ready = !!rows.length && checklist?.readyForSubmission && checklist.evidenceQuantity?.ready !== false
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
          {rows.map((row, index) => {
            const done = row.executionStatus === 'COMPLETED' && row.evidenceRequirementSatisfied
            const { executionSteps, inputRequirements, expectedOutputs } = row
            const expandable = step === 'overview' && !!(
              executionSteps?.length || inputRequirements?.length || expectedOutputs?.length
            )
            const review = step === 'submit' && Boolean(row.evidence?.length || row.unableToVerifyReason)
            const expanded = review && expandedEvidence === row.id
            const summary = <span className="execution-row__summary">
              <span className="execution-row__number">{String(index + 1).padStart(2, '0')}</span>
              <span className="execution-row__content">
                <strong style={{ fontSize: token.fontSizeLG }}>{row.content}</strong>
                {step === 'overview' && row.description && <span>{row.description}</span>}
              </span>
              <span className="execution-row__counts">
                {!!row.minimumImageCount && <span><PictureOutlined /> {row.eligibleImageCount ?? 0}/{row.minimumImageCount} {t.images}</span>}
                {!!row.minimumVideoCount && <span><VideoCameraOutlined /> {row.eligibleVideoCount ?? 0}/{row.minimumVideoCount} {t.videos}</span>}
                {!row.minimumImageCount && !row.minimumVideoCount &&
                  <span><FileOutlined /> {row.eligibleEvidenceCount ?? 0}/{row.minimumEvidenceCount ?? 0} {t.files}</span>}
                <Tag color={done ? 'success' : 'warning'} icon={done ? <CheckCircleFilled /> : <ClockCircleOutlined />}>
                  {done ? t.completed : row.executionStatus === 'PENDING' ? t.pending
                    : row.executionStatus === 'UNABLE_TO_VERIFY' ? t.unable
                    : row.executionStatus === 'IN_PROGRESS' ? t.active : t.missing}
                </Tag>
              </span>
              {(expandable || review) && <DownOutlined className="execution-row__toggle" />}
            </span>
            return <article key={row.id} className="execution-row">
              {expandable ? <details open={index === 0}>
                <summary>{summary}</summary>
                <div className="execution-row__guide" style={{ fontSize: token.fontSizeLG }}>
                  {!!executionSteps?.length && (
                    <section className="execution-row__steps">
                      <h3><OrderedListOutlined />{t.steps}</h3>
                      <ol>
                        {executionSteps.map((value, i) => (
                          <li key={i}><span aria-hidden="true">{i + 1}</span>{value}</li>
                        ))}
                      </ol>
                    </section>
                  )}
                  {!!(expectedOutputs?.length || inputRequirements?.length) && (
                    <div className="execution-row__requirements">
                      {!!expectedOutputs?.length && (
                        <section className="execution-row__outputs">
                          <h3><FileOutlined />{t.outputs}</h3>
                          <ul>{expectedOutputs.map((value, i) => <li key={i}>{value}</li>)}</ul>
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
              </details> : review ? (
                <button type="button" className="execution-review-toggle" aria-expanded={expanded}
                  onClick={() => setExpandedEvidence(expanded ? null : row.id)}>
                  {summary}
                </button>
              ) : summary}
              {step === 'submit' && !review && !row.fulfilledByMissionId && (
                <div className="execution-evidence">{t.emptyEvidence}</div>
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
              {canStart && pending.includes(row) && <div style={{ padding: '0 16px 14px', textAlign: 'end' }}>
                <Button disabled={startDisabled} onClick={() => start([row])}>{t.start}</Button>
              </div>}
            </article>
          })}
          {step === 'submit' && (!ready || !permissions?.canControlFlight) && (
            <Alert showIcon type={ready ? 'info' : 'warning'} message={ready ? t.pilot : t.blocked} />
          )}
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

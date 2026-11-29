import { useMissionWorkspaceUpdates } from '../realtime/useMissionWorkspaceUpdates'
import { useEffect, useState } from 'react'
import { Alert, Button, Input, Tag } from 'antd'
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckCircleOutlined,
  ReloadOutlined,
  SendOutlined,
  DownOutlined,
} from '@ant-design/icons'
import { useApiQuery } from '../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../shared/i18n'
import { ApiError } from '../../../shared/api/httpClient'
import { useMissionMonitoring } from '../hooks/useMissionMonitoring'
import { UploadMediaPage } from '../../drone-operator/pages/UploadMedia/UploadMediaPage'
import { operatorHref } from '../../drone-operator/routes'
import { inspectionCorrectionApi } from './inspectionCorrectionApi'
import { InspectionCorrectionPanel } from './InspectionCorrectionPanel'
import { CorrectionEvidenceGallery } from './CorrectionEvidenceGallery'
import { evidenceCountLabel } from '../lib/evidenceProgress'
import { inspectionCorrectionMessages } from './inspectionCorrection.messages'
import { missionCorrectionPageMessages } from './MissionCorrectionPage.messages'
import './MissionCorrectionPage.css'

type Step = 'overview' | 'media' | 'evidence' | 'submit'
export function MissionCorrectionPage({ missionId }: { missionId: string }) {
  return <CorrectionWorkspace key={missionId} missionId={missionId} />
}
function CorrectionWorkspace({ missionId }: { missionId: string }) {
  const { t, locale, lang } = useI18n(missionCorrectionPageMessages)
  const { t: correctionText } = useI18n(inspectionCorrectionMessages)
  const query = useApiQuery(
    (signal) => inspectionCorrectionApi.list(missionId, signal),
    [missionId],
  )
  const monitoring = useMissionMonitoring(missionId)
  const [step, setStep] = useState<Step>('overview')
  const [note, setNote] = useState('')
  const [flightReason, setFlightReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [workspaceBusy, setWorkspaceBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const correction =
    query.data?.find((row) => row.status !== 'RESOLVED') ?? query.data?.[0]
  useEffect(() => {
    if (correction?.mode === 'DOSSIER_ADJUSTMENT' && correction.status === 'SUBMITTED'
      && monitoring.data?.permissions.canAssessMonitoringChecklist)
      window.location.hash = operatorHref({ screen: 'inspection', missionId })
  }, [correction?.mode, correction?.status, monitoring.data?.permissions.canAssessMonitoringChecklist, missionId])
  const latestReturn = correction?.events
    .slice()
    .reverse()
    .find((event) => event.action === 'RETURNED')
  const permissions = monitoring.data?.permissions
  const active = correction?.status === 'OPEN'
  const canRespond =
    active &&
    (permissions?.canAttachChecklistEvidence === true ||
      permissions?.canExecuteMonitoringChecklist === true)
  const canReview =
    correction?.status === 'SUBMITTED' &&
    permissions?.canAssessMonitoringChecklist === true
  const executionIds = correction?.items.map((item) => item.executionId).filter(id =>
    !active || monitoring.data?.checklist.executions.find(row => row.id === id)?.assessmentStatus !== 'COMPLIANT',
  ) ?? []
  const rows =
    monitoring.data?.checklist.executions.filter((row) =>
      executionIds.includes(row.id),
    ) ?? []
  const scopeKnown = Boolean(
    correction && rows.length === executionIds.length && rows.length > 0,
  )
  const requiresNewUploads = correction?.mode === 'DOSSIER_ADJUSTMENT'
  const replacementMediaIds = correction?.replacementMediaIds ?? []
  const uploadReady = !requiresNewUploads || replacementMediaIds.length > 0
  const hasNewEvidence = (row: (typeof rows)[number]) => !requiresNewUploads || row.assessmentStatus === 'COMPLIANT' ||
    (correction?.items.find(item => item.executionId === row.id)?.replacement?.ready === true &&
      (row.evidence ?? []).some(link => replacementMediaIds.includes(link.mediaId) && link.eligibleForOperationalReadiness === true))
  const rowReady = (row: (typeof rows)[number]) => row.evidenceReady === true && hasNewEvidence(row) &&
    (row.evidence ?? []).every(link => link.eligibleForOperationalReadiness === true)
  const evidenceReady = scopeKnown && rows.every(rowReady)
  const disabled =
    busy ||
    workspaceBusy ||
    query.loading ||
    (!monitoring.data && monitoring.loading) ||
    Boolean(query.error || monitoring.error)
  function refresh() {
    query.reload()
    monitoring.reload()
  }
  useMissionWorkspaceUpdates(missionId, ['corrections', 'media'], query.reload)
  async function decide(
    action: 'resubmit' | 'require-flight',
  ) {
    const decisionNote = action === 'require-flight' ? flightReason.trim() : note.trim()
    if (!correction || disabled || !decisionNote || (action === 'resubmit' && !evidenceReady)) return
    setBusy(true)
    setError(null)
    try {
      await inspectionCorrectionApi.decide(
        missionId,
        correction,
        action,
        decisionNote,
      )
      setNote('')
      setFlightReason('')
      setStep('overview')
      refresh()
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined
      setError(
        code === 'CONCURRENT_UPDATE' ||
          code === 'INSPECTION_CORRECTION_STATE_CONFLICT'
          ? t.stale
          : code === 'CHECKLIST_NOT_READY'
            ? t.blocked
            : code === 'ACCESS_DENIED'
              ? t.denied
              : t.failed,
      )
      refresh()
    } finally {
      setBusy(false)
    }
  }
  function go(next: Step) {
    if (disabled || ((next === 'evidence' || next === 'submit') && !uploadReady)) return
    setStep(next)
    setError(null)
    refresh()
  }
  const flightRequest = <details className="mcw-escalation">
    <summary>
      <span className="mcw-escalation__heading"><strong>{t.details}</strong><small>{t.escalateHint}</small></span>
      <DownOutlined className="mcw-escalation__chevron" aria-hidden="true" />
    </summary>
    <div className="mcw-escalation__body">
      <div className="mcw-escalation__field">
        <label htmlFor="correction-flight-reason">{t.flightReasonLabel}<span aria-hidden="true"> *</span></label>
        <Input.TextArea id="correction-flight-reason" value={flightReason} maxLength={2000}
          autoSize={{ minRows: 3, maxRows: 6 }} disabled={disabled} required
          placeholder={t.flightReasonPlaceholder} aria-describedby="correction-flight-hint"
          onChange={event => setFlightReason(event.target.value)} />
        <span className="mcw-escalation__counter">{flightReason.length}/2000</span>
      </div>
      <div className="mcw-escalation__footer">
        <p id="correction-flight-hint">{t.flightPlanningHint}</p>
        <Button type="primary" icon={<SendOutlined aria-hidden="true" />} loading={busy} disabled={disabled || !flightReason.trim()}
          onClick={() => void decide('require-flight')}>{t.escalate}</Button>
      </div>
    </div>
  </details>
  const steps: { id: Step; label: string }[] = [
    { id: 'overview', label: t.overview },
    { id: 'media', label: t.media },
    { id: 'evidence', label: t.evidence },
    { id: 'submit', label: t.submit },
  ]
  const returnToInspection =
    canReview ||
    permissions?.canAssessMonitoringChecklist === true ||
    (!canRespond && permissions?.canAccessMissionInspection === true)
  return (
    <main className="mission-correction-workspace">
      <header className="mcw-header">
        <div>
          <a
            href={operatorHref({
              screen: returnToInspection ? 'inspection' : 'missionDetail',
              missionId,
            })}
          >
            <ArrowLeftOutlined />{' '}
            {returnToInspection ? t.backToInspection : t.back}
          </a>
          <h1>{correction?.mode === 'SUPPLEMENTAL_FLIGHT' ? t.flightTitle : canReview ? t.inspectorTitle : t.title}</h1>
          <p>{correction?.mode === 'SUPPLEMENTAL_FLIGHT' ? t.flightGuide : canReview ? t.reviewHint : t.guide}</p>
        </div>
        <Button
          icon={<ReloadOutlined />}
          disabled={busy || workspaceBusy}
          onClick={refresh}
        >
          {t.refresh}
        </Button>
      </header>
      {query.error || monitoring.error ? (
        <Alert type="error" showIcon message={t.loadFailed} />
      ) : !query.data || !monitoring.data ? (
        <p role="status">{t.loading}</p>
      ) : !correction ? (
        <Alert type="info" message={t.noRequest} />
      ) : (
        <>
          <div className="mcw-context">
            <Tag color={canReview ? 'purple' : 'blue'}>
              {canReview ||
              (!canRespond && permissions?.canAccessMissionInspection)
                ? t.inspector
                : t.reporter}
            </Tag>
            <strong>{t.count(active ? executionIds.length : correction.items.length)}</strong>
            <span className="mcw-requested-time">
              {t.requestedAt}{' '}
              <time dateTime={correction.requestedAt}>{new Date(correction.requestedAt).toLocaleString(locale, {
                timeZone: 'Asia/Ho_Chi_Minh',
              })}</time>
            </span>
          </div>
          {correction.mode !== 'DOSSIER_ADJUSTMENT' ? (
            <>
              <Alert type="info" showIcon message={t.flight} />
              <InspectionCorrectionPanel
                missionId={missionId}
                rows={monitoring.data.checklist.executions}
                canRequest={permissions?.canAssessMonitoringChecklist}
                canRespond={permissions?.canAttachChecklistEvidence}
                refresh={refresh}
              />
            </>
          ) : correction.status === 'RESOLVED' ? (
            <section className="mcw-section mcw-success">
              <CheckCircleOutlined />
              <h2>{t.resolved}</h2>
              <p>{t.resolvedHint}</p>
              {permissions?.canAccessMissionInspection && (
                <Button
                  type="primary"
                  href={operatorHref({ screen: 'inspection', missionId })}
                >
                  {t.inspection}
                </Button>
              )}
            </section>
          ) : (
            <>
              {canRespond && (
                <nav className="mcw-steps" aria-label={t.title}>
                  {steps.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={disabled || ((item.id === 'evidence' || item.id === 'submit') && !uploadReady)}
                      aria-label={item.label}
                      aria-current={step === item.id ? 'step' : undefined}
                      onClick={() => go(item.id)}
                    >
                      <span>{index + 1}</span>
                      <strong>
                        {item.label}
                        {item.id === 'media' && <small>{uploadReady ? t.uploadComplete : t.required}</small>}
                      </strong>
                    </button>
                  ))}
                </nav>
              )}
              {!canRespond && !canReview && (
                <Alert
                  type="info"
                  showIcon
                  message={
                    correction.status === 'SUBMITTED'
                      ? t.waiting
                      : t.waitingCrew
                  }
                  description={
                    correction.status === 'SUBMITTED'
                      ? t.waitingHint
                      : undefined
                  }
                />
              )}
              {(step === 'overview' || !canRespond) && (
                <details
                  className="mcw-section"
                  open={canRespond && step === 'overview'}
                >
                  <summary>
                    {t.requested} ({correction.items.length})
                  </summary>
                  {active && latestReturn?.note && (
                    <Alert
                      type="warning"
                      showIcon
                      message={t.latestFinding}
                      description={latestReturn?.note}
                    />
                  )}

                  <ol className="mcw-findings">
                    {correction.items.filter(item => !active || executionIds.includes(item.executionId)).map((item, index) => {
                      const row = rows.find(row => row.id === item.executionId)
                      const related = row?.evidence?.filter(link => item.mediaIds.includes(link.mediaId)) ?? []
                      const ready = row?.evidenceReady === true && hasNewEvidence(row) && (row.evidence ?? []).every(link => link.eligibleForOperationalReadiness === true)
                      const reviewFlagged = active && related.length > 0
                      return (
                        <li key={item.executionId}>
                          <header className="mcw-finding-heading">
                            <span className="mcw-finding-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                            <h3>{item.content}</h3>
                            {active && <Tag color={reviewFlagged || !ready ? 'gold' : 'blue'}>
                              {reviewFlagged ? t.reviewReferenced : ready ? t.evidenceReady : t.evidenceMissing}
                            </Tag>}
                          </header>
                          <div className={`mcw-finding-body${related.length ? ' has-media' : ''}`}>
                            <div className="mcw-finding-request">
                              <div className="mcw-finding-note">
                                <span className="mcw-finding-label">{t.reason}</span>
                                <p>{item.reason}</p>
                              </div>
                              <div className="mcw-finding-metrics">
                                {item.replacement && <div>
                                  <span className="mcw-finding-label">{t.replacementLabel}</span>
                                  <strong>{t.replacementSummary(item.replacement)}</strong>
                                </div>}
                                {row && <div>
                                  <span className="mcw-finding-label">{t.evidenceQuota}</span>
                                  <strong>{evidenceCountLabel(row, lang)}</strong>
                                </div>}
                              </div>
                              {item.replacement && !item.replacement.rejectedFilesDetached && <small className="mcw-finding-hint is-warning">{t.detachRejected}</small>}
                              {ready && active ? <small className="mcw-finding-hint is-ready"><CheckCircleOutlined aria-hidden />{t.evidenceHintReady}</small>
                                : !related.length && <small className="mcw-finding-hint">{item.mediaIds.length ? t.replacedReferences : t.noReferencedFiles}</small>}


                            </div>
                            {related.length > 0 && (
                              <CorrectionEvidenceGallery
                                missionId={missionId}
                                executionId={item.executionId}
                                links={related}
                                selected={[]}
                                disabled
                                onChange={() => {}}
                                readOnly
                              />
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                  {canRespond && (
                    <div className="mcw-actions mcw-overview-actions">
                      <Button type="primary" onClick={() => go('media')} disabled={disabled}>
                        {t.addFiles}
                      </Button>
                    </div>
                  )}
                </details>
              )}
              {canRespond && step === 'overview' && flightRequest}
              {canRespond && (step === 'media' || step === 'evidence') && (
                <section className="mcw-section">
                  <h2>{step === 'media' ? t.media : t.evidence}</h2>
                  <p>{step === 'media' ? t.mediaHint : t.evidenceHint}</p>
                  {step === 'media' && <Alert type={uploadReady ? 'success' : 'info'} showIcon message={uploadReady ? t.uploadComplete : t.uploadRequired} />}
                  {step === 'evidence' && requiresNewUploads && correction.items.some(item => executionIds.includes(item.executionId) && !item.replacement) && (
                    <Alert type="warning" showIcon message={t.replacementUnavailable} />
                  )}
                  <UploadMediaPage
                    missionId={missionId}
                    mode={step === 'media' ? 'media' : 'checklist'}
                    embedded
                    correctionStage="evidence"
                    inspectionCorrectionId={correction?.mode === 'DOSSIER_ADJUSTMENT' ? correction.id : undefined}
                    executionIds={executionIds}
                    completionReadiness={Object.fromEntries(rows.map(row => [row.id, rowReady(row)]))}
                    evidenceRejections={Object.fromEntries(correction.items.map(item => [item.executionId, { mediaIds: item.mediaIds, reason: item.reason }]))}
                    onBusyChange={setWorkspaceBusy}
                    onEvidenceChanged={refresh}
                  />
                  <div className="mcw-actions">
                    <Button onClick={() => go('overview')} disabled={disabled}>
                      {t.previous}
                    </Button>
                    <Button
                      type="primary"
                      aria-label={
                        step === 'media' ? t.nextEvidence : t.nextSubmit
                      }
                      icon={<ArrowRightOutlined />}
                      disabled={disabled || (step === 'media' ? !uploadReady : !evidenceReady)}
                      onClick={() =>
                        go(step === 'media' ? 'evidence' : 'submit')
                      }
                    >
                      {step === 'media' ? t.nextEvidence : t.nextSubmit}
                    </Button>
                  </div>
                </section>
              )}
              {canRespond && step === 'submit' && (
                <section className="mcw-section mcw-submit">
                  <header className="mcw-submit-heading">
                    <div><h2>{t.submit}</h2><p>{t.submitHint}</p></div>
                    <span className={`mcw-submit-count${evidenceReady ? ' is-ready' : ''}`}>{t.readyCount(rows.filter(rowReady).length, rows.length)}</span>
                  </header>
                  {!evidenceReady && (
                    <Alert
                      type="warning"
                      showIcon
                      message={t.blocked}
                    />
                  )}
                  <ul className="mcw-validation">
                    {rows.map((row, index) => {
                      const replacement = correction.items.find(item => item.executionId === row.id)?.replacement
                      const ready = rowReady(row)
                      return <li key={row.id}>
                        <span className={`mcw-submit-number${ready ? ' is-ready' : ''}`} aria-hidden="true">{ready ? <CheckCircleOutlined /> : String(index + 1).padStart(2, '0')}</span>
                        <div className="mcw-submit-item">
                          <strong>{row.content}</strong>
                          <div className="mcw-submit-facts">
                            <span>{t.evidenceQuota}: <b>{evidenceCountLabel(row, lang)}</b></span>
                            {replacement && <span>{t.replacementLabel}: <b>{t.replacementSummary(replacement)}</b></span>}
                          </div>
                        </div>
                        <Tag color={ready ? 'green' : 'orange'}>{ready ? t.ready : t.needsWork}</Tag>
                      </li>
                    })}
                  </ul>
                  <div className="mcw-submit-note">
                  <label htmlFor="correction-note">
                    {t.note} <span className="mcw-required" aria-hidden="true">*</span>
                  </label>
                  <Input.TextArea
                    id="correction-note"
                    aria-label={t.note}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    autoSize={{ minRows: 3, maxRows: 6 }}
                    showCount
                    required
                    maxLength={2000}
                    disabled={disabled}
                    placeholder={t.noteHint}
                  />
                  </div>
                  <div className="mcw-actions mcw-submit-actions">
                    <span className="mcw-submit-help">{!evidenceReady ? t.needsWork : !note.trim() ? t.noteRequired : t.submissionHint}</span>

                      <>
                        <Button
                          disabled={disabled}
                          onClick={() => go('evidence')}
                        >
                          {t.previous}
                        </Button>
                        <Button
                          type="primary"
                          disabled={disabled || !note.trim() || !evidenceReady}
                          icon={<SendOutlined aria-hidden />}
                          onClick={() => void decide('resubmit')}
                        >
                          {t.resend}
                        </Button>
                      </>

                  </div>
                </section>
              )}
            </>
          )}
          <details className="mcw-section">
            <summary>
              {t.history} ({correction.events.length})
            </summary>
            {correction.events.map((event, index) => (
              <p key={index}>
                <strong>
                  {correctionText.action[
                    event.action as keyof typeof correctionText.action
                  ] ?? correctionText.history}
                </strong>
                {' · '}
                <time>
                  {new Date(event.occurredAt).toLocaleString(locale, {
                    timeZone: 'Asia/Ho_Chi_Minh',
                  })}
                </time>
                {event.note && <> — {event.note}</>}
              </p>
            ))}
          </details>
        </>
      )}
      {error && <Alert type="error" showIcon message={error} />}
    </main>
  )
}

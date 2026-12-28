import { useMissionWorkspaceUpdates } from '../realtime/useMissionWorkspaceUpdates'
import { SupplementInspectionResult } from './SupplementInspectionResult'
import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Input, Tag, Radio } from 'antd'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { ApiError } from '../../../shared/api/httpClient'
import { useApiQuery } from '../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../shared/i18n'
import type { MissionChecklistExecution } from '../types/checklistExecution'
import { customerSelectionProgress } from '../lib/customerEvidenceSelection'
import { operatorHref } from '../../drone-operator/routes'
import { managerHref } from '../../manager/routes'
import { inspectionCorrectionApi, type CorrectionMode } from './inspectionCorrectionApi'
import { inspectionCorrectionMessages } from './inspectionCorrection.messages'
import './InspectionCorrectionPanel.css'
import { CorrectionEvidenceGallery } from './CorrectionEvidenceGallery'
type Props = {
  missionId: string
  rows?: MissionChecklistExecution[]
  canRequest?: boolean
  canRespond?: boolean
  manager?: boolean
  orderId?: string
  refresh?: () => void
  onReviewChecklist?: (executionId?: string) => void
}
export function InspectionCorrectionPanel(props: Props) {
  return <CorrectionContent key={props.missionId} {...props} />
}
function CorrectionContent({
  missionId,
  rows = [],
  canRequest = false,
  canRespond = false,
  manager = false,
  orderId,
  refresh,
  onReviewChecklist,
}: Props) {
  const { t, locale } = useI18n(inspectionCorrectionMessages)
  const query = useApiQuery(
    (signal) => inspectionCorrectionApi.list(missionId, signal),
    [missionId],
  )
  const [reasons, setReasons] = useState<Record<string, string>>({}),
    [media, setMedia] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null)
  const [resultRefresh, setResultRefresh] = useState(0)
  const [mode, setMode] = useState<CorrectionMode>('DOSSIER_ADJUSTMENT')
  const command = useRef(crypto.randomUUID())
  const active = query.data?.find((row) => row.status !== 'RESOLVED')
  const reviewAttempt = useRef('')
  const reviewSignature = rows.map(row => `${row.id}:${row.version}`).join('|')
  useEffect(() => {
    if (busy || query.loading || !canRequest || active?.mode !== 'DOSSIER_ADJUSTMENT' || active.status !== 'SUBMITTED') return
    const requested = rows.filter(row => active.items.some(item => item.executionId === row.id))
    if (requested.length !== active.items.length || !requested.length
      || requested.some(row => row.assessmentStatus === 'NOT_ASSESSED')) return
    const failed = requested.filter(row => row.assessmentStatus === 'NON_COMPLIANT')
    if (failed.length || requested.some(row => !row.readyForFinalApproval)) return
    const key = `${active.id}:${active.version}:${reviewSignature}`
    if (reviewAttempt.current === key) return
    reviewAttempt.current = key
    void act(() => inspectionCorrectionApi.reconcileChecklistReview(missionId))
  }, [active, canRequest, reviewSignature, rows, missionId, busy, query.loading])
  const displaySupplement = active ?? query.data?.find(row => row.supplementalMissionStatus === 'COMPLETED')
  const supplementedExecutionIds = new Set(
    (query.data ?? [])
      .filter(
        (correction) =>
          correction.status === 'RESOLVED' &&
          correction.supplementalMissionStatus === 'COMPLETED',
      )
      .flatMap((correction) => correction.items.map((item) => item.executionId)),
  )
  const pendingSourceRows = rows.filter((row) => {
    if (row.fulfilledByMissionId || supplementedExecutionIds.has(row.id)) {
      return false
    }
    if (row.assessmentStatus !== 'COMPLIANT') return true
    if (typeof row.readyForFinalApproval === 'boolean') {
      return !row.readyForFinalApproval
    }
    return !customerSelectionProgress(
      row,
      (row.evidence ?? [])
        .filter((link) => link.selectedForCustomer)
        .map((link) => link.evidenceId),
    ).valid
  })
  const failedRows = rows.filter(
    (row) =>
      !row.fulfilledByMissionId &&
      (row.assessmentStatus === 'NON_COMPLIANT' ||
        (row.executionStatus === 'UNABLE_TO_VERIFY' &&
          row.assessmentStatus !== 'COMPLIANT')) &&
      (!active || active.items.some(item => item.executionId === row.id)),
  )
  const hasUnableToVerify = failedRows.some(
    (row) => row.executionStatus === 'UNABLE_TO_VERIFY',
  )
  const effectiveMode: CorrectionMode = hasUnableToVerify
    ? 'SUPPLEMENTAL_FLIGHT'
    : mode
  const selected = failedRows.map((row) => row.id)
  const reasonFor = (row: MissionChecklistExecution) =>
    reasons[`${row.id}:${row.version}`] ??
    row.assessmentNote ??
    row.unableToVerifyReason ??
    ''

  useMissionWorkspaceUpdates(missionId, ['corrections'], query.reload)
  async function act(operation: () => Promise<unknown>) {
    if (busy || query.loading) return
    setBusy(true)
    setError(null)
    try {
      await operation()
      setReasons({})
      setMedia({})
      command.current = crypto.randomUUID()
      query.reload()
      refresh?.()
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined
      setError(code ?? 'failed')
      query.reload()
    } finally {
      setBusy(false)
    }
  }
  const disabled = busy || query.loading || Boolean(query.error)
  const format = (value: string) =>
    new Date(value).toLocaleString(locale, {
      timeZone: 'Asia/Ho_Chi_Minh',
      dateStyle: 'short',
      timeStyle: 'short',
    })
  const actionName = (action: string) =>
    t.action[action as keyof typeof t.action] ?? t.history
  // Manager sees only an actionable planning request, never the inspection workspace.
  if (manager && !query.error && (active?.status !== 'OPEN' || active.mode === 'DOSSIER_ADJUSTMENT')) return null
  if (
    !manager &&
    !query.error &&
    !query.loading &&
    !query.data?.length &&
    !failedRows.length
  )
    return null
  const reviewingSupplement = !manager && canRequest && Boolean(active?.supplementalMissionId) && active?.supplementalMissionStatus === 'COMPLETED'
  const returningRequest = canRequest && active?.mode === 'DOSSIER_ADJUSTMENT' && active.status === 'SUBMITTED'
    && active.items.every(item => rows.some(row => row.id === item.executionId && row.assessmentStatus !== 'NOT_ASSESSED'))
    && failedRows.length > 0
  const creatingRequest = canRequest && !active && failedRows.length > 0
  const requiresSelection = (row: MissionChecklistExecution) =>
    effectiveMode === 'DOSSIER_ADJUSTMENT' ||
    (row.executionStatus !== 'UNABLE_TO_VERIFY' && Boolean(row.evidence?.length))
  const selectedMedia = (row: MissionChecklistExecution) => (media[`${row.id}:${row.version}`] ?? [])
    .filter(id => row.evidence?.some(link => link.mediaId === id))
  const composingBelowChecklist = creatingRequest && !(query.data?.length)
  const panelTitle = manager ? t.create : t.title
  if (query.loading && !query.data) return <p role="status">{t.loading}</p>
  return (
    <section
      className={`inspection-corrections${reviewingSupplement ? ' inspection-corrections--review' : ''}${composingBelowChecklist ? ' is-composing' : ''}`}
      aria-label={panelTitle}
    >
      <header>
        <div className="inspection-corrections__heading">
          <span className="inspection-corrections__icon" aria-hidden="true">
            <SafetyCertificateOutlined />
          </span>
          <div>
            <span className="inspection-corrections__eyebrow">
              {manager
                ? t.managerRole
                : canRequest
                  ? t.inspectorRole
                  : t.staffRole}
            </span>
            <h3>{reviewingSupplement ? t.reviewTitle : panelTitle}</h3>
            <p>
              {reviewingSupplement
                ? t.reviewHint
                : manager
                  ? t.planHint
                  : composingBelowChecklist
                    ? t.composerSubtitle
                    : active && !canRespond
                      ? active.status === 'SUBMITTED'
                        ? t.activeSubmittedSubtitle
                        : t.activeOpenSubtitle
                      : t.subtitle}
            </p>
          </div>
        </div>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => { reviewAttempt.current = ''; query.reload(); setResultRefresh(value => value + 1); refresh?.() }}
          disabled={busy}
        >
          {t.refresh}
        </Button>
      </header>
      {query.error ? (
        <Alert type="error" showIcon message={t.loadFailed} />
      ) : (
        <>
          {!manager && !reviewingSupplement && (!creatingRequest || canRespond) && !(active && !canRespond) && (
            <p className="inspection-corrections__guide">
              {canRequest
                ? canRespond
                  ? t.dualRoleGuide
                  : t.inspectorGuide
                : active?.mode === 'SUPPLEMENTAL_FLIGHT' ? t.flightHint : t.staffGuide}
            </p>
          )}
          {!manager && active && (
            <div
              className="inspection-corrections__progress"
              aria-label={t.pending}
            >
              {[t.requestedStep, t.submittedStep, t.resolvedStep].map(
                (label, index) => {
                  const currentStep = active.status === 'OPEN' ? 0 : 1
                  return (
                    <div
                      key={label}
                      className={
                        index === currentStep
                          ? 'is-current'
                          : index < currentStep
                            ? 'is-done'
                            : ''
                      }
                    >
                      <span>{index + 1}</span>
                      {label}
                    </div>
                  )
                },
              )}
            </div>
          )}
          {!query.data?.length && !(canRequest && failedRows.length > 0) && (
            <p>{t.empty}</p>
          )}
          {Boolean(query.data?.length) && <div className="inspection-corrections__review-layout">
          <div className="inspection-corrections__context">
          {query.data
            ?.filter((row) => !manager || row.id === active?.id)
            .map((row, index) => (
              <article
                key={row.id}
                className={`inspection-corrections__request inspection-corrections__request-card ${row.status === 'RESOLVED' ? 'is-resolved' : ''}`}
              >
                <header className="inspection-corrections__request-header">
                  <div className="inspection-corrections__request-heading">
                    <span className="inspection-corrections__request-icon" aria-hidden="true">
                      {row.status === 'RESOLVED' ? <CheckCircleOutlined /> : <FileTextOutlined />}
                    </span>
                    <div>
                      <strong>{t.number} {query.data!.length - index}</strong>
                      <div className="inspection-corrections__request-facts">
                        <time dateTime={row.requestedAt}><ClockCircleOutlined aria-hidden="true" />{format(row.requestedAt)}</time>
                        <span>{t.itemCount(row.id === active?.id && row.status === 'OPEN' ? row.items.filter(item => !rows.some(execution => execution.id === item.executionId && execution.assessmentStatus === 'COMPLIANT')).length : row.items.length)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="inspection-corrections__request-badges">
                    <Tag color="blue">{row.mode === 'DOSSIER_ADJUSTMENT' ? t.dossier : t.flight}</Tag>
                    <Tag color={row.status === 'RESOLVED' ? 'green' : 'orange'}>{t.status[row.status]}</Tag>
                  </div>
                </header>
                <ol className="inspection-corrections__items">
                  {row.items.map((item, itemIndex) => (
                    <li key={item.executionId}>
                      <span className="inspection-corrections__item-number">
                        {row.status === 'RESOLVED' ? (
                          <CheckCircleOutlined />
                        ) : (
                          itemIndex + 1
                        )}
                      </span>
                      <div>
                        <strong>{item.content}</strong>
                        {row.id === active?.id && row.status === 'OPEN' && rows.some(execution => execution.id === item.executionId && execution.assessmentStatus === 'COMPLIANT') && <Tag color="green">{t.retainedAccepted}</Tag>}
                        <p>{item.reason}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                {row.status === 'RESOLVED' && (
                  <div className="inspection-corrections__resolution">
                    <CheckCircleOutlined aria-hidden="true" />
                    <p>{t.resolvedHint}</p>
                  </div>
                )}
                <details className="inspection-corrections__history">
                  <summary>
                    <RightOutlined className="inspection-corrections__history-chevron" aria-hidden="true" />
                    <span>{t.history}</span>
                    <span className="inspection-corrections__history-count">{row.events.length}</span>
                  </summary>
                  <ol className="inspection-corrections__timeline">
                    {row.events.map((event, i) => (
                      <li className="inspection-corrections__timeline-entry" key={i}>
                        <div className="inspection-corrections__timeline-meta">
                          <strong>{actionName(event.action)}</strong>
                          <time dateTime={event.occurredAt}>{format(event.occurredAt)}</time>
                        </div>
                        {event.note && <p className="inspection-corrections__timeline-note">{event.note}</p>}
                      </li>
                    ))}
                  </ol>
                </details>
              </article>
            ))}
          </div>
          <div className="inspection-corrections__review-main">
          {!manager && canRequest && displaySupplement?.supplementalMissionId && displaySupplement.supplementalMissionStatus === 'COMPLETED' && (
            <SupplementInspectionResult missionId={missionId} correctionId={displaySupplement.id} version={displaySupplement.version} refreshToken={resultRefresh} />
          )}
          {!manager && canRequest && !active && displaySupplement?.status === 'RESOLVED' && displaySupplement.supplementalMissionStatus === 'COMPLETED' && pendingSourceRows.length > 0 && (
            <Alert
              type="warning"
              showIcon
              className="inspection-corrections__next-step"
              message={t.sourceRemainingTitle}
              description={t.sourceRemainingHint(pendingSourceRows.length)}
            />
          )}
          {canRequest && active?.mode === 'SUPPLEMENTAL_FLIGHT' && active.status !== 'RESOLVED' && active.supplementalMissionStatus === 'COMPLETED' && (
            <div className="inspection-corrections__actions inspection-corrections__actions--bar">
              <p>{t.acceptedSupplementHint}</p>
              <Button type="primary" disabled={disabled} onClick={() => void act(() => inspectionCorrectionApi.synchronizeSupplement(missionId, active.id))}>{t.receiveSupplement}</Button>
            </div>
          )}
          {active?.mode === 'DOSSIER_ADJUSTMENT' && (() => {
            const isReview = Boolean(canRequest && active.status === 'SUBMITTED')
            const isCrewStep = Boolean(canRespond && !isReview)
            const inspectionHash = operatorHref({ screen: 'inspection', missionId })
            const alreadyOnInspection =
              typeof window !== 'undefined' &&
              window.location.hash.startsWith(inspectionHash)
            const handleReviewInPlace =
              isReview && onReviewChecklist && alreadyOnInspection
                ? () => {
                    const targetExecution =
                      active.items.find((item) => {
                        const row = rows.find((r) => r.id === item.executionId)
                        return !row || row.assessmentStatus !== 'COMPLIANT' || !row.readyForFinalApproval
                      }) ?? active.items[0]
                    onReviewChecklist(targetExecution?.executionId)
                  }
                : undefined
            return (
              <div className="inspection-corrections__actions inspection-corrections__actions--bar">
                <p>
                  {isReview
                    ? handleReviewInPlace
                      ? t.workflowReviewHereHint
                      : t.workflowReviewHint
                    : isCrewStep
                      ? t.workflowStaffHint
                      : t.workflowWaitingHint}
                </p>
                {handleReviewInPlace ? (
                  <Button type="primary" onClick={handleReviewInPlace}>
                    {t.workflowReview}
                  </Button>
                ) : (
                  <Button
                    type={isReview || isCrewStep ? 'primary' : 'default'}
                    href={operatorHref({
                      screen: isReview ? 'inspection' : 'corrections',
                      missionId,
                    })}
                  >
                    {isReview
                      ? t.workflowReview
                      : isCrewStep
                        ? t.workflowOpen
                        : t.workflowTrack}
                  </Button>
                )}
              </div>
            )
          })()}
          </div>
          </div>}
          {(creatingRequest || returningRequest) && (
            <div className="inspection-corrections__form inspection-corrections__composer">
              <div className="inspection-corrections__meta">
                <h4>{t.strategy}</h4>
              </div>
              {hasUnableToVerify && (
                <Alert
                  type="info"
                  showIcon
                  message={t.unableReworkNotice}
                />
              )}
              <Radio.Group className="inspection-corrections__strategy" aria-label={t.strategy} value={effectiveMode} onChange={e => setMode(e.target.value)} disabled={disabled}>
                <Radio value="DOSSIER_ADJUSTMENT" aria-label={t.dossier} disabled={disabled || hasUnableToVerify}>
                  <span className="inspection-corrections__strategy-copy">
                    <strong className="inspection-corrections__strategy-title">{t.dossier}</strong>
                    <span className="inspection-corrections__strategy-desc">{t.dossierHint}</span>
                  </span>
                </Radio>
                <Radio value="SUPPLEMENTAL_FLIGHT" aria-label={t.flight}>
                  <span className="inspection-corrections__strategy-copy">
                    <strong className="inspection-corrections__strategy-title">{t.flight}</strong>
                    <span className="inspection-corrections__strategy-desc">{t.flightHint}</span>
                  </span>
                </Radio>
              </Radio.Group>
              {returningRequest && <div className="inspection-corrections__recheck-summary">
                <p>{t.recheckHint}</p>
                {rows.filter(row => active.items.some(item => item.executionId === row.id)).map(row => (
                  <div key={row.id}><strong>{row.content}</strong><Tag color={row.assessmentStatus === 'COMPLIANT' ? 'green' : 'red'}>{row.assessmentStatus === 'COMPLIANT' ? t.retainedAccepted : t.failedBadge}</Tag></div>
                ))}
              </div>}
              <h4>{t.choose} ({failedRows.length})</h4>
              {failedRows.map((row, index) => (
                <div
                  key={row.id}
                  className="inspection-corrections__choice"
                >
                  <div className="inspection-corrections__finding-title">
                    <div className="inspection-corrections__finding-heading">
                      <span className="inspection-corrections__item-number">{index + 1}</span>
                      <strong>{row.content}</strong>
                    </div>
                    <Tag color="red">
                      {row.executionStatus === 'UNABLE_TO_VERIFY' ? t.unableBadge : t.failedBadge}
                    </Tag>
                  </div>
                  {selected.includes(row.id) && (
                    <>
                      <label>
                        {t.reason}
                        <Input.TextArea
                          aria-label={`${t.reason}: ${row.content}`}
                          value={reasonFor(row)}
                          maxLength={2000}
                          placeholder={t.reasonHint}
                          disabled={disabled}
                          onChange={(e) =>
                            setReasons({
                              ...reasons,
                              [`${row.id}:${row.version}`]: e.target.value,
                            })
                          }
                        />
                      </label>
                      {requiresSelection(row) && !selectedMedia(row).length && <p className="inspection-corrections__selection-hint">{row.evidence?.length ? t.selectFailed : t.noFilesToReplace}</p>}
                      {selectedMedia(row).length > 0 && <p className="inspection-corrections__selection-hint">{t.selectedFailedTypes(
                        (row.evidence ?? []).filter(link => selectedMedia(row).includes(link.mediaId) && link.mediaType === 'IMAGE').length,
                        (row.evidence ?? []).filter(link => selectedMedia(row).includes(link.mediaId) && link.mediaType === 'VIDEO').length,
                      )}</p>}
                      {!!row.evidence?.length && (
                        <CorrectionEvidenceGallery
                          missionId={missionId}
                          executionId={row.id}
                          links={row.evidence}
                          selected={selectedMedia(row)}
                          disabled={disabled}
                          onChange={(ids) =>
                            setMedia((current) => ({
                              ...current,
                              [`${row.id}:${row.version}`]: ids,
                            }))
                          }
                        />
                      )}
                    </>
                  )}
                </div>
              ))}
              <div className="inspection-corrections__submit-bar">
                <span className="inspection-corrections__submit-summary">
                  {t.composeSummary(
                    selected.length,
                    effectiveMode === 'DOSSIER_ADJUSTMENT' ? t.dossier : t.flight,
                  )}
                </span>
                <Button
                  type="primary"
                  disabled={
                    disabled ||
                    !selected.length ||
                    failedRows.some((row) => !reasonFor(row).trim() || (requiresSelection(row) && !selectedMedia(row).length))
                  }
                  onClick={() => {
                    const requested = failedRows.map(row => ({ executionId: row.id, expectedVersion: row.version,
                      reason: reasonFor(row).trim(), mediaIds: selectedMedia(row) }))
                    void act(() => returningRequest && active
                      ? inspectionCorrectionApi.decide(missionId, active, 'return', requested.map(item => item.reason).join('\n').slice(0, 2000), requested, effectiveMode)
                      : inspectionCorrectionApi.request(missionId, command.current, requested, effectiveMode))
                  }}
                >
                  {returningRequest
                    ? effectiveMode === 'SUPPLEMENTAL_FLIGHT'
                      ? t.recheckFlight
                      : t.return
                    : hasUnableToVerify
                      ? t.createRework
                      : t.send}
                </Button>
              </div>
            </div>
          )}
          {manager && active?.status === 'OPEN' && active.mode !== 'DOSSIER_ADJUSTMENT' && orderId && (
            <div className="inspection-corrections__form">
              <details>
                <summary>{t.supplement}</summary>
                <p>{t.fieldNote}</p>
              </details>
              <Button
                type="primary"
                href={managerHref({
                  screen: 'inspectionPlanning',
                  orderId,
                  sourceMissionId: missionId,
                  correctionId: active.id,
                })}
                disabled={disabled}
              >
                {active.supplementalMissionId &&
                !['CANCELLED','FAILED'].includes(active.supplementalMissionStatus ?? '')
                  ? t.openPlanning
                  : t.plan}
              </Button>
            </div>
          )}
        </>
      )}
      {error && (
        <Alert
          type="error"
          showIcon
          message={
            [
              'CONCURRENT_UPDATE',
              'INSPECTION_CORRECTION_STATE_CONFLICT',
              'EXECUTION_PLAN_REVISION_CONFLICT',
            ].includes(error)
              ? t.stale
              : [
                    'CHECKLIST_NOT_READY',
                    'INSPECTION_CORRECTION_PENDING',
                  ].includes(error)
                ? t.notReady
                : error === 'RESOURCE_TIME_CONFLICT'
                  ? t.resourceConflict
                  : error === 'ACCESS_DENIED'
                    ? t.forbidden
                    : t.failed
          }
        />
      )}
    </section>
  )
}

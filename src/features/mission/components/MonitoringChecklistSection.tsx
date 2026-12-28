import { Button, Space } from 'antd'
import { CheckOutlined, DownOutlined, EditOutlined, ExclamationCircleOutlined, InfoCircleOutlined, ReloadOutlined } from '@ant-design/icons'
import { monitoringChecklistMessages } from './MonitoringChecklistSection.messages'
import type {
  ChecklistEvidenceRejections, EvidenceCandidateLoader } from '../types/checklistExecution'
import { checklistReadyForInspection } from '../lib/customerEvidenceSelection'
import { useEffect, useId, useState, type ReactNode, type ComponentProps } from 'react'
import { InspectionCorrectionPanel } from '../inspection/InspectionCorrectionPanel'
import { getLanguage, useI18n } from '../../../shared/i18n'
import {
  evidenceCountLabel,
  evidenceShortfall,
  isPerTypeEvidence,
} from '../lib/evidenceProgress'
import { ApiError } from '../../../shared/api/httpClient'
import { checklistExecutionApi } from '../api/checklistExecutionApi'
import type {
  ChecklistExecutionStatus,
  ChecklistAssessmentStatus,
  MissionChecklistExecution,
  MissionChecklistResponse,
  EvidenceCandidate,
} from '../types/checklistExecution'
import { groupChecklistsByObject } from '../lib/checklistGrouping'
import type { MissionResultApprovalStatus } from '../types/mission'
import './MonitoringChecklistSection.css'
import { ChecklistGuidance } from '../../../shared/components/ChecklistGuidance'
import {
  ChecklistEvidencePanel,
  getEvidenceReason,
} from './ChecklistEvidencePanel'

const statuses: Record<
  'vi' | 'en',
  Record<ChecklistExecutionStatus, string>
> = {
  vi: {
    PENDING: 'Chưa thực hiện',
    IN_PROGRESS: 'Đang thực hiện',
    COMPLETED: 'Đã thực hiện',
    UNABLE_TO_VERIFY: 'Không thể thực hiện',
  },
  en: {
    PENDING: 'Not started',
    IN_PROGRESS: 'In progress',
    COMPLETED: 'Completed',
    UNABLE_TO_VERIFY: 'Unable to verify',
  },
}
const executionBadges: Record<
  'vi' | 'en',
  Record<ChecklistExecutionStatus, { label: string; className: string }>
> = {
  vi: {
    PENDING: { label: 'Cần làm', className: 'is-todo' },
    IN_PROGRESS: { label: 'Đang làm', className: 'is-active' },
    COMPLETED: { label: 'Hoàn thành', className: 'is-done' },
    UNABLE_TO_VERIFY: { label: 'Không thể thực hiện', className: 'is-danger' },
  },
  en: {
    PENDING: { label: 'To do', className: 'is-todo' },
    IN_PROGRESS: { label: 'In progress', className: 'is-active' },
    COMPLETED: { label: 'Completed', className: 'is-done' },
    UNABLE_TO_VERIFY: { label: 'Unable to verify', className: 'is-danger' },
  },
}
const assessmentLabels: Record<
  'vi' | 'en',
  Record<ChecklistAssessmentStatus, string>
> = {
  vi: {
    NOT_ASSESSED: 'Chưa đánh giá',
    COMPLIANT: 'Đạt yêu cầu',
    NON_COMPLIANT: 'Không đạt yêu cầu',
  },
  en: {
    NOT_ASSESSED: 'Not assessed',
    COMPLIANT: 'Work accepted',
    NON_COMPLIANT: 'Needs fixes',
  },
}
/** Time only for today, otherwise day/month + time. */
function formatUpdated(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const locale = getLanguage() === 'vi' ? 'vi-VN' : 'en-US'
  const time = date.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  })
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })} ${time}`
}
const statusLabel = (status: ChecklistExecutionStatus) =>
  statuses[getLanguage()][status]
const executionBadge = (status: ChecklistExecutionStatus) =>
  executionBadges[getLanguage()][status]
const terminal = (status: ChecklistExecutionStatus) =>
  status === 'COMPLETED' || status === 'UNABLE_TO_VERIFY'

function checklistEvidenceSummary(item: MissionChecklistExecution): string {
  if (item.executionStatus === 'UNABLE_TO_VERIFY')
    return monitoringChecklistMessages[getLanguage()].evidenceCount(
      item.eligibleEvidenceCount ?? 0,
    )

  const lang = getLanguage()
  const count = evidenceCountLabel(item, lang)
  const base = !count || isPerTypeEvidence(item)
    ? count
    : monitoringChecklistMessages[lang].evidenceCount(count)
  if ((item.minimumVideoCount ?? 0) > 0 && (item.requestedVideoDurationSeconds ?? 0) > 0) {
    const durSuffix = lang === 'vi'
      ? `(${item.requestedVideoDurationSeconds} giây/video)`
      : `(${item.requestedVideoDurationSeconds}s/video)`
    return base ? `${base} ${durSuffix}` : durSuffix
  }
  return base
}

export function allowedExecutionStatuses(
  status: ChecklistExecutionStatus,
  rejected: boolean,
): ChecklistExecutionStatus[] {
  const all: ChecklistExecutionStatus[] = [
    'PENDING',
    'IN_PROGRESS',
    'COMPLETED',
    'UNABLE_TO_VERIFY',
  ]
  if (terminal(status)) return rejected ? all : [status]
  return status === 'PENDING' ? ['PENDING', 'IN_PROGRESS'] : all.slice(1)
}

export function monitoringErrorMessage(error: unknown) {
  const t = monitoringChecklistMessages[getLanguage()]
  if (error instanceof ApiError) {
    if (error.code === 'MISSION_PERMISSIONS_UNAVAILABLE')
      return t.permissionsUnavailable
    if (error.code === 'CHECKLIST_EXECUTION_PARENT_MISMATCH')
      return t.parentMismatch
    if (error.code === 'CONCURRENT_UPDATE') return t.concurrentUpdate
    if (error.status === 401) return t.sessionExpired
    if (error.status === 403) return t.denied
    if (error.status === 404) return t.notFound
    if (error.code === 'CHECKLIST_EXECUTION_LOCKED') return t.locked
    if (error.code === 'CHECKLIST_EXECUTION_TRANSITION_INVALID')
      return t.transitionInvalid
    if (error.code === 'MISSION_STATUS_INVALID') return t.missionChanged
    if (error.code === 'EVIDENCE_MEDIA_QUANTITY_NOT_MET') return getLanguage() === 'vi' ? 'Chưa đủ ảnh/video riêng biệt. Hãy chụp/quay và gắn bổ sung trước khi hoàn tất nhiệm vụ.' : 'Capture and attach enough distinct evidence files before finishing.'
    if (error.code === 'CHECKLIST_NOT_READY')
      return error.message.includes('EVIDENCE_TYPE_NOT_ELIGIBLE')
        ? t.typeMismatch
        : error.message.includes('INSUFFICIENT_EVIDENCE')
          ? t.insufficientEvidence
          : t.notReady
    if (error.status === 409) return t.conflict
  }
  return t.failed
}

function renderCustomerRequest(item: MissionChecklistExecution) {
  const desc = item.customerRequestDescription?.trim() || ''
  const outputs = (item.customerExpectedOutputs ?? [])
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && value !== desc)
  const angles = item.customerAngles?.trim() || ''
  const focusLocation = item.customerFocusLocation?.trim() || ''
  const videoSeconds = (item.minimumVideoCount ?? 0) > 0 && (item.requestedVideoDurationSeconds ?? 0) > 0
    ? item.requestedVideoDurationSeconds
    : null
  if (!desc && !outputs.length && !angles && !focusLocation && !videoSeconds) return null
  const vi = getLanguage() === 'vi'
  return (
    <div className="mc-customer-request">
      <strong>{vi ? 'Yêu cầu của khách hàng' : 'Customer request'}</strong>
      {desc ? <p>{desc}</p> : null}
      {angles && !desc.toLowerCase().includes(angles.toLowerCase()) ? (
        <p className="mc-customer-request__outputs">
          <span>{vi ? 'Góc chụp:' : 'Angles:'}</span> {angles}
        </p>
      ) : null}
      {focusLocation ? (
        <p className="mc-customer-request__outputs">
          <span>{vi ? 'Vị trí cần chú ý:' : 'Focus location:'}</span> {focusLocation}
        </p>
      ) : null}
      {videoSeconds ? (
        <p className="mc-customer-request__outputs">
          <span>{vi ? 'Thời lượng video:' : 'Video duration:'}</span>{' '}
          {vi
            ? `${item.minimumVideoCount} video × ${videoSeconds} giây/video`
            : `${item.minimumVideoCount} video(s) × ${videoSeconds}s/video`}
        </p>
      ) : null}
      {outputs.length > 0 ? (
        <p className="mc-customer-request__outputs">
          <span>{vi ? 'Tiêu chí nghiệm thu:' : 'Acceptance:'}</span>{' '}
          {outputs.join(' · ')}
        </p>
      ) : null}
    </div>
  )
}

export function MonitoringChecklistSection(props: ComponentProps<typeof MonitoringChecklistContent>) {
  const known = !props.preview && props.resultKnown !== false
  const [focusRequest, setFocusRequest] = useState<{
    executionId?: string
    nonce: number
  } | null>(null)
  const hasCorrectionPanel =
    known &&
    !props.hideWorkflowPanels &&
    Boolean(props.data) &&
    Boolean(
      props.showInspectionCorrections ||
        props.canAssess ||
        props.canAttach ||
        props.canExecute,
    )
  return (
    <div className="monitoring-inspection-stack">
      {hasCorrectionPanel && <InspectionCorrectionPanel
        key="corrections"
        missionId={props.missionId}
        rows={props.data!.executions}
        canRequest={(props.canReviewCorrections ?? props.canAssess) && props.resultStatus !== 'APPROVED'}
        canRespond={props.canAttach || props.canExecute}
        refresh={props.refresh}
        onReviewChecklist={(executionId) =>
          setFocusRequest((prev) => ({
            executionId,
            nonce: (prev?.nonce ?? 0) + 1,
          }))
        }
      />}
      <MonitoringChecklistContent key="checklist" {...props} focusRequest={focusRequest} />
    </div>
  )
}
function MonitoringChecklistContent({
  missionId,
  data,
  loading,
  error,
  canExecute = false,
  canAssess = false,
  canSelectForCustomer = false,
  resultStatus,
  resultNote,
  resultKnown = true,
  refresh,
  canAttach = false,
  canDetach = false,
  loadEvidenceCandidates,
  attachEvidenceCandidate,
  attachEvidenceCandidates,
  evidenceDetached,
  compact = false,
  compactTitle,
  staffNamesById,
  hideImplementationHints = false,
  hideAssessment = false,
  completionOnly = false,
  completionReadiness,
  evidenceRejections,
  assessmentOnly = false,
  preview = false,
  readOnlyNotice,
  focusRequest = null,
}: {
  missionId: string
  hideWorkflowPanels?: boolean
  canReviewCorrections?: boolean
  showInspectionCorrections?: boolean
  hideImplementationHints?: boolean
  data?: MissionChecklistResponse
  loading: boolean
  error?: unknown
  canExecute?: boolean
  canAssess?: boolean
  canSelectForCustomer?: boolean
  resultStatus?: MissionResultApprovalStatus | null
  resultNote?: string | null
  resultKnown?: boolean
  refresh: () => void
  canAttach?: boolean
  canDetach?: boolean
  loadEvidenceCandidates?: EvidenceCandidateLoader
  attachEvidenceCandidate?: (
    media: EvidenceCandidate,
    item: MissionChecklistExecution,
  ) => Promise<unknown>
  attachEvidenceCandidates?: (
    media: EvidenceCandidate[],
    item: MissionChecklistExecution,
  ) => Promise<unknown>
  evidenceDetached?: (executionId: string, mediaId: string) => Promise<void>
  /** Dense acceptance panel: one line per item, only the active item expands. */
  compact?: boolean
  /** Optional heading for a compact checklist embedded in another workflow. */
  compactTitle?: string
  /** Names used to attribute checklist updates to assigned Mission staff. */
  staffNamesById?: Record<string, string>
  /** Hide assessment details and assessment blockers in execution-only views. */
  hideAssessment?: boolean
  /** Restrict execution edits to the current status or marking the item complete. */
  completionOnly?: boolean
  /** Additional completion gate for correction workflows; never changes execution data. */
  completionReadiness?: Readonly<Record<string, boolean>>
  evidenceRejections?: ChecklistEvidenceRejections
  /** Acceptance view that reviews evidence and edits only the assessment. */
  assessmentOnly?: boolean
  /** Read-only preview shown before the pilot accepts the mission. */
  preview?: boolean
  /** Contextual calm notice shown when a screen hosts the checklist strictly for reference. */
  readOnlyNotice?: string
  /** Triggered by correction workflows to scroll to and open a checklist row. */
  focusRequest?: { executionId?: string; nonce: number } | null
}) {
  const { lang, t } = useI18n(monitoringChecklistMessages)
  const assessments = assessmentLabels[lang]
  const finalReady = data ? checklistReadyForInspection(data) : false
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    if (!focusRequest || !data?.executions?.length) return
    const target =
      (focusRequest.executionId &&
        data.executions.find((row) => row.id === focusRequest.executionId)) ??
      data.executions.find((row) => row.assessmentStatus !== 'COMPLIANT') ??
      data.executions[0]
    if (!target) return
    setOpenId(target.id)
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(
        `monitoring-checklist-item-${missionId}-${target.id}`,
      )
      element?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
      const trigger = element?.querySelector<HTMLButtonElement>('button.mc-row')
      trigger?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [focusRequest, data?.executions, missionId])
  const locked =
    resultStatus === 'PENDING_MANAGER_APPROVAL' || resultStatus === 'APPROVED'
  const canEditExecution =
    canExecute &&
    !assessmentOnly &&
    resultKnown &&
    !locked &&
    !loading &&
    !error
  const canEditAssessment =
    canAssess && !hideAssessment && resultKnown && !locked && !loading && !error
  // Keep capability separate from refresh state so AI results and draft choices stay mounted.
  // The evidence panel blocks mutations while the latest permissions are being fetched.
  const canEditCustomerSelection = (item: MissionChecklistExecution) =>
    !hideAssessment &&
    !item.fulfilledByMissionId &&
    item.assessmentStatus === 'COMPLIANT' &&
    resultKnown &&
    (item.customerSelectionEditable ??
      (canAssess && canSelectForCustomer && !locked))
  const editable = canEditExecution || canEditAssessment
  const evidenceShortfalls = new Set(data?.evidenceQuantity?.checklists.map(row => row.checklistId) ?? [])
  const evidenceStage = hideAssessment || (canExecute || canAttach) && !canAssess && !canSelectForCustomer
  const rows = [...(data?.executions ?? [])].map(row => evidenceStage && evidenceShortfalls.has(row.orderChecklistItemId) ? {
    ...row, evidenceReady: false, evidenceRequirementSatisfied: false,
    blockingReasons: [...(row.blockingReasons ?? []), 'EVIDENCE_MEDIA_QUANTITY_NOT_MET' as const],
  } : row).sort(
    (a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id),
  )
  const displayStatus = (row: MissionChecklistExecution): ChecklistExecutionStatus => evidenceStage && row.executionStatus === 'COMPLETED' && evidenceShortfalls.has(row.orderChecklistItemId)
    ? 'IN_PROGRESS' : completionReadiness
    ? completionReadiness[row.id] === true && row.evidenceReady === true && row.executionStatus === 'COMPLETED'
      ? 'COMPLETED' : 'IN_PROGRESS'
    : row.executionStatus
  const firstTodo = rows.find((row) => !row.fulfilledByMissionId && (assessmentOnly && !completionReadiness ? row.assessmentStatus === 'NOT_ASSESSED' : !terminal(displayStatus(row))))
  const assessed = rows.filter(
    (row) => Boolean(row.fulfilledByMissionId) || row.assessmentStatus !== 'NOT_ASSESSED',
  ).length
  const done = assessmentOnly && !completionReadiness
    ? assessed
    : rows.filter((row) => Boolean(row.fulfilledByMissionId) || terminal(displayStatus(row))).length
  const attachedEvidence = new Set(
    rows.flatMap((row) => (row.evidence ?? []).map((item) => item.evidenceId)),
  ).size
  const checklistEvidenceReady =
    data?.checklistEvidenceReady ?? data?.readyForSubmission ?? false
  const readinessNotMet = data
    ? hideAssessment
      ? data.checklistEvidenceReady === false
      : !data.readyForSubmission
    : false
  if (compact) {
    const progressCount = assessmentOnly && !completionReadiness ? assessed : done
    const activeId =
      openId && rows.some((row) => row.id === openId) ? openId : null
    const canChange =
      canAssess || canSelectForCustomer || assessmentOnly
        ? finalReady
        : hideAssessment
          ? checklistEvidenceReady
          : data?.readyForSubmission === true
    return (
      <section
        className="monitoring-checklist odm-card is-compact"
        aria-label={compactTitle ?? t.inspectionChecklist}
      >
        <header>
          <h2>{compactTitle ?? t.inspectionChecklist}</h2>
          <span
            className="mc-count"
            title={assessmentOnly && !completionReadiness ? t.assessmentProgress : t.executionProgress}
          >
            {progressCount} / {rows.length}{' '}
            {assessmentOnly && !completionReadiness ? t.assessedItems : t.completedItems}
            <small>
              {attachedEvidence}{' '}
              {t.attachedEvidence}
            </small>
          </span>
        </header>
        <div className="mc-progress" aria-hidden="true">
          <span
            style={{
              width: rows.length
                ? `${(progressCount / rows.length) * 100}%`
                : '0%',
            }}
          />
        </div>
        {loading && !data && (
          <p role="status" className="mc-note">
            {t.loading}{' '}
          </p>
        )}
        {error ? (
          <div role="alert" className="mc-note is-danger">
            <p>{monitoringErrorMessage(error)}</p>
            <button type="button" className="odm-btn" onClick={refresh}>
              {t.retry}{' '}
            </button>
          </div>
        ) : null}
        {data ? (
          <>
            {resultStatus === 'REJECTED' && (
              <p className="mc-note is-warn">
                {t.resultRejected} {resultNote ? `: ${resultNote}` : ''}
              </p>
            )}
            {data.legacySnapshot && <p className="mc-note">{t.legacy} </p>}
            {!rows.length && <p className="mc-note">{t.empty}</p>}
            {!hideImplementationHints && !editable && rows.length > 0 && (
              <p className={`mc-note${readOnlyNotice ? ' is-info' : ''}`}>
                {readOnlyNotice ?? (locked ? t.readOnlyLocked : t.readOnlyDenied)}
              </p>
            )}
            {rows.length > 0 && data.blockingReasons?.includes('CUSTOMER_MEDIA_ALREADY_SELECTED') ? (
              <p className="mc-note is-danger" role="alert">
                {t.duplicateDeliveryMedia}
              </p>
            ) : rows.length > 0 && data.blockingReasons?.includes('DELIVERY_MEDIA_QUANTITY_NOT_MET') && assessmentOnly ? (
              <p className="mc-note is-warn" role="alert">
                {t.deliveryQuantityNotMet}
              </p>
            ) : null}
            {!canChange &&
              done === rows.length &&
              rows.length > 0 &&
              !data.readyForSubmission && (
                <p className="mc-note is-warn" role="alert">
                  {t.serverNotReady}{' '}
                </p>
              )}
          </>
        ) : null}
        {data && rows.length > 0 && (() => {
          const { groups: compactGroups, hasObjectGroups } =
            groupChecklistsByObject(rows)
          const rowIndexById = new Map(rows.map((r, i) => [r.id, i]))
          const renderCompactRow = (item: MissionChecklistExecution) => {
            const index = rowIndexById.get(item.id) ?? 0
            const open = item.id === activeId
            const updatedBy = item.lastModifiedBy
              ? staffNamesById?.[item.lastModifiedBy]
              : undefined
            const finished = terminal(displayStatus(item))
            const tone = completionReadiness ? (finished ? 'is-done' : item.id === firstTodo?.id ? 'is-current' : '') : item.fulfilledByMissionId ? 'is-done' : assessmentOnly
              ? item.assessmentStatus === 'COMPLIANT'
                ? 'is-done'
                : item.assessmentStatus === 'NON_COMPLIANT' || item.executionStatus === 'UNABLE_TO_VERIFY'
                  ? 'is-unable'
                  : item.id === firstTodo?.id
                    ? 'is-current'
                    : ''
              : item.executionStatus === 'UNABLE_TO_VERIFY'
                ? 'is-unable'
                : finished
                  ? 'is-done'
                  : item.id === firstTodo?.id
                    ? 'is-current'
                    : ''
            const badge = item.fulfilledByMissionId
              ? { label: t.fulfilledStatus, className: 'is-done' }
              : completionReadiness
                ? executionBadge(displayStatus(item))
                : assessmentOnly && !hideAssessment && (canAssess || item.assessmentStatus !== 'NOT_ASSESSED')
                  ? item.executionStatus === 'UNABLE_TO_VERIFY' && item.assessmentStatus === 'NOT_ASSESSED'
                    ? { label: t.unableBadge, className: 'is-danger' }
                    : tone === 'is-current'
                      ? { label: t.needsAssessment, className: 'is-todo' }
                      : tone === 'is-unable'
                        ? { label: t.nonCompliant, className: 'is-danger' }
                        : null
                  : executionBadge(displayStatus(item))
            const evidenceSummary = item.fulfilledByMissionId ? null : checklistEvidenceSummary(item)
            return (
              <li
                key={`evidence:${missionId}:${item.id}`}
                id={`monitoring-checklist-item-${missionId}-${item.id}`}
                className={`mc-item ${tone}${open ? ' is-open' : ''}`}
              >
                <button
                  type="button"
                  className="mc-row"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? '' : item.id)}
                >
                  <span className="mc-mark" aria-hidden="true">
                    {tone === 'is-done'
                      ? '✓'
                      : tone === 'is-unable'
                        ? '!'
                        : index + 1}
                  </span>
                  <span className="mc-text">
                    <span className="mc-title-row">
                      <span className="mc-title">{item.content}</span>
                      {!hasObjectGroups && item.objectName?.trim() ? (
                        <span className="mc-object-tag">{item.objectName}</span>
                      ) : null}
                    </span>
                    {item.fulfilledByMissionId && <small className="mc-sub">{t.fulfilledVia(item.fulfilledByMissionCode)}</small>}
                    {!item.fulfilledByMissionId && <span className="mc-sub">
                      {assessmentOnly && !hideAssessment && !completionReadiness && (canAssess || item.assessmentStatus !== 'NOT_ASSESSED')
                        ? assessments[item.assessmentStatus]
                        : statusLabel(displayStatus(item))}
                      {evidenceSummary ? ` · ${evidenceSummary}` : null}
                      {!item.fulfilledByMissionId && item.executionStatus !== 'UNABLE_TO_VERIFY' &&
                        evidenceShortfall(item) > 0 && (
                          <>
                            {' '}{t.missingPrefix} {evidenceShortfall(item)}
                          </>
                        )}
                      {item.blockingReasons?.includes(
                        'EVIDENCE_TYPE_NOT_ELIGIBLE',
                      ) && t.wrongMediaType}
                      {updatedBy
                        ? ` · ${lang === 'vi' ? t.updatedBy : 'Updated by'} ${updatedBy}`
                        : null}
                      {item.updatedAt
                        ? ` · ${formatUpdated(item.updatedAt)}`
                        : null}
                    </span>}
                  </span>
                  {badge && (
                    <span className={`mc-chip ${badge.className}`}>
                      {badge.label}
                    </span>
                  )}
                  <span className="mc-caret" aria-hidden="true" />
                </button>
                {open && (
                  <div className={`mc-detail${assessmentOnly ? ' is-inspection-review' : ''}`}>
                    <div className="mc-detail-guidance-grid">
                      {renderCustomerRequest(item)}
                      <ChecklistGuidance
                        guidance={item}
                        defaultOpen={!assessmentOnly}
                        summaryLabel={lang === 'vi' ? 'Hướng dẫn của Quản lý' : 'Manager instructions'}
                        sectionLabels={{
                          description: lang === 'vi' ? 'Lưu ý thực hiện' : 'Execution notes',
                        }}
                        showEmpty={false}
                      />
                    </div>
                    <SupplementFulfillment item={item}>
                  <ChecklistExecutionItem
                      key={`${missionId}:${item.id}`}
                      item={item}
                      missionId={missionId}
                      canExecute={canEditExecution && !item.fulfilledByMissionId}
                      canAssess={canEditAssessment && !item.fulfilledByMissionId}
                      hideAssessment={hideAssessment}
                      completionOnly={completionOnly}
                      assessmentOnly={assessmentOnly}
                      completeOnAssessment={
                        assessmentOnly && canEditAssessment
                      }
                      rejected={resultStatus === 'REJECTED'}
                      refresh={refresh}
                      compact
                    />
                    <ChecklistEvidencePanel
                      rejection={evidenceRejections?.[item.id]}
                    selectionRows={rows}
                    inspectionView={assessmentOnly || canAssess || canSelectForCustomer}
                    canSelectForCustomer={canEditCustomerSelection(item)}
                    refreshing={loading || Boolean(error)}
                      missionId={missionId}
                      item={item}
                      canAttach={
                        canAttach && (!evidenceStage || item.executionStatus !== 'PENDING') && !item.fulfilledByMissionId &&
                        resultKnown &&
                        !locked
                      }
                      canDetach={
                        canDetach && !item.fulfilledByMissionId &&
                        resultKnown &&
                        !locked &&
                        !loading &&
                        !error
                      }
                      hideAssessmentRequirement={hideAssessment}
                      refresh={refresh}
                      loadCandidates={loadEvidenceCandidates}
                      attachCandidate={attachEvidenceCandidate}
                      attachCandidates={attachEvidenceCandidates}
                      evidenceDetached={evidenceDetached}
                      compact
                    />
                    </SupplementFulfillment>
                    {item.updatedAt && (
                      <small className="mc-updated">
                        {lang === 'vi' ? t.updated : 'Updated'}{' '}
                        {formatUpdated(item.updatedAt)}
                      </small>
                    )}
                  </div>
                )}
              </li>
            )
          }

          if (!hasObjectGroups) {
            return <ol className="mc-list">{rows.map(renderCompactRow)}</ol>
          }

          return (
            <div className="mc-compact-groups">
              {compactGroups.map((group) => (
                <details open key={group.key} className="mc-compact-group">
                  <summary className="mc-compact-group-head">
                    <strong>
                      {group.label ||
                        (lang === 'vi' ? 'Hạng mục chung' : 'General items')}
                    </strong>
                    <span className="mc-compact-group-right">
                      <span className="mc-preview-group-count">
                        {group.rows.length}{' '}
                        {lang === 'vi' ? 'hạng mục' : 'items'}
                      </span>
                      <DownOutlined aria-hidden="true" className="mc-compact-group-caret" />
                    </span>
                  </summary>
                  <ol className="mc-list">{group.rows.map(renderCompactRow)}</ol>
                </details>
              ))}
            </div>
          )
        })()}
      </section>
    )
  }
  if (preview) {
    const { groups: groupedPreviewRows, hasObjectGroups } =
      groupChecklistsByObject(rows)

    return (
      <div className="monitoring-checklist mc-preview" aria-label={t.results}>
        <div className="mc-preview-notice" role="note">
          <strong>{t.previewLocked}</strong>
          <span>{t.previewHint} </span>
        </div>
        {loading && !data && <p role="status">{t.loading}</p>}
        {error ? (
          <div role="alert">
            <p>{monitoringErrorMessage(error)}</p>
            <button type="button" className="odm-btn" onClick={refresh}>
              {t.retry}{' '}
            </button>
          </div>
        ) : null}
        {data && !rows.length && !loading && <p>{t.empty}</p>}
        {data && rows.length > 0 && (
          <div className="mc-preview-groups">
            {groupedPreviewRows.map((group) => (
              <div key={group.key} className="mc-preview-group">
                {hasObjectGroups ? (
                  <div className="mc-preview-group-head">
                    <strong>
                      {group.label ||
                        (lang === 'vi' ? 'Hạng mục chung' : 'General items')}
                    </strong>
                    <span className="mc-preview-group-count">
                      {group.rows.length}{' '}
                      {lang === 'vi' ? 'hạng mục' : 'items'}
                    </span>
                  </div>
                ) : null}
                <ol className="mc-preview-list">
                  {group.rows.map((item, idx) => {
                    const evidenceSummary = checklistEvidenceSummary(item)
                    return (
                      <li key={`preview:${missionId}:${item.id}`}>
                        <span className="mc-preview-mark" aria-hidden="true">
                          {idx + 1}
                        </span>
                        <div className="mc-preview-text">
                          <div className="mc-preview-item-head">
                            <strong>{item.content}</strong>
                            <span className="mc-preview-media">
                              {evidenceSummary ||
                                `${lang === 'vi' ? t.minimumEvidence : 'Minimum evidence:'} ${item.minimumEvidenceCount ?? 0}`}
                            </span>
                          </div>
                          {renderCustomerRequest(item)}
                          <ChecklistGuidance
                            guidance={item}
                            showEmpty={false}
                            defaultOpen
                          />
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <section className="monitoring-checklist odm-card" aria-label={t.results}>
      <header>
        <div>
          <h2>{t.results}</h2>
          {!hideImplementationHints && <p>{t.description}</p>}
        </div>
        <button
          type="button"
          className="odm-btn mc-reload-btn"
          onClick={refresh}
          disabled={loading}
          title={t.reloadHint}
        >
          <ReloadOutlined aria-hidden="true" />
          {t.reload}
        </button>
      </header>
      {loading && !data && <p role="status">{t.loadingResult}</p>}
      {error ? (
        <div role="alert">
          <p>{monitoringErrorMessage(error)}</p>
          <button type="button" className="odm-btn" onClick={refresh}>
            {t.retry}{' '}
          </button>
        </div>
      ) : null}
      {data ? (
        <>
          <div
            className={`monitoring-summary${finalReady ? ' is-ready' : ''}`}
            role="status"
          >
            <div className="monitoring-summary__top">
              <div className="monitoring-summary__headline">
                <strong>
                  {lang === 'vi'
                    ? finalReady
                      ? t.ready
                      : t.notReadyForInspection
                    : finalReady
                      ? 'Ready for inspection'
                      : 'Not ready for inspection'}
                </strong>
                <span>
                  {done} / {rows.length} {t.terminalItems} {rows.length - done}{' '}
                  {t.remainingItems}
                </span>
              </div>
              {resultStatus ? (
                <span
                  className={`mc-chip ${
                    resultStatus === 'APPROVED'
                      ? 'is-done'
                      : resultStatus === 'REJECTED'
                        ? 'is-danger'
                        : resultStatus === 'PENDING_MANAGER_APPROVAL'
                          ? 'is-active'
                          : 'is-todo'
                  }`}
                >
                  {
                    {
                      DRAFT: t.draft,
                      PENDING_MANAGER_APPROVAL: t.awaitingInspection,
                      APPROVED: t.approved,
                      REJECTED: t.rejectedEditable,
                    }[resultStatus]
                  }
                </span>
              ) : null}
            </div>
            <span
              className="monitoring-progress"
              aria-hidden="true"
              style={{
                ['--p' as string]: rows.length
                  ? `${(done / rows.length) * 100}%`
                  : '0%',
              }}
            />
          </div>
          {((!rows.length && (data.blockingReasons?.length ?? 0) > 0) ||
            (resultStatus === 'REJECTED' && resultNote) ||
            (readinessNotMet && done === rows.length) ||
            data.legacySnapshot ||
            !rows.length ||
            !hideImplementationHints) ? (
            <div className="monitoring-notes">
              {!rows.length &&
                data.blockingReasons?.map((reason) => (
                  <p key={reason} role="status" className="is-warn">
                    {getEvidenceReason(reason, lang)}
                  </p>
                ))}
              {resultStatus === 'REJECTED' && resultNote && (
                <p>
                  {t.managerNote} {resultNote}
                </p>
              )}
              {readinessNotMet && done === rows.length && (
                <p role="alert" className="is-warn">
                  {t.serverNotReady}{' '}
                </p>
              )}
              {data.legacySnapshot && <p>{t.legacyFull} </p>}
              {!rows.length && <p>{t.empty}</p>}
              {!hideImplementationHints && (
                <p className="monitoring-hint">
                  {locked
                    ? t.readOnlyLocked
                    : editable
                      ? t.editable
                      : t.notStartedHint}
                </p>
              )}
            </div>
          ) : null}
        </>
      ) : null}
      {data &&
        (() => {
          const { groups: expandedGroups, hasObjectGroups } =
            groupChecklistsByObject(rows)
          let globalIdx = 0
          const renderExpandedRow = (
            item: MissionChecklistExecution,
          ) => {
            const index = globalIdx++
            const open = item.id === openId
            const finished = terminal(displayStatus(item))
            const tone = completionReadiness ? (finished ? 'is-done' : item.id === firstTodo?.id ? 'is-current' : '') : item.fulfilledByMissionId ? 'is-done' : assessmentOnly
              ? item.assessmentStatus === 'COMPLIANT'
                ? 'is-done'
                : item.assessmentStatus === 'NON_COMPLIANT' || item.executionStatus === 'UNABLE_TO_VERIFY'
                  ? 'is-unable'
                  : item.id === firstTodo?.id
                    ? 'is-current'
                    : ''
              : item.executionStatus === 'UNABLE_TO_VERIFY'
                ? 'is-unable'
                : finished
                  ? 'is-done'
                  : item.id === firstTodo?.id
                    ? 'is-current'
                    : ''
            const badge = item.fulfilledByMissionId
              ? { label: t.fulfilledStatus, className: 'is-done' }
              : completionReadiness
                ? executionBadge(displayStatus(item))
                : assessmentOnly && !hideAssessment && (canAssess || item.assessmentStatus !== 'NOT_ASSESSED')
                  ? item.executionStatus === 'UNABLE_TO_VERIFY' && item.assessmentStatus === 'NOT_ASSESSED'
                    ? { label: t.unableBadge, className: 'is-danger' }
                    : tone === 'is-current'
                      ? { label: t.needsAssessment, className: 'is-todo' }
                      : tone === 'is-unable'
                        ? { label: t.nonCompliant, className: 'is-danger' }
                        : null
                  : executionBadge(displayStatus(item))
            const evidenceSummary = item.fulfilledByMissionId ? null : checklistEvidenceSummary(item)
            return (
              <li
                key={`evidence:${missionId}:${item.id}`}
                className={`mc-item ${tone}${open ? ' is-open' : ''}`}
              >
                <button
                  type="button"
                  className="mc-row"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : item.id)}
                >
                  <span className="mc-mark" aria-hidden="true">
                    {tone === 'is-done'
                      ? '✓'
                      : tone === 'is-unable'
                        ? '!'
                        : index + 1}
                  </span>
                  <span className="mc-text">
                    <span className="mc-title">{item.content}</span>
                      {item.fulfilledByMissionId && <small className="mc-sub">{t.fulfilledVia(item.fulfilledByMissionCode)}</small>}
                    {!item.fulfilledByMissionId && <span className="mc-sub">
                      {assessmentOnly && !hideAssessment && !completionReadiness && (canAssess || item.assessmentStatus !== 'NOT_ASSESSED')
                        ? assessments[item.assessmentStatus]
                        : statusLabel(displayStatus(item))}
                      {evidenceSummary ? ` · ${evidenceSummary}` : null}
                      {!item.fulfilledByMissionId && item.executionStatus !== 'UNABLE_TO_VERIFY' &&
                        evidenceShortfall(item) > 0 &&
                        t.missing(evidenceShortfall(item))}
                    </span>}
                  </span>
                  {badge && (
                    <span className={`mc-chip ${badge.className}`}>
                      {badge.label}
                    </span>
                  )}
                  <span className="mc-caret" aria-hidden="true" />
                </button>
                {open && (
                  <div className={`mc-detail${assessmentOnly ? ' is-inspection-review' : ''}`}>
                    <SupplementFulfillment item={item}>
                    <ChecklistExecutionItem
                      key={`${missionId}:${item.id}`}
                      item={item}
                      missionId={missionId}
                      canExecute={canEditExecution && !item.fulfilledByMissionId}
                      canAssess={canEditAssessment && !item.fulfilledByMissionId}
                      hideAssessment={hideAssessment}
                      completionOnly={completionOnly}
                      assessmentOnly={assessmentOnly}
                      completeOnAssessment={assessmentOnly && canEditAssessment}
                      rejected={resultStatus === 'REJECTED'}
                      refresh={refresh}
                    />
                    <ChecklistEvidencePanel
                      rejection={evidenceRejections?.[item.id]}
                      selectionRows={rows}
                      inspectionView={assessmentOnly || canAssess || canSelectForCustomer}
                        canSelectForCustomer={canEditCustomerSelection(item)}
                        refreshing={loading || Boolean(error)}
                      missionId={missionId}
                      item={item}
                      canAttach={
                        canAttach && (!evidenceStage || item.executionStatus !== 'PENDING') && !item.fulfilledByMissionId &&
                        resultKnown &&
                        !locked
                      }
                      canDetach={
                        canDetach && !item.fulfilledByMissionId &&
                        resultKnown &&
                        !locked &&
                        !loading &&
                        !error
                      }
                      hideAssessmentRequirement={hideAssessment}
                      refresh={refresh}
                      loadCandidates={loadEvidenceCandidates}
                      attachCandidate={attachEvidenceCandidate}
                      attachCandidates={attachEvidenceCandidates}
                      evidenceDetached={evidenceDetached}
                    />
                    </SupplementFulfillment>
                  </div>
                )}
              </li>
            )
          }

          if (!hasObjectGroups) {
            return (
              <ol className="mc-list mc-list--expanded">
                {rows.map(renderExpandedRow)}
              </ol>
            )
          }

          return (
            <div className="mc-compact-groups">
              {expandedGroups.map((group) => (
                <details open key={group.key} className="mc-compact-group">
                  <summary className="mc-compact-group-head">
                    <strong>
                      {group.label ||
                        (lang === 'vi' ? 'Hạng mục chung' : 'General items')}
                    </strong>
                    <span className="mc-compact-group-right">
                      <span className="mc-preview-group-count">
                        {group.rows.length}{' '}
                        {lang === 'vi' ? 'hạng mục' : 'items'}
                      </span>
                      <DownOutlined aria-hidden="true" className="mc-compact-group-caret" />
                    </span>
                  </summary>
                  <ol className="mc-list">{group.rows.map(renderExpandedRow)}</ol>
                </details>
              ))}
            </div>
          )
        })()}
    </section>
  )
}

function ChecklistExecutionItem({
  item,
  missionId,
  canExecute,
  canAssess,
  rejected,
  refresh,
  compact = false,
  hideAssessment = false,
  completionOnly = false,
  assessmentOnly = false,
  completeOnAssessment = false,
}: {
  item: MissionChecklistExecution
  missionId: string
  canExecute: boolean
  canAssess: boolean
  rejected: boolean
  refresh: () => void
  compact?: boolean
  hideAssessment?: boolean
  completionOnly?: boolean
  assessmentOnly?: boolean
  completeOnAssessment?: boolean
}) {
  const canChangeStatus = allowedExecutionStatuses(item.executionStatus, rejected).some(
    next => next !== item.executionStatus && (!completionOnly || next === 'COMPLETED'),
  )
  const editable = canAssess || (canExecute && (!completionOnly || canChangeStatus))
  const [editing, setEditing] = useState(false)
  const [base, setBase] = useState(item)
  const [status, setStatus] = useState(item.executionStatus)
  const { lang, t } = useI18n(monitoringChecklistMessages)
  const assessments = assessmentLabels[lang]
  const [assessmentNote, setAssessmentNote] = useState(
    item.assessmentNote ?? '',
  )
  const [assessment, setAssessment] = useState(item.assessmentStatus)
  const [observation, setObservation] = useState(item.observation ?? '')
  const [reason, setReason] = useState(item.unableToVerifyReason ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<
    'reasonRequired' | 'assessmentReasonRequired' | 'maxLength' | { cause: unknown } | null
  >(null)
  const [conflict, setConflict] = useState(false)
  const statusOptions = allowedExecutionStatuses(base.executionStatus, rejected)
  const visibleStatusOptions = completionOnly
    ? statusOptions.filter(
        (value) => value === base.executionStatus || value === 'COMPLETED',
      )
    : statusOptions
  const assessmentHelp =
    lang === 'vi'
      ? t.assessmentHelp
      : 'Accept the work performed, rather than assess the facility condition. Non-compliant work needs fixes before inspection can be confirmed.'
  const noteErrorId = useId()
  const reasonInputId = useId()
  const reasonErrorId = useId()
  const observationInputId = useId()
  const noteInvalid = error === 'assessmentReasonRequired'
  const reasonInvalid = error === 'reasonRequired'
  const noteEditor = canAssess && (
    <div className="mc-inspection-note-field">
      <label>
        {lang === 'vi' ? t.inspectionNote : 'Inspection note'}
        <textarea
          maxLength={2000}
          value={assessmentNote}
          aria-invalid={noteInvalid}
          aria-describedby={noteInvalid ? noteErrorId : undefined}
          onChange={(event) => {
            setAssessmentNote(event.target.value)
            if (noteInvalid && event.target.value.trim()) setError(null)
          }}
        />
      </label>
      {noteInvalid && (
        <p id={noteErrorId} role="alert" className="mc-note-validation">
          <InfoCircleOutlined aria-hidden="true" />
          <span>{t.assessmentReasonRequired}</span>
        </p>
      )}
    </div>
  )
  const savedNote = item.assessmentNote && (
    <p>
      <strong>
        {lang === 'vi' ? t.inspectionNoteLabel : 'Inspection note:'}
      </strong>{' '}
      {item.assessmentNote}
    </p>
  )
  function reset() {
    setBase(item)
    setStatus(item.executionStatus)
    setAssessment(item.assessmentStatus)
    setAssessmentNote(item.assessmentNote ?? '')
    setObservation(item.observation ?? '')
    setReason(item.unableToVerifyReason ?? '')
    setConflict(false)
    setError(null)
  }
  const vi = lang === 'vi'
  const actionNames = {
    PENDING: vi ? 'Đặt lại' : 'Reset',
    IN_PROGRESS: item.executionStatus === 'PENDING' ? (vi ? 'Bắt đầu' : 'Start') : (vi ? 'Tiếp tục thực hiện' : 'Resume'),
    COMPLETED: vi ? 'Hoàn thành' : 'Complete',
    UNABLE_TO_VERIFY: vi ? 'Báo cáo không thể thực hiện' : 'Report unable to perform',
  }
  const executionActions = canExecute && visibleStatusOptions.length > 1 && (
    <div className="mc-exec-status-group">
      <Space wrap size={8}>
        {visibleStatusOptions.map(value => (
          <Button
            key={value}
            htmlType="button"
            aria-pressed={status === value}
            type={status === value ? 'primary' : 'default'}
            danger={value === 'UNABLE_TO_VERIFY'}
            icon={
              value === 'UNABLE_TO_VERIFY' ? (
                <ExclamationCircleOutlined aria-hidden />
              ) : value === 'COMPLETED' ? (
                <CheckOutlined aria-hidden />
              ) : undefined
            }
            disabled={value === 'COMPLETED' && !item.evidenceRequirementSatisfied}
            onClick={() => {
              setStatus(value)
              setError(null)
              if (value !== 'UNABLE_TO_VERIFY') setReason('')
            }}
          >
            {value === base.executionStatus ? statusLabel(value) : actionNames[value]}
          </Button>
        ))}
      </Space>
    </div>
  )
  const unableReasonEditor = canExecute && !completionOnly && status === 'UNABLE_TO_VERIFY' && (
    <div className="mc-field">
      <div className="mc-field-head">
        <div className="mc-field-label">
          <label htmlFor={reasonInputId}>{t.unableReason}</label>
          <span className="mc-req" aria-hidden="true">*</span>
        </div>
        <small className="mc-counter">{reason.length} / 1000</small>
      </div>
      <textarea
        id={reasonInputId}
        aria-label={t.unableReason}
        aria-required="true"
        aria-invalid={reasonInvalid}
        aria-describedby={reasonInvalid ? reasonErrorId : undefined}
        placeholder={t.unableReasonPlaceholder}
        maxLength={1000}
        value={reason}
        onChange={(event) => {
          setReason(event.target.value)
          if (reasonInvalid && event.target.value.trim()) setError(null)
        }}
      />
      {reasonInvalid && (
        <p id={reasonErrorId} role="alert" className="mc-field-error">
          {t.reasonRequired}
        </p>
      )}
    </div>
  )
  const notesOnly = compact && canExecute && !canAssess && !completionOnly && !assessmentOnly &&
    item.executionStatus === 'COMPLETED' && !canChangeStatus
  const observationEditor = canExecute && (!compact || !completionOnly) && (
    <div className="mc-field">
      <div className="mc-field-head">
        <div className="mc-field-label">
          <label htmlFor={observationInputId}>
            {notesOnly ? t.note : t.observation}
          </label>
        </div>
        {!completionOnly && (
          <small className="mc-counter">{observation.length} / 2000</small>
        )}
      </div>
      <textarea
        id={observationInputId}
        aria-label={notesOnly ? t.note : t.observation}
        maxLength={2000}
        placeholder={t.observationPlaceholder}
        value={observation}
        onChange={(event) => setObservation(event.target.value)}
      />
    </div>
  )
  async function save(quick?: 'IN_PROGRESS' | 'COMPLETED') {
    const target = quick ?? status
    const current = quick ? item : base
    if (canExecute && target === 'COMPLETED' && !item.evidenceRequirementSatisfied) return
    if (!editable || busy || (!quick && conflict)) return
    if (canAssess && assessment === 'NON_COMPLIANT' && !assessmentNote.trim()) {
      setError('assessmentReasonRequired')
      return
    }
    if (canExecute && target === 'UNABLE_TO_VERIFY' && !reason.trim()) {
      setError('reasonRequired')
      return
    }
    if (
      observation.length > 2000 ||
      reason.length > 1000 ||
      assessmentNote.length > 2000
    ) {
      setError('maxLength')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const assessedExecutionStatus =
        completeOnAssessment &&
        assessment !== 'NOT_ASSESSED' &&
        current.executionStatus !== 'UNABLE_TO_VERIFY' &&
        !terminal(current.executionStatus)
          ? 'COMPLETED'
          : current.executionStatus
      const updated =
        await checklistExecutionApi.updateMissionChecklistExecution(
          missionId,
          item.id,
          {
            expectedVersion: current.version,
            executionStatus: canExecute ? target : assessedExecutionStatus,
            ...(canAssess ? { assessmentNote: assessmentNote.trim() } : {}),
            assessmentStatus: canAssess ? assessment : current.assessmentStatus,
            observation: canExecute && !quick ? observation.trim() : current.observation,
            unableToVerifyReason: canExecute
              ? target === 'UNABLE_TO_VERIFY'
                ? reason.trim()
                : null
              : current.unableToVerifyReason,
          },
        )
      setBase(updated)
      setEditing(false)
      refresh()
    } catch (cause) {
      setError({ cause })
      if (
        cause instanceof ApiError &&
        (cause.status === 409 || cause.code === 'CONCURRENT_UPDATE')
      )
        setConflict(true)
      // Never retry a mutation automatically. Refresh authority/versions after any rejected save.
      refresh()
    } finally {
      setBusy(false)
    }
  }
  const noteAction = item.observation?.trim()
    ? (vi ? 'Sửa ghi chú' : 'Edit note')
    : (vi ? 'Thêm ghi chú' : 'Add note')
  const hasStaffToolbar =
    compact && canExecute && !canAssess && !completionOnly && !terminal(item.executionStatus)
  const staffReportOpen = hasStaffToolbar && editing && status === 'UNABLE_TO_VERIFY'
  const staffNotesOpen = hasStaffToolbar && editing && status !== 'UNABLE_TO_VERIFY'
  const staffActions = hasStaffToolbar && (
    <div className="mc-staff-actions">
      {item.executionStatus === 'IN_PROGRESS' && !item.evidenceRequirementSatisfied && (
        <span>{vi ? 'Gắn đủ bằng chứng theo yêu cầu để hoàn thành mục này.' : 'Attach the required evidence to finish this item.'}</span>
      )}
      <div className="mc-staff-toolbar">
        {item.executionStatus === 'IN_PROGRESS' && (
          <Button
            type={staffReportOpen ? 'primary' : 'text'}
            danger
            aria-expanded={staffReportOpen}
            icon={<ExclamationCircleOutlined aria-hidden />}
            disabled={busy}
            onClick={() => {
              if (staffReportOpen) {
                reset()
                setEditing(false)
              } else {
                reset()
                setStatus('UNABLE_TO_VERIFY')
                setEditing(true)
              }
            }}
          >
            {actionNames.UNABLE_TO_VERIFY}
          </Button>
        )}
        <Button
          type={staffNotesOpen ? 'primary' : 'default'}
          ghost={staffNotesOpen}
          aria-expanded={staffNotesOpen}
          icon={<EditOutlined aria-hidden />}
          disabled={busy}
          onClick={() => {
            if (staffNotesOpen) {
              reset()
              setEditing(false)
            } else {
              reset()
              setStatus(item.executionStatus)
              setEditing(true)
            }
          }}
        >
          {vi ? 'Ghi chú' : 'Notes'}
        </Button>
        {item.executionStatus === 'PENDING'
          ? <Button type="primary" loading={busy} onClick={() => save('IN_PROGRESS')}>{actionNames.IN_PROGRESS}</Button>
          : <Button type="primary" icon={<CheckOutlined aria-hidden />} loading={busy} disabled={!item.evidenceRequirementSatisfied}
              onClick={() => save('COMPLETED')}>{actionNames.COMPLETED}</Button>}
      </div>
    </div>
  )
  if (compact) {
    if (assessmentOnly && !editable && !editing && !savedNote && !error) {
      return null
    }
    if (
      !assessmentOnly &&
      !editable &&
      !editing &&
      !savedNote &&
      !item.observation &&
      !item.unableToVerifyReason &&
      !error
    ) {
      return null
    }
    return (
      <div className={`monitoring-item mc-item-body${assessmentOnly ? ' is-assessment-review' : ''}`}>
        {assessmentOnly && !hideAssessment && (
          <header className="mc-assessment-heading">
            <div>
              <h4>{lang === 'vi' ? 'Đánh giá kết quả' : 'Assess the result'}</h4>
              {editing && (
                <p>{lang === 'vi' ? 'Đối chiếu kết quả thực hiện với yêu cầu của hạng mục.' : 'Compare the work result against this checklist requirement.'}</p>
              )}
            </div>
            <span className={`mc-assessment-state is-${item.assessmentStatus.toLowerCase()}`}>{assessments[item.assessmentStatus]}</span>
          </header>
        )}
        {error &&
          error !== 'assessmentReasonRequired' &&
          !(editing && status === 'UNABLE_TO_VERIFY' && error === 'reasonRequired') && (
          <p className="mc-feedback" role="alert">
            {typeof error === 'string'
              ? t[error]
              : monitoringErrorMessage(error.cause)}
          </p>
        )}
        {notesOnly && (
          <div className="mc-completed-report">
            <span className="mc-completed-status"><CheckOutlined aria-hidden /> {statusLabel(item.executionStatus)}</span>
            {!editing && (
              <Button type="link" aria-label={noteAction} icon={<EditOutlined aria-hidden />} onClick={() => {
                reset()
                setEditing(true)
              }}>{noteAction}</Button>
            )}
          </div>
        )}
        {(!editing || hasStaffToolbar) && (
          <>
            {!hideAssessment && savedNote}
            <dl className="mc-fields">
              {!assessmentOnly && !notesOnly && (
                <div>
                  <dt>{t.status}</dt>
                  <dd>{statusLabel(item.executionStatus)}</dd>
                </div>
              )}
              {!hideAssessment && !assessmentOnly && (
                <div>
                  <dt>{t.assessment}</dt>
                  <dd>{assessments[item.assessmentStatus]}</dd>
                </div>
              )}
              {!assessmentOnly && !completionOnly && !editing && item.observation && (
                <div className="is-wide">
                  <dt>{t.note}</dt>
                  <dd>{item.observation}</dd>
                </div>
              )}
              {!completionOnly &&
                !editing &&
                item.unableToVerifyReason && (
                  <div className="is-wide">
                    <dt>{t.unableReason}</dt>
                    <dd>{item.unableToVerifyReason}</dd>
                  </div>
                )}
            </dl>
            {staffActions}
            {editable && !staffActions && !notesOnly && (
              <button
                type="button"
                className="mc-edit"
                onClick={() => {
                  reset()
                  setEditing(true)
                }}
              >
                {lang === 'vi'
                  ? assessmentOnly
                    ? t.assessment
                    : completionOnly
                      ? t.updateStatus
                      : t.edit
                  : assessmentOnly
                    ? 'Assess work'
                    : completionOnly
                      ? 'Update status'
                      : 'Edit'}
              </button>
            )}
          </>
        )}
        {editing && (
          <form
            className={`mc-form${hasStaffToolbar ? ' mc-inline-form' : ''}`}
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            <fieldset disabled={!editable || busy}>
              {!hasStaffToolbar && executionActions}
              {canAssess && (
                <label>
                  {lang === 'vi' ? t.inspectionAssessment : 'Work acceptance'}
                  <select
                    value={assessment}
                    onChange={(event) => {
                      setAssessment(event.target.value as ChecklistAssessmentStatus)
                      if (event.target.value !== 'NON_COMPLIANT' && noteInvalid) setError(null)
                    }}
                  >
                    {(
                      Object.keys(assessments) as ChecklistAssessmentStatus[]
                    )
                      .filter(
                        (value) =>
                          !(
                            item.executionStatus === 'UNABLE_TO_VERIFY' &&
                            value === 'COMPLIANT'
                          ),
                      )
                      .map((value) => (
                        <option key={value} value={value}>
                          {assessments[value]}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {canAssess && <p className="mc-help">{assessmentHelp}</p>}
              {noteEditor}
              {hasStaffToolbar
                ? status === 'UNABLE_TO_VERIFY'
                  ? unableReasonEditor
                  : observationEditor
                : (
                  <>
                    {unableReasonEditor}
                    {observationEditor}
                  </>
                )}
              {conflict && (
                <div className="mc-conflict">
                  <span>{t.loadLatestHint}</span>
                  <button type="button" className="odm-btn mc-reload" onClick={reset}>
                    {t.loadLatest}
                  </button>
                </div>
              )}
              <div className="mc-form-actions">
                <button
                  type="button"
                  className="mc-cancel"
                  onClick={() => {
                    reset()
                    setEditing(false)
                  }}
                >
                  {t.cancel}
                </button>
                <button
                  className={`odm-btn ${status === 'UNABLE_TO_VERIFY' && !notesOnly ? 'odm-btn-danger' : 'odm-btn-p'}`}
                  type="submit"
                  disabled={conflict || busy}
                >
                  {notesOnly
                    ? vi
                      ? 'Lưu ghi chú'
                      : 'Save note'
                    : status === 'UNABLE_TO_VERIFY'
                      ? t.sendReport
                      : t.save}
                </button>
              </div>
            </fieldset>
          </form>
        )}
      </div>
    )
  }
  return (
    <div className="monitoring-item">
      {renderCustomerRequest(item)}
      <ChecklistGuidance
        guidance={item}
        collapsible={false}
        showEmpty={
          !item.customerRequestDescription?.trim() &&
          !(item.customerExpectedOutputs?.length) &&
          item.sourceType === 'CUSTOMER_CUSTOM'
        }
      />
      <div className="monitoring-meta">
        {!assessmentOnly && (
          <span className={`is-exec-${item.executionStatus.toLowerCase()}`}>
            {statusLabel(item.executionStatus)}
          </span>
        )}
        {!hideAssessment && item.assessmentStatus !== 'NOT_ASSESSED' && (
          <span className={`is-assess-${item.assessmentStatus.toLowerCase()}`}>
            {assessments[item.assessmentStatus]}
          </span>
        )}
      </div>
      {!hideAssessment && savedNote}
      {!assessmentOnly && !completionOnly && item.observation && (
        <p>
          <strong>{t.observationLabel}</strong> {item.observation}
        </p>
      )}
      {!assessmentOnly && !completionOnly && item.unableToVerifyReason && (
        <p>
          <strong>{t.unableReasonLabel}</strong> {item.unableToVerifyReason}
        </p>
      )}
      {item.updatedAt && (
        <small>
          {lang === 'vi' ? t.updated : 'Updated'}:{' '}
          {formatUpdated(item.updatedAt)}
        </small>
      )}
      {error &&
        error !== 'assessmentReasonRequired' &&
        !(editing && status === 'UNABLE_TO_VERIFY' && error === 'reasonRequired') && (
        <p className="mc-feedback" role="alert">
          {typeof error === 'string'
            ? t[error]
            : monitoringErrorMessage(error.cause)}
        </p>
      )}
      {!editing && staffActions}
      {editable && !editing && (
        <button
          type="button"
          className="odm-btn"
          onClick={() => {
            reset()
            setEditing(true)
          }}
        >
          {lang === 'vi' ? t.updateItem : 'Edit item'}
        </button>
      )}
      {editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <fieldset disabled={!editable || busy}>
            {executionActions}
            {canAssess && (
              <label>
                {lang === 'vi' ? t.inspectionAssessment : 'Work acceptance'}
                <select
                  value={assessment}
                  onChange={(event) => {
                    setAssessment(event.target.value as ChecklistAssessmentStatus)
                    if (event.target.value !== 'NON_COMPLIANT' && noteInvalid) setError(null)
                  }}
                >
                  {(
                    Object.keys(assessments) as ChecklistAssessmentStatus[]
                  ).map((value) => (
                    <option key={value} value={value}>
                      {assessments[value]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {canAssess && <small>{assessmentHelp}</small>}
            {noteEditor}
            {unableReasonEditor}
            {observationEditor}
            {conflict && (
              <div className="mc-conflict">
                  <span>{t.loadLatestHint}</span>
                  <button type="button" className="odm-btn mc-reload" onClick={reset}>
                    {t.loadLatest}
                  </button>
                </div>
            )}
            <div className="monitoring-actions mc-form-actions">
              <button
                className="mc-cancel"
                type="button"
                onClick={() => setEditing(false)}
              >
                {t.cancelEditing}
              </button>
              <button
                className={`odm-btn ${status === 'UNABLE_TO_VERIFY' ? 'odm-btn-danger' : 'odm-btn-p'}`}
                type="submit"
                disabled={conflict || busy}
              >
                {lang === 'vi' ? t.saveItem : 'Save item'}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  )
}

function SupplementFulfillment({ item, children }: { item: MissionChecklistExecution; children: ReactNode }) {
  const { t } = useI18n(monitoringChecklistMessages)
  if (!item.fulfilledByMissionId) return <>{children}</>
  return <div className="mc-fulfillment">
    <div className="mc-fulfillment-result" role="status">
      <span className="mc-fulfillment-check" aria-hidden="true">✓</span>
      <div><strong>{t.fulfilledStatus}</strong><p>{t.fulfilledVia(item.fulfilledByMissionCode)}</p><small>{t.fulfilledHint}</small></div>
    </div>
    <details className="mc-fulfillment-history">
      <summary>{t.fulfilledHistory}</summary>
      <p>{t.fulfilledHistoryHint}</p>
      {children}
    </details>
  </div>
}

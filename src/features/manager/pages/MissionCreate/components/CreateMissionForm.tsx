import { isExecutableOrderChecklist } from '../../../lib/orderChecklistSnapshot'
import type { InternalCorrectionCreation } from '../../../../mission/inspection/inspectionCorrectionApi'
import type { OrderMissionBrief } from '../../../types/orders'
import { useI18n } from '../../../../../shared/i18n'
import { missionCreatePageMessages } from '../MissionCreatePage.messages'
import { orderReviewPageMessages } from '../../OrderReview/OrderReviewPage.messages'
import { planningPresentationMessages } from '../../../components/common/planningPresentation.messages'
import {
  humanizeMediaRequirement,
  formatOrderCode,
} from '../../../components/common/format'
import { useState, useEffect, useMemo } from 'react'
import {
  dateRangeFromBrief,
  forecastTimeFromBrief,
  scheduleFromBrief,
  toLocalInput,
  formatDateLabel,
} from '../createMissionHelpers'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { planningApi } from '../../../api/planningApi'
import type { SubmitState, ForecastRow } from '../createMissionTypes'
import { customerApi } from '../../../../customer/api/customerApi'
import { OrderWorkflowStepper } from '../../../components/common/OrderWorkflowStepper'
import { useCreateMissionSubmit } from '../useCreateMissionSubmit'
import { deriveCreateMissionSummary } from '../deriveCreateMissionSummary'
import { PageHeader } from '../../../components/common/PageHeader'
import '../missionCreate.scss'
import { ExpandedAreaReviewLink } from '../../../components/common/ExpandedAreaReviewLink'
import { PlanFailedState } from './PlanFailedState'
import { PlanningContextCard } from './PlanningContextCard'
import { CustomerTimeWindowCard } from './CustomerTimeWindowCard'
import { WeatherForecastCard } from './WeatherForecastCard'
import { FlightScheduleCard } from './FlightScheduleCard'
import { OrderSummaryCard } from './OrderSummaryCard'
import { MissionCreateActionBar } from './MissionCreateActionBar'
import { MissionChecklistSelectionCard } from './MissionChecklistSelectionCard'
import { Alert, Collapse, Tag } from 'antd'
import type { ResultRevisionCase } from '../../../../delivery/api'
import { canCreateRework } from '../../../../delivery/reworkPolicy'
import { TicketResultReviewCard } from '../../../../support/components/TicketResultReviewCard'

export function CreateMissionForm({
  orderId,
  brief,
  now,
  onCreated,
  reworkCase,
  internalCorrection,
}: {
  orderId: string
  brief: OrderMissionBrief
  now: Date
  onCreated?: (missionId: string) => void
  reworkCase?: ResultRevisionCase
  internalCorrection?: InternalCorrectionCreation
}) {
  const { t } = useI18n(missionCreatePageMessages)
  const { t: reviewT } = useI18n(orderReviewPageMessages)
  const { t: planningT } = useI18n(planningPresentationMessages)
  const localizeMediaLabel = (label: string) =>
    humanizeMediaRequirement(label, reviewT)
  const correctionMode = Boolean(reworkCase || internalCorrection)
  void now

  const [scheduledStart, setScheduledStart] = useState('')
  const [scheduledEnd, setScheduledEnd] = useState('')
  const [weatherCheckDate, setWeatherCheckDate] = useState(() =>
    correctionMode
      ? toLocalInput(now).slice(0, 10)
      : (dateRangeFromBrief(brief)[0] ?? ''),
  )
  const [weatherCheckTime, setWeatherCheckTime] = useState(() =>
    forecastTimeFromBrief(brief),
  )
  const [planRevision, setPlanRevision] = useState(
    brief.executionPlanRevision ?? 0,
  )
  const [scopeLabel, setScopeLabel] = useState(() =>
    internalCorrection
      ? t.internalScope
      : reworkCase
        ? t.reworkScopeLabel(reworkCase.ticketCode)
        : t.wholeOrderScope,
  )
  const planQuery = useApiQuery(
    (signal) => planningApi.getExecutionPlan(orderId, signal),
    [orderId],
  )
  useEffect(() => {
    if (planQuery.data) setPlanRevision(planQuery.data.revision)
  }, [planQuery.data])

  const checklistItems = useMemo(
    () =>
      (brief.checklistItems ?? []).filter(isExecutableOrderChecklist).filter(
        (item) =>
          (!internalCorrection ||
            internalCorrection.correction.items.some(
              (row) => row.orderChecklistItemId === item.id,
            )) &&
          (!reworkCase ||
            reworkCase.items.some(
              (row) =>
                row.orderChecklistItemId === item.id && canCreateRework(row),
            )),
      ),
    [brief.checklistItems, reworkCase, internalCorrection],
  )
  const uncoveredIds = useMemo(() => {
    if (!planQuery.data) return []
    return planQuery.data.coverage?.uncoveredItemIds ?? []
  }, [planQuery.data])

  const [selectedChecklistIds, setSelectedChecklistIds] = useState<string[]>(
    () => (correctionMode ? checklistItems.map((item) => item.id) : []),
  )
  const [hasInitializedChecklist, setHasInitializedChecklist] =
    useState(correctionMode)

  // Start with uncovered items only; already assigned checks require an explicit repeat selection.
  useEffect(() => {
    if (hasInitializedChecklist || checklistItems.length === 0) return
    if (planQuery.data) {
      setSelectedChecklistIds(uncoveredIds.filter(id => checklistItems.some(item => item.id === id)))
      setHasInitializedChecklist(true)
    }
  }, [hasInitializedChecklist, checklistItems, uncoveredIds, planQuery.data])

  const handleToggleChecklist = (id: string) => {
    setHasInitializedChecklist(true)
    setSelectedChecklistIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
    if (submit.kind === 'validationFailed') {
      setSubmit({ kind: 'idle' })
    }
  }

  const handleSelectAllChecklist = () => {
    setHasInitializedChecklist(true)
    setSelectedChecklistIds(checklistItems.map((i) => i.id))
    if (submit.kind === 'validationFailed') {
      setSubmit({ kind: 'idle' })
    }
  }

  const handleSelectUncoveredChecklist = () => {
    setHasInitializedChecklist(true)
    const availableUncovered = checklistItems
      .filter((i) => uncoveredIds.includes(i.id))
      .map((i) => i.id)
    setSelectedChecklistIds(availableUncovered)
    if (submit.kind === 'validationFailed') {
      setSubmit({ kind: 'idle' })
    }
  }

  const handleDeselectAllChecklist = () => {
    setHasInitializedChecklist(true)
    setSelectedChecklistIds([])
  }
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'idle' })
  const [navigateTo, setNavigateTo] = useState<string | null>(null)
  const fillFromCustomer = () => {
    const schedule = scheduleFromBrief(brief)
    if (!schedule) return
    setScheduledStart(schedule.start)
    setScheduledEnd(schedule.end)
    setSubmit({ kind: 'idle' })
  }

  const forecastDates = useMemo(
    () =>
      onCreated || correctionMode
        ? weatherCheckDate
          ? [weatherCheckDate]
          : []
        : dateRangeFromBrief(brief),
    [brief, onCreated, correctionMode, weatherCheckDate],
  )
  const forecastTime =
    onCreated || correctionMode
      ? weatherCheckTime
      : forecastTimeFromBrief(brief)
  const [forecastRows, setForecastRows] = useState<ForecastRow[]>(() =>
    forecastDates.map((date) => ({
      date,
      label: formatDateLabel(date),
      status: 'loading',
    })),
  )

  useEffect(() => {
    if (!brief.center || forecastDates.length === 0) {
      setForecastRows([])
      return
    }
    let cancelled = false
    setForecastRows(
      forecastDates.map((date) => ({
        date,
        label: formatDateLabel(date),
        status: 'loading',
      })),
    )
    Promise.all(
      forecastDates.map(async (date): Promise<ForecastRow> => {
        try {
          const forecast = await customerApi.getWeatherForecast({
            latitude: brief.center!.lat,
            longitude: brief.center!.lon,
            date,
            time: forecastTime,
          })
          return forecast.status === 'AVAILABLE'
            ? { date, label: formatDateLabel(date), status: 'ready', forecast }
            : { date, label: formatDateLabel(date), status: 'unavailable' }
        } catch {
          return { date, label: formatDateLabel(date), status: 'error' }
        }
      }),
    ).then((rows) => {
      if (!cancelled) setForecastRows(rows)
    })
    return () => {
      cancelled = true
    }
  }, [brief.center, forecastDates, forecastTime])

  const { handleSubmit } = useCreateMissionSubmit({
    submit,
    planQuery,
    orderId,
    scopeLabel,
    selectedChecklistIds,
    hasChecklistItems: checklistItems.length > 0,
    setSubmit,
    planningT,
    scheduledStart,
    scheduledEnd,
    t,
    planRevision,
    onCreated,
    setNavigateTo,
    setPlanRevision,
    reworkCase,
    internalCorrection,
  })

  if (navigateTo) {
    window.location.hash = navigateTo
    return null
  }

  if (submit.kind === 'planFailed') {
    return (
      <div className="odm-or mgr-view mgr-mc">
        {!onCreated && <OrderWorkflowStepper currentStep={5} />}
        <PlanFailedState submit={submit} setSubmit={setSubmit} />
      </div>
    )
  }

  const { durationText, submitting, summaryRows } = deriveCreateMissionSummary({
    scheduledStart,
    scheduledEnd,
    t,
    submit,
    brief,
  })

  return (
    <div
      className={`odm-or odm-plan-page${onCreated ? ' is-embedded' : ' mgr-view mgr-mc'}`}
    >
      {submit.kind === 'validationFailed' && (
        <ExpandedAreaReviewLink message={submit.message} orderId={orderId} />
      )}
      {!onCreated && (
        <PageHeader
          title={reworkCase ? t.reworkTitle : t.title}
          description={t.fromOrder(
            formatOrderCode(brief.code),
            brief.serviceName,
            brief.customerFullName,
          )}
        />
      )}

      {!onCreated && !correctionMode && (
        <OrderWorkflowStepper currentStep={5} />
      )}
      {reworkCase && checklistItems.length === 0 && (
        <Alert type="warning" showIcon message={t.reworkUnavailable} />
      )}

      <PlanningContextCard
        onCreated={onCreated}
        planQuery={planQuery}
        planRevision={planRevision}
        orderId={orderId}
        scopeLabel={scopeLabel}
        setScopeLabel={setScopeLabel}
        submit={submit}
        isRework={correctionMode}
        title={internalCorrection ? t.internalCreate : undefined}
        description={internalCorrection ? t.internalDescription : undefined}
      />

      <div className="odm-or-grid">
        <div className="odm-or-col">
          {!correctionMode && <CustomerTimeWindowCard brief={brief} />}
          {reworkCase && (
            <section className="odm-or-card odm-plan-window">
              <header className="odm-or-card-head">
                <span className="odm-or-card-title">
                  <Tag color="orange">{t.reworkBadge}</Tag>
                  {t.reworkScopeLabel(reworkCase.ticketCode)}
                </span>
              </header>
              <div className="odm-or-card-body">
                <p className="odm-or-muted">{t.reworkScheduleHelp}</p>
              </div>
            </section>
          )}

          <WeatherForecastCard
            customSchedule={correctionMode}
            onCreated={onCreated}
            forecastTime={forecastTime}
            weatherCheckDate={weatherCheckDate}
            setWeatherCheckDate={setWeatherCheckDate}
            weatherCheckTime={weatherCheckTime}
            setWeatherCheckTime={setWeatherCheckTime}
            brief={brief}
            forecastRows={forecastRows}
          />

          <FlightScheduleCard
            permitLeadTime={correctionMode}
            durationText={durationText}
            canFillFromCustomer={
              !correctionMode && Boolean(dateRangeFromBrief(brief)[0])
            }
            fillFromCustomer={fillFromCustomer}
            scheduledStart={scheduledStart}
            setScheduledStart={setScheduledStart}
            scheduledEnd={scheduledEnd}
            setScheduledEnd={setScheduledEnd}
            submit={submit}
            scopeLabel={scopeLabel}
          />

          <MissionChecklistSelectionCard
            items={checklistItems}
            plan={correctionMode ? null : (planQuery.data ?? null)}
            disabled={Boolean(internalCorrection)}
            selectedIds={selectedChecklistIds}
            onToggle={handleToggleChecklist}
            onSelectAll={handleSelectAllChecklist}
            onSelectUncovered={handleSelectUncoveredChecklist}
            onDeselectAll={handleDeselectAllChecklist}
            error={
              submit.kind === 'validationFailed' &&
              selectedChecklistIds.length === 0 &&
              Boolean(scopeLabel.trim()) &&
              Boolean(scheduledStart) &&
              Boolean(scheduledEnd) &&
              new Date(scheduledEnd) > new Date(scheduledStart)
                ? submit.message
                : undefined
            }
          />
          {reworkCase && (
            <Collapse
              className="odm-plan-feedback"
              items={[
                {
                  key: 'feedback',
                  label: t.reworkFeedback,
                  children: (
                    <TicketResultReviewCard ticketId={reworkCase.ticketId} />
                  ),
                },
              ]}
            />
          )}
        </div>

        <div className="odm-or-col">
          <OrderSummaryCard
            summaryRows={summaryRows}
            brief={brief}
            localizeMediaLabel={localizeMediaLabel}
          />
        </div>
      </div>

      <MissionCreateActionBar
        handleSubmit={handleSubmit}
        submitting={submitting}
        planQuery={planQuery}
        reworkOrderId={reworkCase ? orderId : undefined}
        blocked={correctionMode && checklistItems.length === 0}
        label={internalCorrection ? t.internalCreate : undefined}
      />
    </div>
  )
}

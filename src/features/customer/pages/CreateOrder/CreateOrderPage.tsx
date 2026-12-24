import { Button } from 'antd'
import { BorderOutlined, EnvironmentOutlined } from '@ant-design/icons'
import { useEffect, useRef, useState } from 'react'

import { ErrorState, LoadingState } from '../../components/common/StateView'
import { Modal } from '../../components/common/ui'
import { useI18n } from '../../../../shared/i18n'
import { clearStoredDraft } from '../../lib/createOrder/draftStorage'
import { ConfirmSubmitModal } from './components/ConfirmSubmitModal'
import { useGuide } from './components/guidance'
import { guidanceMessages } from './components/guidance.messages'
import { CreatedSuccess } from './components/CreatedSuccess'
import { MonitoringSetupStep } from './components/MonitoringSetupStep'
import { ReviewStep } from './components/ReviewStep'
import { ScheduleStep } from './components/ScheduleStep'
import { RequestInfoPanel } from './components/RequestInfoPanel'
import { MiMiFloatingVoiceAgent } from './components/MiMiFloatingVoiceAgent'
import { validateStep } from '../../lib/createOrder/validators'
import { nextStep } from '../../lib/createOrder/steps'
import { buildStepValidity } from '../../lib/createOrder/stepValidity'
import { SiteDetailsStep } from './components/SiteDetailsStep'
import { StepTabs } from './components/StepTabs'
import { SubmitIssuesPanel } from './components/SubmitIssuesPanel'
import {
  issuesFromFormErrors,
  mergeIssues,
  type SubmitIssue,
} from '../../lib/createOrder/submitIssues'
import { WizardFooter } from './components/WizardFooter'
import { createOrderPageMessages } from './CreateOrderPage.messages'
import './CreateOrder.css'
import './CreateOrder.refinement.css'
import { useCreateOrderWizard } from './hooks/useCreateOrderWizard'
import {
  coverageAreaMetrics,
  formatAreaM2,
  isValidCoverageArea,
} from '../../lib/createOrder/coverageGeometry'
import type { FormErrors, Step } from '../../lib/createOrder/types'

/** Customer wizard: purpose, area + items with live quotation, site details, schedule, then confirmation. */
export function CreateOrderPage() {
  const [draftVersion, setDraftVersion] = useState(0)

  function restartDraft() {
    clearStoredDraft()
    setDraftVersion((version) => version + 1)
  }

  return <CreateOrderDraft key={draftVersion} onRestart={restartDraft} />
}

function CreateOrderDraft({ onRestart }: { onRestart: () => void }) {
  const pageRef = useRef<HTMLDivElement>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)
  const restartTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false)
  const { t } = useI18n(createOrderPageMessages)
  const { t: g } = useI18n(guidanceMessages)
  const { guide, toast } = useGuide()
  const { f, meta, wizard, submit, time, items, serverIssues } = useCreateOrderWizard()
  const issuesRef = useRef<HTMLElement>(null)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const { form, step } = f
  const areaMetrics = isValidCoverageArea(form.coverageArea)
    ? coverageAreaMetrics(form.coverageArea)
    : null
  const areaLocationSummary =
    form.locationStatus === 'confirmed' && form.locationConfirmedAt
      ? form.normalizedAddress.trim() ||
        `${Number(form.latitude).toFixed(6)}, ${Number(form.longitude).toFixed(6)}`
      : ''
  const stepTwoSummary = step === 2 && (
    <div className="co-area-footer-summary" aria-label={t.areaSummaryLabel}>
      {areaLocationSummary && (
        <span className="co-area-footer-chip">
          <EnvironmentOutlined aria-hidden="true" />
          <span>{areaLocationSummary}</span>
        </span>
      )}
      {areaMetrics && (
        <span className="co-area-footer-chip">
          <BorderOutlined aria-hidden="true" />
          <span>
            {t.areaSummaryValue} {formatAreaM2(areaMetrics.areaM2)}
          </span>
        </span>
      )}
    </div>
  )

  const quoteBlocker = items.quoteBlocker
  // Everything that still stops the order, across all steps, so the customer always sees what to complete.
  const formIssues = issuesFromFormErrors(
    validateStep(6, form, { monitoringValid: form.locationStatus === 'confirmed' }, t.validation),
  ).map((issue) =>
    issue.key === 'deliverableTypeId' && !meta.deliverablesLoading
      ? { ...issue, message: t.submitIssues.deliverableMissing }
      : issue,
  ).filter((issue) => issue.key !== 'deliverableTypeId' || !meta.deliverablesLoading)
  const itemIssues: SubmitIssue[] =
    !items.valid || quoteBlocker
      ? [{
          key: 'monitoringItems',
          step: 2,
          message: items.blockedMessage ?? t.blockedItems,
          fixable: items.blocker?.kind !== 'notConfigured',
        }]
      : []
  const submitIssues = mergeIssues(formIssues, itemIssues, serverIssues)
  const showIssues = submitIssues.length > 0 && (step === 6 || submitAttempted || serverIssues.length > 0)
  const invalidSteps = [...new Set(submitIssues.map((issue) => issue.step))].filter(
    (target) => submitAttempted || serverIssues.length > 0 || target < step,
  )

  function fixIssue(issue: SubmitIssue) {
    if (issue.key === 'monitoringItems') {
      f.setStep(2)
      f.setErrors((current) => ({ ...current, monitoringItems: issue.message }))
      return
    }
    if (!issue.key.startsWith('server:')) {
      wizard.showErrors({ [issue.key]: issue.message } as FormErrors)
      return
    }
    f.setStep(issue.step)
  }

  function revealIssues() {
    setSubmitAttempted(true)
    window.requestAnimationFrame(() => {
      const panel = issuesRef.current
      if (!panel) return
      if (typeof panel.scrollIntoView === 'function') panel.scrollIntoView({ block: 'center', behavior: 'smooth' })
      panel.focus({ preventScroll: true })
    })
  }
  function goNext() {
    if (step === 2) {
      // Location and area first; then the items on that area.
      const stepValid = wizard.validate(2)
      if (items.blocker) {
        f.setErrors((current) => ({ ...current, monitoringItems: t.blockedItems }))
        const reason = items.blockedMessage ?? t.blockedItems
        // A location or area error already moves the focus to its own field.
        const target = !stepValid
          ? undefined
          : items.blocker.kind === 'invalid'
            ? `[data-item-id="${items.blocker.itemId}"]`
            : items.blocker.kind === 'empty'
              ? '[data-guide="add-item"]'
              : undefined
        // Without a price list, drawing the area would not help: say so first.
        const needArea = !areaMetrics && items.blocker.kind !== 'notConfigured'
        guide(needArea ? g.needArea : reason, areaMetrics ? target : undefined)
        return
      }
      if (!stepValid) return
    }
    wizard.next()
  }

  function openSubmitConfirmation() {
    // Never confirm against a total that is still being recalculated or failed to load.
    if (submit.submitting) return guide(g.submitting)
    if (meta.loading) return guide(t.blockedLoading)
    if (submitIssues.length > 0) {
      revealIssues()
      return guide(t.submitIssues.blockedSubmit(submitIssues.length))
    }
    const activeElement = document.activeElement
    confirmTriggerRef.current =
      activeElement instanceof HTMLElement ? activeElement : null
    submit.openConfirm()
  }

  function closeSubmitConfirmation() {
    if (submit.submitting) return
    submit.closeConfirm()
    window.requestAnimationFrame(() => {
      const trigger = confirmTriggerRef.current
      if (trigger?.isConnected && !trigger.matches(':disabled')) trigger.focus()
    })
  }

  function openRestartConfirmation() {
    const activeElement = document.activeElement
    restartTriggerRef.current =
      activeElement instanceof HTMLButtonElement ? activeElement : null
    setRestartConfirmOpen(true)
  }

  function closeRestartConfirmation() {
    setRestartConfirmOpen(false)
    window.requestAnimationFrame(() => {
      const trigger = restartTriggerRef.current
      if (trigger?.isConnected && !trigger.disabled) trigger.focus()
    })
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (typeof pageRef.current?.scrollIntoView === 'function') {
        pageRef.current.scrollIntoView({ block: 'start', behavior: 'instant' })
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [step])

  if (submit.createdId) {
    return (
      <CreatedSuccess
        orderId={submit.createdId}
        orderCode={submit.createdCode}
        assistantSuccess={Boolean(form.orderAgentSessionId)}
      />
    )
  }

  const footer = (
    <nav className="co-action-dock" aria-label={t.navigationLabel}>
      <WizardFooter
        step={step}
        nextLabel={t.stepLabels[nextStep(step)]}
        submitBlocked={meta.loading || submit.submitting || submitIssues.length > 0}
        submitting={submit.submitting}
        nextBlocked={step === 2 && Boolean(quoteBlocker)}
        blockedReason={
          step === 6 && submitIssues.length > 0
            ? t.submitIssues.blockedSubmit(submitIssues.length)
            : (step === 2 || step === 6) && items.blockedMessage
            ? items.blockedMessage
            : step === 6 && meta.loading
              ? t.blockedLoading
              : null
        }
        blockedAction={(step === 2 || step === 6) && items.blockedMessage ? items.blockedAction : null}
        summary={stepTwoSummary}
        cancelLabel={t.cancel}
        cancelBlocked={submit.submitting}
        onCancel={() => (submit.submitting ? guide(g.submitting) : openRestartConfirmation())}
        onBack={wizard.back}
        onNext={goNext}
        onSubmit={openSubmitConfirmation}
      />
    </nav>
  )

  function renderOrderStep(step: Step) { return <>
      {step === 1 && (
        <div className="co-purpose">
          <RequestInfoPanel form={form} errors={f.errors} update={f.update} />
        </div>
      )}
      {step === 2 && (
        <MonitoringSetupStep
          form={form}
          errors={f.errors}
          update={f.update}
          items={items.list}
          onItemsChange={items.setItems}
          catalog={items.catalog}
          catalogLoading={items.catalogLoading}
          catalogError={items.catalogError}
          catalogNotConfigured={items.notConfigured}
          onReloadCatalog={items.reloadCatalog}
          quote={items.quote}
          showIssues={Boolean(f.errors.monitoringItems)}
          blockedMessage={items.blockedMessage}
          blockedAction={items.blockedAction}
          disabled={submit.submitting}
        />
      )}
      {step === 4 && (
        <SiteDetailsStep
          form={form}
          errors={f.errors}
          update={f.update}
        />
      )}
      {step === 5 && (
        <ScheduleStep
          form={form}
          errors={f.errors}
          update={f.update}
          preferredTimes={meta.preferredTimes}
          time={time}
        />
      )}
      {step === 6 && (
        <ReviewStep
          form={form}
          errors={f.errors}
          update={f.update}
          time={time}
          deliverables={meta.deliverables}
          deliverablesLoading={meta.deliverablesLoading}
          deliverablesError={meta.deliverablesError}
          reloadDeliverables={meta.reloadDeliverables}
          mediaTotals={items.mediaTotals}
          items={items.list}
          catalog={items.catalog}
          quote={items.quote}
          onEdit={wizard.goTo}
        />
      )}

</> }
  return (
    <div
      ref={pageRef}
      className={`cus-page co-page${step === 1 ? ' is-purpose-step' : ''}${step === 2 ? ' is-content-step' : ''}${step === 6 ? ' is-review-step' : ''}`}
      data-confirming-order={submit.confirmOpen || undefined}
    >
      <h1 className="odm-visually-hidden">
        {step === 6 ? t.reviewTitle : t.pageTitle}
      </h1>

      {meta.loading && !meta.preferredTimes.length && <LoadingState />}
      {Boolean(meta.error) && (
        <ErrorState
          title={t.metaErrorTitle}
          error={meta.error}
          onRetry={meta.reload}
        />
      )}

      <div className="co-stagebar">
        <StepTabs
          step={step}
          reached={wizard.reached}
          labels={t.stepLabels}
          onSelect={wizard.goTo}
          onLocked={(_target, reason) => guide(reason)}
          invalidSteps={invalidSteps}
          invalidLabel={t.submitIssues.stepInvalid}
        />
      </div>

      <MiMiFloatingVoiceAgent
        form={form}
        setForm={f.setForm}
        step={step}
        onOpenStep={f.setStep}
        getStepError={(target, draft) => {
          const issues = validateStep(target, draft, { monitoringValid: draft.locationStatus === 'confirmed' }, t.validation)
          return Object.values(issues)[0]
        }}
        services={meta.services}
        preferredTimes={meta.preferredTimes}
        stepValidity={buildStepValidity(form, items.valid, t.validation)}
        checklistValid={items.valid}
        itemCatalog={items.catalog}
        itemQuote={{
          status: items.quote.status,
          // MiMi may only read out a total that is the fresh result for the current items.
          breakdown: items.quoteReady ? items.quote.breakdown : null,
          itemIds: items.quote.itemIds,
        }}
        onRequestFinalConfirm={openSubmitConfirmation}
      />
      {renderOrderStep(step)}
      {showIssues && (
        <SubmitIssuesPanel
          ref={issuesRef}
          issues={submitIssues}
          stepLabels={t.stepLabels}
          labels={t.submitIssues}
          onFix={fixIssue}
        />
      )}
      {f.submitError && !submit.confirmOpen && (
        <div className="co-notice is-danger" role="alert">
          {f.submitError}
        </div>
      )}

      {footer}
      {toast}

      {submit.confirmOpen && (
        <ConfirmSubmitModal
          form={form}
          itemSummary={{
            count: items.list.length,
            subtotalBeforeVat: items.quoteReady
              ? (items.quote.breakdown?.subtotalBeforeVat ?? null)
              : null,
          }}
          mediaTotals={items.mediaTotals}
          items={items.list}
          time={time}
          submitting={submit.submitting}
          error={f.submitError}
          onConfirm={() => void submit.submit()}
          onClose={closeSubmitConfirmation}
        />
      )}

      {restartConfirmOpen && (
        <Modal
          title={t.restartConfirmTitle}
          subtitle={t.restartConfirmSubtitle}
          width={440}
          onClose={closeRestartConfirmation}
          footer={
            <>
              <Button onClick={closeRestartConfirmation}>
                {t.keepDraft}
              </Button>
              <Button type="primary" onClick={onRestart}>
                {t.restartRequest}
              </Button>
            </>
          }
        >
          <p className="co-notice is-info" role="note">
            {t.restartConfirmBody}
          </p>
        </Modal>
      )}
    </div>
  )
}


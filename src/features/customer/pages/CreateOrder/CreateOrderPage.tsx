import type { Draft } from './objects/draft'
import { Button } from 'antd'
import { BorderOutlined, EnvironmentOutlined } from '@ant-design/icons'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { env } from '../../../../config/env'
const ObjectDraftWizard = lazy(() => import('./objects/ObjectDraftWizard'))

import { ErrorState, LoadingState } from '../../components/common/StateView'
import { Modal } from '../../components/common/ui'
import { useI18n } from '../../../../shared/i18n'
import { clearStoredDraft } from '../../lib/createOrder/draftStorage'
import { ConfirmSubmitModal } from './components/ConfirmSubmitModal'
import { CreatedSuccess } from './components/CreatedSuccess'
import { ContentStep } from './components/ContentStep'
import { LocationStep } from './components/LocationStep'
import { ReviewStep } from './components/ReviewStep'
import { ScheduleStep } from './components/ScheduleStep'
import { ServiceStep } from './components/ServiceStep'
import { MiMiFloatingVoiceAgent } from './components/MiMiFloatingVoiceAgent'
import { validateStep } from '../../lib/createOrder/validators'
import { SiteDetailsStep } from './components/SiteDetailsStep'
import { WizardFooter } from './components/WizardFooter'
import { createOrderPageMessages } from './CreateOrderPage.messages'
import './CreateOrder.css'
import './CreateOrder.refinement.css'
import { useCreateOrderWizard } from './hooks/useCreateOrderWizard'
import { ChecklistEditor } from '../../components/checklist/ChecklistEditor'
import { selectionEstimate } from '../../lib/checklist/selectionEstimate'
import {
  coverageAreaMetrics,
  formatAreaM2,
  isValidCoverageArea,
} from '../../lib/createOrder/coverageGeometry'
import { useMonitoringArea } from './hooks/useMonitoringArea'
import { stepPosition } from './hooks/useWizard'
import type { Step } from '../../lib/createOrder/types'

/** Customer wizard: location, service, content, site details, schedule, then confirmation. */
export function CreateOrderPage() {
  const [scope, setScope] = useState<Draft>()
  const [legacy, setLegacy] = useState(false)
  const [draftVersion, setDraftVersion] = useState(0)

  function restartDraft() {
    if (scope) setScope(undefined)
    else clearStoredDraft()
    setDraftVersion((version) => version + 1)
  }

  if (env.objectsWizardEnabled && !legacy && !scope) {
    return <Suspense fallback={<progress />}><ObjectDraftWizard proceed={setScope} legacy={() => setLegacy(true)} /></Suspense>
  }
  return <CreateOrderDraft scope={scope} key={draftVersion} onRestart={restartDraft} />
}

function CreateOrderDraft({ onRestart, scope }: { onRestart: () => void; scope?: Draft }) {
  const pageRef = useRef<HTMLDivElement>(null)
  const confirmTriggerRef = useRef<HTMLElement | null>(null)
  const restartTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false)
  const { t, lang } = useI18n(createOrderPageMessages)
  const { f, meta, wizard, submit, service, time, checklist } =
    useCreateOrderWizard(undefined, scope)
  const { form, step } = f
  const areaCheck = useMonitoringArea(form, f.update, scope?.body.area.address)
  const needsCheck = step === 2 && !areaCheck.confirmed
  const estimate = selectionEstimate(
    meta.pricingEstimate,
    checklist.quote.preview,
  )
  const additionalChecklists = checklist.rows.filter(
    (row) => row.selected && row.packageItem === false,
  )
  const packageChecklists = checklist.rows.filter(
    (row) => row.packageItem === true,
  )
  const packageSelectedCount = packageChecklists.filter(
    (row) => row.selected,
  ).length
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
            {t.areaSummaryValue} {formatAreaM2(areaCheck.result?.areaM2 ?? areaMetrics.areaM2)}
          </span>
        </span>
      )}
    </div>
  )

  function openSubmitConfirmation() {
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
        step={wizard.position}
        checkLabel={needsCheck ? (lang === 'vi' ? 'Xác nhận khu vực' : 'Confirm area') : undefined}
        checking={step === 2 && areaCheck.busy}
        nextLabel={t.stepLabels[stepPosition(Math.min(6, wizard.position + 1) as Step)]}
        submitDisabled={meta.loading || submit.submitting || !checklist.valid}
        submitting={submit.submitting}
        nextDisabled={(needsCheck && !areaCheck.canCheck) || (step === 3 && !checklist.valid)}
        blockedReason={
          (step === 3 || step === 6) && !checklist.valid
            ? t.blockedChecklist
            : step === 6 && meta.loading
              ? t.blockedLoading
              : null
        }
        summary={stepTwoSummary}
        cancelLabel={t.cancel}
        cancelDisabled={submit.submitting}
        onCancel={openRestartConfirmation}
        onBack={wizard.back}
        onNext={needsCheck ? areaCheck.confirm : wizard.next}
        onSubmit={openSubmitConfirmation}
      />
    </nav>
  )

  function renderOrderStep(step: Step) { return <>
      {step === 1 && (
        <ServiceStep
          selection={checklist.quoteSelection}
          form={form}
          errors={f.errors}
          update={f.update}
          services={meta.services}
          servicesLoading={meta.loading}
          pricingEstimate={estimate}
          pricingLoading={checklist.quote.loading}
          additionalChecklists={additionalChecklists}
        />
      )}
      {step === 2 && scope && (
        <div className="co-notice" role="status">
          {areaCheck.error || areaCheck.result?.errors.join(' ') || areaCheck.result?.warnings.join(' ') ||
            (areaCheck.confirmed ? (lang === 'vi' ? 'Đã kiểm tra khu vực' : 'Area checked') :
            (lang === 'vi' ? 'Xác nhận lại khu vực đã lưu trước khi chọn dịch vụ.' : 'Confirm the saved area before selecting a service.'))}
        </div>
      )}
      {step === 2 && !scope && (
        <LocationStep check={areaCheck} form={form} errors={f.errors} update={f.update} />
      )}
      {step === 3 && (
        <ContentStep
          selected={meta.services.find((s) => s.id === form.serviceId)}
          selectedCount={checklist.selectedCount}
          packageSelectedCount={packageSelectedCount}
          packageCount={packageChecklists.length}
          mediaTotals={checklist.mediaTotals}
          additionalChecklists={additionalChecklists}
          valid={checklist.valid}
          pricingEstimate={estimate}
          pricingLoading={checklist.quote.loading}
          checklist={
            <ChecklistEditor
              variant="compact"
              expandableRows
              quote
              checklist={checklist}
              disabled={submit.submitting}
              onReload={() => f.setSubmitError(null)}
            />
          }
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
          service={service}
          time={time}
        />
      )}
      {step === 6 && (
        <ReviewStep
          form={form}
          errors={f.errors}
          update={f.update}
          service={service}
          time={time}
          deliverables={meta.deliverables}
          deliverablesLoading={meta.deliverablesLoading}
          deliverablesError={meta.deliverablesError}
          reloadDeliverables={meta.reloadDeliverables}
          mediaTotals={checklist.mediaTotals}
          pricingEstimate={estimate}
          pricingLoading={checklist.quote.loading}
          additionalChecklists={additionalChecklists}
          packageSelectedCount={packageSelectedCount}
          packageCount={packageChecklists.length}
          onEdit={wizard.goTo}
        />
      )}

</> }
  return (
    <div
      ref={pageRef}
      className={`cus-page co-page${step === 1 ? ' is-service-selection' : ''}${step === 3 ? ' is-content-step' : ''}${step === 6 ? ' is-review-step' : ''}`}
      data-confirming-order={submit.confirmOpen || undefined}
    >
      <h1 className="odm-visually-hidden">
        {step === 6 ? t.reviewTitle : t.pageTitle}
      </h1>

      {meta.loading && !meta.services.length && <LoadingState />}
      {Boolean(meta.error) && (
        <ErrorState
          title={t.metaErrorTitle}
          error={meta.error}
          onRetry={meta.reload}
        />
      )}

      {scope ? (
        <div className="co-notice">
          <strong>{scope.body.objects[0].name}</strong> · {scope.body.area.address}
          <p>{scope.body.objects[0].description}</p>
          {lang === 'vi' ? 'Ảnh tham khảo' : 'Reference photos'} · {scope.body.objects[0].referenceIds?.length ?? 0}
          <Button type="link" disabled={submit.submitting} onClick={openRestartConfirmation}>
            {lang === 'vi' ? 'Quay lại bản nháp' : 'Back to drafts'}
          </Button>
        </div>
      ) : <MiMiFloatingVoiceAgent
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
        stepValidity={Object.fromEntries(([1, 2, 3, 4, 5, 6] as Step[]).map((target) => [target,
          Object.keys(validateStep(target, form, { monitoringValid: form.locationStatus === 'confirmed' }, t.validation)).length === 0 && (target < 3 || checklist.valid),
        ]))}
        checklistValid={checklist.valid}
        onRequestFinalConfirm={openSubmitConfirmation}
        checklistActions={{
          checklistSelectAll: () => {
            if (checklist.status !== 'ready') return null
            const rows = checklist.rows.filter((row) => !row.selected && row.packageItem !== false)
            rows.forEach((row) => checklist.change(row.key, { selected: true }))
            return rows.length
          },
          checklistClearAll: () => {
            if (checklist.status !== 'ready') return null
            const rows = checklist.rows.filter((row) => row.selected && !row.mandatory)
            rows.forEach((row) => checklist.change(row.key, { selected: false }))
            return rows.length
          },
          checklistSelectMandatoryOnly: () => {
            if (checklist.status !== 'ready') return null
            let changed = 0
            checklist.rows.forEach((row) => {
              const shouldSelect = row.mandatory === true || row.packageItem === true
              if (row.selected !== shouldSelect) {
                checklist.change(row.key, { selected: shouldSelect })
                changed += 1
              }
            })
            return changed
          },
          checklistToggleItem: (index: number | undefined, keyword: string | undefined, selected: boolean) => {
            if (checklist.status !== 'ready') return null
            const rows = checklist.rows
            if (index !== undefined) {
              const row = rows[index]
              if (!row) return null
              if (row.mandatory && !selected) return 0
              checklist.change(row.key, { selected })
              return 1
            }
            if (keyword) {
              const q = keyword.toLowerCase()
              const matched = rows.filter((r) => r.content.toLowerCase().includes(q))
              if (!matched.length) return null
              matched.forEach((r) => {
                if (!(r.mandatory && !selected)) checklist.change(r.key, { selected })
              })
              return matched.length
            }
            return null
          },
          checklistSetImages: (count: number) => {
            if (checklist.status !== 'ready') return null
            const rows = checklist.rows.filter(
              (row) => row.selected && row.requestedImageCount !== count,
            )
            rows.forEach((row) =>
              checklist.change(row.key, {
                requestedImageCount: count,
              }),
            )
            return rows.length
          },
          checklistSetVideos: (count: number) => {
            if (checklist.status !== 'ready') return null
            const rows = checklist.rows.filter((row) => row.selected && row.requiredEvidenceType !== 'IMAGE_AND_VIDEO' && row.requestedVideoCount !== count)
            rows.forEach((row) => checklist.change(row.key, {
              requestedVideoCount: count,
              ...(count === 0 && row.requestedImageCount < 1 && row.includedImageCount + row.includedVideoCount > 0
                ? { requestedImageCount: Math.max(1, row.includedImageCount) }
                : {}),
            }))
            return rows.length
          },
        }}
      />}
      {renderOrderStep(step)}
      {f.submitError && !submit.confirmOpen && (
        <div className="co-notice is-danger" role="alert">
          {f.submitError}
        </div>
      )}

      {footer}

      {submit.confirmOpen && (
        <ConfirmSubmitModal
          form={form}
          service={service}
          pricingEstimate={estimate}
          checklistCount={checklist.selectedCount}
          mediaTotals={checklist.mediaTotals}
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


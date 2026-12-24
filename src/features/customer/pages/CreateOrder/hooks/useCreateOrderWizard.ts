import { useCallback, useEffect, useMemo, useState } from 'react'
import { issuesFromServerError, type SubmitIssue } from '../../../lib/createOrder/submitIssues'

import { useI18n } from '../../../../../shared/i18n'
import { readStoredDraft } from '../../../lib/createOrder/draftStorage'
import { buildOrderPayload } from '../../../lib/createOrder/payload'
import { scoreRequest } from '../../../lib/createOrder/scoring'
import { createOrderPageMessages } from '../CreateOrderPage.messages'
import { itemQuoteStepMessages } from '../components/ItemQuoteStep.messages'
import { itemsBlockerMessage } from './itemsBlockerMessage'
import { useCreateOrderForm } from './useCreateOrderForm'
import { useCreateOrderMeta } from './useCreateOrderMeta'
import { useDraftPersistence } from './useDraftPersistence'
import { useSubmitOrder } from './useSubmitOrder'
import { useWizard } from './useWizard'
import { useItemPricingCatalog, useItemQuote } from './useItemQuote'
import {
  areItemsValid,
  getItemsBlocker,
  getQuoteBlocker,
  itemMediaTotals,
} from '../../../lib/createOrder/itemPricing'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'
import { isPricingNotConfigured } from '../../../lib/createOrder/pricingConfig'
import { ApiError } from '../../../../../shared/api/httpClient'
import type { FormErrors, FormState, Step } from '../../../lib/createOrder/types'
import { canonicalDraftToFormState, type OrderAgentSession } from '../../../lib/createOrder/orderAgent'
import { validateStep } from '../../../lib/createOrder/validators'
import { CREATE_ORDER_DRAFT_STORAGE_KEY } from '../../../lib/createOrder/draftStorage'
import { customPreferredTimeOption } from '../../../lib/createOrder/customPreferredTime'

const formFields = new Set<keyof FormState>([
  'address',
  'latitude',
  'longitude',
  'altitudeM',
  'siteContactPhone',
  'permitStatus',
  'permitNumber',
  'permitDocuments',
  'permitExpiresOn',
  'monitoringRelationship',
  'monitoringAuthorizationConfirmed',
  'monitoringAuthorizationDocuments',
  'preferredDateFrom',
  'preferredDateTo',
  'preferredTimeId',
  'deliverableTypeId',
  'termsAccepted',
])

/** Wires every wizard hook together; the page only renders the result. */
export function useCreateOrderWizard() {
  const { t } = useI18n(createOrderPageMessages)
  const { t: tq } = useI18n(itemQuoteStepMessages)
  const stored = useMemo(readStoredDraft, [])
  const f = useCreateOrderForm(stored)
  const { form, step } = f
  const meta = useCreateOrderMeta('', f.setForm, { itemBased: true })
  const catalogQuery = useItemPricingCatalog()
  const catalog = catalogQuery.data ?? null
  const monitoringItems = useMemo(
    () => form.monitoringItems ?? [],
    [form.monitoringItems],
  )
  const quote = useItemQuote(form.coverageArea, monitoringItems)
  // Field errors the server returned on the last send; cleared as soon as the customer edits anything.
  const [serverIssues, setServerIssues] = useState<SubmitIssue[]>([])
  useEffect(() => setServerIssues([]), [form])
  const itemsValid = areItemsValid(monitoringItems, form.coverageArea, catalog)
  const quoteBlocker = getQuoteBlocker(itemsValid, form.coverageArea, quote.status)
  const catalogFailed = Boolean(catalogQuery.error) && !catalog
  // The price list can also disappear between loading the catalog and pricing the items.
  const notConfigured =
    catalogQuery.notConfigured || (quote.status === 'error' && isPricingNotConfigured(quote.error))
  const blocker = getItemsBlocker({
    items: monitoringItems,
    area: form.coverageArea,
    catalog,
    catalogLoading: catalogQuery.loading,
    catalogError: catalogFailed,
    notConfigured,
    quoteStatus: quote.status,
  })
  const blockedMessage = itemsBlockerMessage(blocker, monitoringItems, t, tq.issues, tq.itemFallback)
  const blockedAction =
    blocker?.kind === 'catalogError' || blocker?.kind === 'notConfigured'
      ? { label: t.retryQuote, onClick: catalogQuery.reload }
      : blocker?.kind === 'quoteError'
        ? { label: t.retryQuote, onClick: quote.retry }
        : null
  const mediaTotals = useMemo(
    () => itemMediaTotals(monitoringItems),
    [monitoringItems],
  )
  const { setForm, setErrors } = f
  const setItems = useCallback(
    (items: MonitoringItemDraft[]) => {
      setForm((current) => ({ ...current, monitoringItems: items }))
      setErrors((current) => ({ ...current, monitoringItems: undefined }))
    },
    [setForm, setErrors],
  )
  const items = {
    list: monitoringItems,
    setItems,
    catalog,
    catalogLoading: catalogQuery.loading,
    catalogError: catalogFailed,
    notConfigured,
    reloadCatalog: catalogQuery.reload,
    quote,
    valid: itemsValid,
    /** Set while the quotation is recalculating or failed: the customer must not move on with an unconfirmed total. */
    quoteBlocker,
    /** Why the customer cannot leave the items step right now (null when they can). */
    blocker,
    blockedMessage,
    blockedAction,
    quoteReady: quote.status === 'ready',
    mediaTotals,
  }

  const wizard = useWizard({
    step,
    setStep: f.setStep,
    form,
    setErrors: f.setErrors,
    location: {
      monitoringValid: form.locationStatus === 'confirmed',
    },
    messages: t.validation,
    // Items live on the merged area step (id 3 is retired); leaving it needs a valid item list.
    canAdvance: (current) => (current !== 2 && current !== 3) || (itemsValid && !quoteBlocker),
    onBlocked: (current) => {
      // Flag the step so it shows the live reason (which item, why) instead of silently staying put.
      if (current === 2 || current === 3) setErrors((existing) => ({ ...existing, monitoringItems: t.blockedItems }))
    },
  })

  const score = useMemo(
    () => scoreRequest(form, t.scoreNotes),
    [form, t.scoreNotes],
  )

  const submit = useSubmitOrder({
    validate: () => {
      if (notConfigured) {
        f.setSubmitError(t.blockedNotConfigured)
        return false
      }
      if (!itemsValid) {
        wizard.showErrors({ monitoringItems: t.blockedItems })
        return false
      }
      if (quoteBlocker) {
        f.setSubmitError(quoteBlocker.kind === 'quoteError' ? t.blockedQuoteError : t.blockedQuotePending)
        return false
      }
      const valid = wizard.validate(6)
      if (form.termsAccepted && !form.policyConsent) {
        wizard.showErrors({ termsAccepted: t.validation.termsAccepted })
        return false
      }
      return valid
    },
    onError: f.setSubmitError,
    onValidationError: (error) => {
      if (isPricingNotConfigured(error)) {
        f.setSubmitError(t.blockedNotConfigured)
        catalogQuery.reload()
        return true
      }
      if (error instanceof ApiError && error.code === 'ORDER_POLICY_CHANGED') {
        f.update('termsAccepted', false)
        f.update('policyConsent', undefined)
        f.setSubmitError(error.message)
        wizard.showErrors({ termsAccepted: error.message })
        window.dispatchEvent(new Event('odms:order-policy-changed'))
        return true
      }
      if (!(error instanceof ApiError) || (error.status !== 400 && error.status !== 409)) return false
      const issues = issuesFromServerError(
        error,
        monitoringItems.map((item) => item.name),
        t.submitIssues,
      )

      const fieldErrors: FormErrors = {}
      for (const [field, message] of Object.entries(error.errors ?? {})) {
        if (formFields.has(field as keyof FormState) && message) {
          fieldErrors[field as keyof FormState] = String(message)
        }
      }

      // Service validation currently returns this rule as a plain ApiException
      // message rather than in the `errors` map.
      if (/preferredDateFrom must be at least \d+ days/i.test(error.message)) {
        fieldErrors.preferredDateFrom = t.validation.preferredDateTooSoon
      } else if (
        /preferredDateFrom must be before or equal to preferredDateTo/i.test(
          error.message,
        )
      ) {
        fieldErrors.preferredDateTo = t.validation.preferredDateOrder
      }

      if (Object.keys(fieldErrors).length === 0 && issues.length === 0) return false
      f.setSubmitError(null)
      setServerIssues(issues)
      if (Object.keys(fieldErrors).length > 0) wizard.showErrors(fieldErrors)
      else if (issues[0] && issues[0].fixable && issues[0].step !== step) f.setStep(issues[0].step)
      return true
    },
    buildPayload: () =>
      buildOrderPayload({
        mediaTotals,
        deliverableOptions: meta.deliverables,
        form,
        score,
      }),
  })

  useDraftPersistence(
    {
      step,
      form,
      mapPoint: f.mapPoint,
    },
    !submit.createdId,
  )

  return {
    applyValidatedAgentDraft: (session:OrderAgentSession, expectedForm:FormState) => {
      if(JSON.stringify(form)!==JSON.stringify(expectedForm)) throw new Error('Biểu mẫu đã thay đổi. Hãy kiểm tra lại bản nháp mới nhất.')
      const next=canonicalDraftToFormState(form,session)
      const errors=validateStep(6,next,{monitoringValid:next.locationStatus==='confirmed'},t.validation)
      if(Object.keys(errors).length) {
        f.setErrors(errors)
        throw new Error('Vui lòng bổ sung các trường còn thiếu trên biểu mẫu trước khi xem lại.')
      }
      // Persist before replacing the live form: quota errors leave the current form intact.
      // The server draft has no items: send the customer to step 2 to add them before the review.
      const itemsReady=areItemsValid(next.monitoringItems??[],next.coverageArea,catalog)
      const targetStep:Step=itemsReady?6:2
      try {window.localStorage.setItem(CREATE_ORDER_DRAFT_STORAGE_KEY,JSON.stringify({form:next,step:targetStep,mapPoint:f.mapPoint}))}
      catch {throw new Error('Chưa lưu được bản nháp trên máy này. Biểu mẫu được giữ nguyên; hãy kiểm tra dung lượng lưu trữ rồi thử lại.')}
      f.setForm(next)
      f.setErrors({})
      f.setStep(targetStep)
      return {nextStep:targetStep,needsItems:!itemsReady}
    },
    items,
    serverIssues,
    f,
    meta,
    wizard,
    submit,
    score,
    time: customPreferredTimeOption(form.preferredTimeId) ?? meta.preferredTimes.find((x) => x.id === form.preferredTimeId),
    deliverable: meta.deliverables.find(
      (d) => d.deliverableTypeId === form.deliverableTypeId,
    ),
  }
}


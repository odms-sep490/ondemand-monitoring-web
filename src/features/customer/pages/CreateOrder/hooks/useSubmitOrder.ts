import { useRef, useState } from 'react'

import type { Draft } from '../objects/draft'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { displayOrderCode } from '../../../../../shared/lib/orderCode'
import { customerApi, type CreateOrderPayload } from '../../../api/customerApi'
import { clearStoredDraft } from '../../../lib/createOrder/draftStorage'
import { checklistError, isStaleChecklist } from '../../../lib/checklist/errors'

type Options = {
  scope?: Draft
  /** Validates the whole form (step 4); returns false to abort. */
  validate: () => boolean
  buildPayload: () => CreateOrderPayload
  onError: (message: string | null) => void
  onTemplateChanged?: () => void
  /** Handles field-level API validation errors and routes the wizard to them. */
  onValidationError?: (error: unknown) => boolean
}

/** Confirm dialog state + `POST /api/orders`. */
export function useSubmitOrder({
  scope,
  validate,
  buildPayload,
  onError,
  onTemplateChanged,
  onValidationError,
}: Options) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const [createdCode, setCreatedCode] = useState<string | null>(null)
  const inFlight = useRef(false)

  async function submit(): Promise<boolean> {
    if (inFlight.current || createdId) return false
    if (!validate()) {
      setConfirmOpen(false)
      return false
    }
    setSubmitting(true)
    inFlight.current = true
    onError(null)
    try {
      const payload = buildPayload()
      const result = scope
        ? await apiRequest<Awaited<ReturnType<typeof customerApi.createOrder>>>(
          '/api/order-drafts/' + scope.id + '/submit',
          { method: 'POST', query: { version: scope.version, requestId: scope.id }, body: payload },
        )
        : await customerApi.createOrder(payload)
      if (!scope) clearStoredDraft()
      setConfirmOpen(false)
      setCreatedId(result.id)
      setCreatedCode(displayOrderCode(result.orderCode, result.id))
      return true
    } catch (error: unknown) {
      if (onValidationError?.(error)) {
        setConfirmOpen(false)
        return false
      }
      if (isStaleChecklist(error)) {
        onTemplateChanged?.()
        setConfirmOpen(false)
      }
      onError(checklistError(error))
      return false
    } finally {
      setSubmitting(false)
      inFlight.current = false
    }
  }

  return {
    confirmOpen,
    openConfirm: () => validate() && setConfirmOpen(true),
    closeConfirm: () => !submitting && setConfirmOpen(false),
    submitting,
    createdId,
    createdCode,
    submit,
  }
}

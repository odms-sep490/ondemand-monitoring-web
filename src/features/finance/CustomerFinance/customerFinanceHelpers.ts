import { getLanguage } from '../../../shared/i18n'
import { guidanceMessages } from '../ManagerPricing/guidance.messages'
import { ApiError } from '../../../shared/api/httpClient'
import { customerFinancePanelMessages } from './CustomerFinancePanel.messages'
import type { CustomerQuote, Invoice } from '../types'
import { pricingDescription } from '../../../shared/lib/pricingPresentation'

export function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404
}

export function messageOf(
  error: unknown,
  t: (typeof customerFinancePanelMessages)['vi'],
) {
  if (error instanceof ApiError) {
    if (error.code?.includes('GUIDANCE')) {
      const guidance = guidanceMessages[getLanguage()]
      return error.code === 'CHECKLIST_GUIDANCE_INCOMPLETE'
        ? guidance.quoteMissing
        : guidance.quoteStale
    }
    if (error.code === 'NETWORK_ERROR') {
      return t.networkError
    }
    if (error.code === 'PAYMENT_PROVIDER_ERROR') {
      return t.paymentProviderError
    }
    const messages = t.apiErrors
    if (error.code && messages[error.code]) {
      return messages[error.code]
    }
    return t.loadError
  }
  return error instanceof Error ? error.message : t.loadError
}

export function lineText(
  row: CustomerQuote['items'][number],
  checklistName?: string,
  adjustmentLabel = 'Điều chỉnh đã được phê duyệt',
) {
  if (row.type === 'MANAGER_ADJUSTMENT') {
    const reason = row.description.split(' · ').slice(1).join(' · ')
    return reason ? `${adjustmentLabel}: ${reason}` : adjustmentLabel
  }
  const text = pricingDescription(row.description)
  const prefix = checklistName ? `${checklistName} · ` : ''
  const stripped = prefix && text.startsWith(prefix) ? text.slice(prefix.length) : text
  return stripped !== text ? pricingDescription(stripped) : stripped
}

/** Terminal order state takes precedence over the historical quote acceptance. */
export function isFinanceCancelled(invoice?: Invoice | null, quote?: CustomerQuote | null) {
  return invoice?.status === 'CANCELLED' || invoice?.status === 'REFUNDED' ||
    Boolean(invoice?.orderCancellationReason || quote?.orderCancellationReason)
}

import { apiRequest } from '../../shared/api/httpClient'
import type { Payment } from '../finance/types'
import type {
  SupplementaryPreview,
  SupplementaryPreviewRequest,
  SupplementaryQuote,
  SupplementaryQuoteRequest,
} from './types'

const base = (orderId: string) => `/api/orders/${encodeURIComponent(orderId)}/supplementary-quotes`
const managerBase = (orderId: string) => `/api/manager/orders/${encodeURIComponent(orderId)}/supplementary-quotes`
const id = encodeURIComponent

export const supplementaryApi = {
  list: (orderId: string, signal?: AbortSignal) => apiRequest<SupplementaryQuote[]>(base(orderId), { signal }),
  preview: (orderId: string, body: SupplementaryPreviewRequest, signal?: AbortSignal) =>
    apiRequest<SupplementaryPreview>(`${base(orderId)}/preview`, { method: 'POST', body, signal }),
  request: (orderId: string, body: SupplementaryQuoteRequest) =>
    apiRequest<SupplementaryQuote>(base(orderId), { method: 'POST', body }),
  /** Also used to retry: an accepted, unpaid quote returns its active payment link or a new one. */
  accept: (orderId: string, quoteId: string) =>
    apiRequest<{ quote: SupplementaryQuote; payment: Payment | null }>(
      `${base(orderId)}/${id(quoteId)}/accept?platform=WEB`,
      { method: 'POST' },
    ),
  /** A link for an accepted, unpaid quote: the active one, or a new one after a failed attempt. */
  pay: (orderId: string, quoteId: string) =>
    apiRequest<{ quote: SupplementaryQuote; payment: Payment | null }>(
      `${base(orderId)}/${id(quoteId)}/pay?platform=WEB`,
      { method: 'POST' },
    ),
  reject: (orderId: string, quoteId: string, reason?: string) =>
    apiRequest<SupplementaryQuote>(`${base(orderId)}/${id(quoteId)}/reject`, {
      method: 'POST',
      body: reason ? { reason } : {},
    }),
  /** Backs out of an accepted, unpaid quote and closes its payment link. */
  withdraw: (orderId: string, quoteId: string) =>
    apiRequest<SupplementaryQuote>(`${base(orderId)}/${id(quoteId)}/withdraw`, { method: 'POST' }),
  testPayment: (orderId: string, quoteId: string) =>
    apiRequest<SupplementaryQuote>(`${base(orderId)}/${id(quoteId)}/payments/test`, { method: 'POST' }),
}

export const managerSupplementaryApi = {
  list: (orderId: string, signal?: AbortSignal) => apiRequest<SupplementaryQuote[]>(managerBase(orderId), { signal }),
  preview: (orderId: string, body: SupplementaryPreviewRequest, signal?: AbortSignal) =>
    apiRequest<SupplementaryPreview>(`${managerBase(orderId)}/preview`, { method: 'POST', body, signal }),
  create: (orderId: string, body: SupplementaryQuoteRequest) =>
    apiRequest<SupplementaryQuote>(managerBase(orderId), { method: 'POST', body }),
  update: (orderId: string, quoteId: string, body: SupplementaryQuoteRequest) =>
    apiRequest<SupplementaryQuote>(`${managerBase(orderId)}/${id(quoteId)}`, { method: 'PUT', body }),
  send: (orderId: string, quoteId: string) =>
    apiRequest<SupplementaryQuote>(`${managerBase(orderId)}/${id(quoteId)}/send`, { method: 'POST' }),
  cancel: (orderId: string, quoteId: string) =>
    apiRequest<SupplementaryQuote>(`${managerBase(orderId)}/${id(quoteId)}/cancel`, { method: 'POST' }),
}

import { apiRequest } from '../../../shared/api/httpClient'

export type OrderPolicyReference = {
  version: string
  contentHash: string
  locale: 'vi' | 'en'
}
export type PolicyDocument = {
  title: string
  sections: { heading: string; paragraphs: string[] }[]
}
export type OrderPolicyCatalog = {
  version: string
  contentHash: string
  effectiveDate: string
  retentionDays: number
  translations: Record<
    'vi' | 'en',
    { terms: PolicyDocument; privacy: PolicyDocument }
  >
}

export const orderPolicyApi = {
  current: (signal?: AbortSignal) =>
    apiRequest<OrderPolicyCatalog>('/api/order-policies/current', { signal }),
  version: (version: string, signal?: AbortSignal) =>
    apiRequest<OrderPolicyCatalog>(
      `/api/order-policies/${encodeURIComponent(version)}`,
      { signal },
    ),
  pdf: (version: string, locale: 'vi' | 'en', document: 'terms' | 'privacy') =>
    apiRequest<Blob>(
      `/api/order-policies/${encodeURIComponent(version)}/${locale}/${document}.pdf`,
      { responseType: 'blob' },
    ),
}

export type OrderPolicyReceipt = OrderPolicyReference & {
  acceptedBy: string
  acceptedAt: string
}

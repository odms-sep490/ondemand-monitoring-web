import { env } from '../../../config/env'
import { getLanguage } from '../../../shared/i18n'
import { authenticatedFetch } from '../../auth/api/authApi'
import type { ChecklistSnapshot } from '../lib/checklist/types'

const errorText = {
  vi: {
    unreachable: 'Không thể kết nối tới dịch vụ đơn hàng.',
    requestFailed: 'Yêu cầu thất bại. Vui lòng thử lại.',
  },
  en: {
    unreachable: 'Unable to reach the order service.',
    requestFailed: 'Request failed. Please try again.',
  },
} as const

type ApiResponse<T> = {
  success?: boolean
  message?: string
  code?: string
  errors?: Record<string, string>
  data?: T
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown }

export class OrderApiError extends Error {
  readonly code?: string
  readonly errors?: Record<string, string>

  constructor(message: string, code?: string, errors?: Record<string, string>) {
    super(message)
    this.name = 'OrderApiError'
    this.code = code
    this.errors = errors
  }
}

async function request<T>(path: string, options: RequestOptions = {}) {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body !== undefined)
    headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await authenticatedFetch(`${env.apiBaseUrl}${path}`, {
      ...options,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      headers,
    })
  } catch {
    throw new OrderApiError(errorText[getLanguage()].unreachable)
  }

  const payload = (await response.json().catch(() => undefined)) as
    ApiResponse<T> | undefined

  if (!response.ok || payload?.success === false) {
    throw new OrderApiError(
      payload?.message ?? errorText[getLanguage()].requestFailed,
      payload?.code,
      payload?.errors,
    )
  }

  return payload?.data as T
}

/** Deliverable line of the backend `OrderDeliverableResponse`. */
export type OrderDeliverableResponse = {
  id: string
  deliverableTypeId: string
  deliverableTypeName?: string
  defaultFormat?: string
  requirement?: Record<string, unknown>
}

/** Frozen price of an item-based order. */
export type OrderItemPricing = {
  configVersion: number
  currency: string
  total: number
  breakdown: import('./itemPricingApi').ItemPricingBreakdown
}

/** Backend `OrderCreateResponse` (POST /api/orders, GET /api/orders/pending). */
export type OrderCreateResponse = {
  cancellationNote?: string | null
  checklistItems?: ChecklistSnapshot[]
  checklistSnapshotAt?: string | null
  checklistRevision?: number
  canEditChecklist?: boolean
  checklistEditBlockedReason?: string | null
  id: string
  orderCode?: string | null
  customerId: string
  customerName?: string
  customerEmail?: string | null
  serviceId?: string
  serviceName?: string
  description?: string
  flightPurpose?: string
  altitudeM?: number
  siteContactName?: string
  siteContactPhone?: string
  accessNotes?: string
  monitoringRelationship?: import('../lib/createOrder/types').MonitoringRelationship
  monitoringAuthorizationConfirmed?: boolean
  monitoringAuthorizationDocuments?: Array<{ id: string; documentName: string; fileName: string; notes?: string }>
  permitStatus?: string
  permitNumber?: string
  permitExpiresOn?: string
  permitDocuments?: Array<{ id: string; fileName: string }>
  permitRequired?: boolean
  permitZoneName?: string
  address?: string
  longitude?: number
  latitude?: number
  radiusM?: number
  coverageArea?: Record<string, unknown> | null
  preferredDateFrom?: string
  preferredDateTo?: string
  preferredTimeStart?: string
  preferredTimeEnd?: string
  dataRetentionDays?: number
  policyAcceptance?: import('./orderPolicyApi').OrderPolicyReceipt | null
  termsAcceptedAt?: string
  executionPlanRevision?: number
  executionPlanStatus?: string
  orderStatus?: string
  legalReviewStatus?: 'NOT_REVIEWED' | 'NOT_REQUIRED' | 'PENDING_PERMIT' | 'APPROVED' | 'REJECTED'
  depositSatisfied?: boolean | null
  invoicePaidInFull?: boolean | null
  rejectReason?: string
  requestedUpdateScope?: 'LOCATION' | 'ADDITIONAL_INFORMATION' | 'CHECKLIST'
  reviewById?: string
  reviewByName?: string
  reviewAt?: string
  deliverables?: OrderDeliverableResponse[]
  /** Item-based orders only. */
  monitoringArea?: import('../../manager/types/itemPricing').MonitoringAreaInfo | null
  monitoringItems?: import('../../manager/types/itemPricing').MonitoringItemInfo[] | null
  itemPricing?: OrderItemPricing | null
  /** Total of applied supplementary quotes; not included in the main price. */
  supplementaryTotal?: number | null
  createdAt?: string
  updatedAt?: string
}

export const orderApi = {
  getPendingOrders: () =>
    request<OrderCreateResponse[]>('/api/orders/pending', { method: 'GET' }),
  approveOrder: (orderId: string) =>
    request<void>(`/api/orders/${encodeURIComponent(orderId)}/approve`, {
      method: 'POST',
    }),
}

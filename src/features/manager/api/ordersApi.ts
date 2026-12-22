import { timeWindowLabel } from '../../customer/lib/createOrder/customPreferredTime'
import { coverageRadiusMeters } from '../../../shared/lib/coverageArea'
import { ApiError, apiRequest } from '../../../shared/api/httpClient'
import { readOrderChecklistSnapshot } from '../lib/orderChecklistSnapshot'
import type {
  DifficultyLevelOption,
  ItemDifficultyRequest,
  ItemDifficultyUpdate,
} from '../types/itemPricing'
import type {
  ApprovalRequest,
  OrderCreateResponse,
  OrderDetail,
  OrderInternalNote,
  OrderMissionBrief,
  OrderResourcePreview,
  FlightAreaReviewRequest,
} from '../types/orders'

function formatRequirementValue(value: unknown, suffix = '') {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (value === '') return null
  return `${value}${suffix}`
}

function formatRequirement(requirement: Record<string, unknown> | null) {
  if (!requirement) return ''
  const parts = [
    formatRequirementValue(requirement.mediaType),
    formatRequirementValue(requirement.quantity, ' mục'),
    formatRequirementValue(requirement.resolution),
    formatRequirementValue(requirement.radiusM, ' m'),
    formatRequirementValue(requirement.estimatedAreaHa, ' ha'),
  ].filter(Boolean)
  return parts.length > 0 ? ` · ${parts.join(' · ')}` : ''
}

function numberValue(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function radiusFromDeliverables(order: OrderCreateResponse) {
  for (const deliverable of order.deliverables ?? []) {
    const radius =
      numberValue(deliverable.requirement?.radiusM) ??
      numberValue(deliverable.requirement?.radius_m)
    if (radius != null) return radius
  }
  return null
}

function formatAttachmentSize(sizeBytes: number | null): string {
  if (sizeBytes == null) return 'Không rõ dung lượng'
  if (sizeBytes < 1024) return `${sizeBytes} B`
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, '')} MB`
}

function filesFromDeliverables(
  order: OrderCreateResponse,
  keys: readonly ('areaFiles' | 'customerAttachments')[],
) {
  const files = new Map<
    string,
    NonNullable<OrderDetail['attachments']>[number]
  >()
  for (const deliverable of order.deliverables ?? []) {
    const requirement = deliverable.requirement
    if (!requirement) continue
    for (const key of keys) {
      const candidates = requirement[key]
      if (!Array.isArray(candidates)) continue
      for (const candidate of candidates) {
        if (!candidate || typeof candidate !== 'object') continue
        const file = candidate as Record<string, unknown>
        const name = typeof file.fileName === 'string' ? file.fileName : null
        const url = typeof file.dataUrl === 'string' ? file.dataUrl : null
        if (!name || !url) continue
        const sizeBytes = numberValue(file.sizeBytes)
        files.set(`${name}:${url}`, {
          name,
          sizeLabel: formatAttachmentSize(sizeBytes),
          mimeType:
            typeof file.contentType === 'string'
              ? file.contentType
              : 'application/octet-stream',
          url,
        })
      }
    }
  }
  return [...files.values()]
}

function toOrderDetail(order: OrderCreateResponse): OrderDetail {
  return {
    informationSubmittedAt: order.informationSubmittedAt ?? null,
    cancellationNote: order.cancellationNote ?? null,
    executionPlanRevision: order.executionPlanRevision,
    id: order.id,
    code: order.orderCode || order.id,
    status: order.orderStatus,
    customer: {
      fullName: order.customerName || order.customerId,
      companyName: order.customerCompanyName ?? '',
      email: order.customerEmail ?? null,
      phone: order.customerPhoneNumber ?? null,
      address: order.customerAddress ?? null,
      citizenIdentificationNumber:
        order.customerCitizenIdentificationNumber ?? null,
      companyTaxCode: order.customerCompanyTaxCode ?? null,
    },
    serviceName: order.serviceName,
    serviceDescription: order.serviceDescription ?? null,
    preferredDate: order.preferredDateFrom,
    preferredDateFrom: order.preferredDateFrom,
    preferredDateTo: order.preferredDateTo,
    preferredTimeName: timeWindowLabel(order.preferredTimeStart, order.preferredTimeEnd),
    preferredWindow: timeWindowLabel(order.preferredTimeStart, order.preferredTimeEnd) || null,
    submittedAt: order.createdAt,
    addressText: order.address || null,
    center:
      order.latitude != null && order.longitude != null
        ? { lat: order.latitude, lon: order.longitude }
        : null,
    radiusM: coverageRadiusMeters(order.coverageArea, order.radiusM ?? radiusFromDeliverables(order)),
    coverageArea: order.coverageArea ?? null,
    nearestBase: null,
    mediaRequirements:
      order.deliverables?.map((item) => ({
        label: `${item.deliverableTypeName}${formatRequirement(item.requirement)}`,
      })) ?? null,
    purpose: order.description || null,
    attachments: filesFromDeliverables(order, ['customerAttachments']),
    areaFiles: filesFromDeliverables(order, ['areaFiles']),
    description: order.description,
    flightPurpose: order.flightPurpose ?? null,
    altitudeM: order.altitudeM ?? null,
    siteContactName: order.siteContactName ?? null,
    siteContactPhone: order.siteContactPhone ?? null,
    accessNotes: order.accessNotes ?? null,
    monitoringRelationship: order.monitoringRelationship ?? null,
    monitoringAuthorizationConfirmed:
      order.monitoringAuthorizationConfirmed ?? null,
    monitoringAuthorizationDocuments:
      order.monitoringAuthorizationDocuments ?? null,
    permitStatus: order.permitStatus ?? null,
    permitNumber: order.permitNumber ?? null,
    permitExpiresOn: order.permitExpiresOn ?? null,
    permitDocuments: order.permitDocuments ?? null,
    permitRequired: order.permitRequired ?? null,
    permitZoneName: order.permitZoneName ?? null,
    dataRetentionDays: order.dataRetentionDays ?? null,
    policyAcceptance: order.policyAcceptance ?? null,
    termsAcceptedAt: order.termsAcceptedAt ?? null,
    deliverables: order.deliverables ?? null,
    legalReviewStatus: order.legalReviewStatus ?? 'NOT_REVIEWED',
    flightAreaReviewReason: order.flightAreaReviewReason ?? null,
    flightAreaReviewNote: order.flightAreaReviewNote ?? null,
    requestedScopeFeasible: order.requestedScopeFeasible ?? null,
    flightAreaReviewedById: order.flightAreaReviewedById ?? null,
    flightAreaReviewedByName: order.flightAreaReviewedByName ?? null,
    flightAreaReviewedAt: order.flightAreaReviewedAt ?? null,
    expansionReviewPending: order.expansionReviewPending ?? null,
    expansionPermitPending: order.expansionPermitPending ?? null,
    expansionRejected: order.expansionRejected ?? null,
    updatedAt: order.updatedAt ?? null,
    monitoringArea: order.monitoringArea ?? null,
    monitoringItems: order.monitoringItems ?? null,
    itemPricing: order.itemPricing ?? null,
  }
}

export function toOrderMissionBrief(order: OrderDetail): OrderMissionBrief {
  return {
    executionPlanRevision: order.executionPlanRevision,
    checklistItems: order.checklistItems,
    id: order.id,
    code: order.code,
    serviceName: order.serviceName,
    customerFullName: order.customer.fullName,
    preferredDate: order.preferredDate,
    preferredDateFrom: order.preferredDateFrom ?? order.preferredDate,
    preferredDateTo: order.preferredDateTo ?? order.preferredDate,
    preferredTimeName: order.preferredTimeName,
    addressText: order.addressText,
    center: order.center,
    radiusM: order.radiusM,
    coverageArea: order.coverageArea,
    nearestBase: order.nearestBase,
    mediaRequirements: order.mediaRequirements,
  }
}

/** MNG-02 / MNG-03 order-review APIs. See evd/00-PLAN.md §3. */
export const ordersApi = {
  /** `GET /api/orders/pending` [BE]. */
  getQueue(signal?: AbortSignal): Promise<OrderCreateResponse[]> {
    return apiRequest<OrderCreateResponse[]>('/api/orders/pending', {
      signal,
    })
  },

  /** `GET /api/orders/managed?status=` [BE]: every order, newest first. */
  getManaged(
    status?: string,
    signal?: AbortSignal,
  ): Promise<OrderCreateResponse[]> {
    return apiRequest<OrderCreateResponse[]>('/api/orders/managed', {
      query: status ? { status } : undefined,
      signal,
    })
  },

  /** `GET /api/orders/approved` [BE]. */
  getApproved(signal?: AbortSignal): Promise<OrderCreateResponse[]> {
    return apiRequest<OrderCreateResponse[]>('/api/orders/approved', {
      signal,
    })
  },

  /** `GET /api/orders/{id}` [TK]. */
  getOrder(id: string, signal?: AbortSignal): Promise<OrderDetail> {
    return apiRequest<OrderCreateResponse | OrderDetail>(`/api/orders/${id}`, {
      signal,
    }).then((order) => ({
      ...('customer' in order ? order : toOrderDetail(order)),
      ...readOrderChecklistSnapshot(order, id),
    }))
  },

  /**
   * `PUT /api/manager/orders/{orderId}/monitoring-items/{itemId}/difficulty` [BE]:
   * re-prices the order. 409 `ORDER_ITEM_PRICING_LOCKED` once the quote is approved.
   */
  setItemDifficulty(
    orderId: string,
    itemId: string,
    request: ItemDifficultyRequest,
  ): Promise<ItemDifficultyUpdate> {
    return apiRequest<ItemDifficultyUpdate>(
      `/api/manager/orders/${encodeURIComponent(orderId)}/monitoring-items/${encodeURIComponent(itemId)}/difficulty`,
      { method: 'PUT', body: request },
    )
  },

  /**
   * `GET /api/item-pricing/catalog` difficulty levels. The BE currently allows only
   * CUSTOMER/ADMIN, so a manager may get 403; callers must handle the failure.
   */
  getDifficultyLevels(signal?: AbortSignal): Promise<DifficultyLevelOption[]> {
    return apiRequest<{ difficultyLevels?: DifficultyLevelOption[] }>(
      '/api/item-pricing/catalog',
      { signal },
    ).then((catalog) => catalog.difficultyLevels ?? [])
  },

  startReview(id: string): Promise<OrderCreateResponse> {
    return apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(id)}/start-review`,
      { method: 'POST' },
    )
  },

  /**
   * `GET /api/orders/{id}/resource-preview` — PROPOSED, no source endpoint.
   * `null` for orders without design-sourced preview content.
   */
  getResourcePreview(
    id: string,
    signal?: AbortSignal,
  ): Promise<OrderResourcePreview | null> {
    return apiRequest<OrderResourcePreview | null>(
      `/api/orders/${id}/resource-preview`,
      { signal },
    )
  },

  /** `PUT /api/orders/{id}/internal-note` — PROPOSED, no source endpoint. */
  saveInternalNote(id: string, note: string): Promise<OrderInternalNote> {
    return apiRequest<OrderInternalNote>(`/api/orders/${id}/internal-note`, {
      method: 'PUT',
      body: { note },
    })
  },

  saveFlightAreaReview(
    id: string,
    request: FlightAreaReviewRequest,
  ): Promise<OrderCreateResponse> {
    return apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(id)}/flight-area-review`,
      { method: 'POST', body: request },
    )
  },

  resolveLegalReview(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    note?: string,
  ): Promise<OrderCreateResponse> {
    return apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(id)}/legal-review/resolve`,
      { method: 'POST', body: { status, note } },
    )
  },

  cancelAfterPermitRejection(
    id: string,
    reason: string,
  ): Promise<OrderCreateResponse> {
    return apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(id)}/permit-cancellation`,
      { method: 'POST', body: { reason } },
    )
  },

  /** `POST /api/orders/{id}/approve` [BE] — approves only; staff schedules the mission later. */
  approve(id: string): Promise<OrderCreateResponse | void> {
    return apiRequest<OrderCreateResponse | void>(`/api/orders/${id}/approve`, {
      method: 'POST',
    })
  },

  /** `POST /api/orders/{id}/approval` [BRIEF C4] `{decision, reason}`. */
  submitApproval(id: string, request: ApprovalRequest): Promise<void> {
    return apiRequest<void>(`/api/orders/${id}/approval`, {
      method: 'POST',
      body: request,
    })
  },

  /** Read-only order projection used to prefill CreateMissionPage (MNG-04). */
  getOrderForMission(
    id: string,
    signal?: AbortSignal,
    purpose: 'ORIGINAL' | 'REWORK' = 'ORIGINAL',
  ): Promise<OrderMissionBrief> {
    return this.getOrder(id, signal)
      .then((order) => {
        if (purpose === 'REWORK' ? !['IN_PROGRESS', 'COMPLETED'].includes(order.status) : order.status !== 'APPROVED' && order.status !== 'IN_PROGRESS') {
          throw new ApiError('Đơn không còn ở trạng thái đã duyệt.', {
            status: 409,
            code: 'MISSION_ORDER_STATUS_INVALID',
            method: 'GET',
            path: `/api/orders/${id}`,
          })
        }
        return toOrderMissionBrief(order)
      })
      .catch((error) => {
        if (purpose !== 'REWORK' && error instanceof ApiError && error.status === 409 && error.code !== 'MISSION_ORDER_STATUS_INVALID') {
          return apiRequest<OrderMissionBrief>(
            `/api/orders/${id}/mission-brief`,
            {
              signal,
            },
          )
        }
        throw error
      })
  },
}

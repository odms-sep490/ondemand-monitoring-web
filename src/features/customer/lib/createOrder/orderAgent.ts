import type { CreateOrderPayload } from '../../api/customerApi'
import type { ChecklistInput } from '../checklist/types'
import { isValidCoverageArea } from './coverageGeometry'
import {
  FLIGHT_PURPOSES,
  MONITORING_RELATIONSHIPS,
  RETENTION_DAYS,
  type FormState,
} from './types'

export type AgentChanges = Partial<
  Pick<
    FormState,
    | 'serviceId'
    | 'description'
    | 'flightPurpose'
    | 'otherFlightPurpose'
    | 'siteContactName'
    | 'siteContactPhone'
    | 'accessNotes'
    | 'altitudeM'
    | 'monitoringRelationship'
    | 'preferredDateFrom'
    | 'preferredDateTo'
    | 'preferredTimeId'
  >
> & { checklistItems?: ChecklistInput[] }
export type OrderAgentSession = {
  id: string
  revision: number
  expiresAt: string
  state: {
    messages: Array<{
      role: 'user' | 'assistant'
      content: string
      requestId?: string
    }>
    nextQuestionField?: string
    confirmedFields: AgentChanges
    pendingChanges: AgentChanges
    requestedUiAction?: '' | 'MAP' | 'SCHEDULE' | 'SITE_DETAILS' | 'REVIEW'
    readyForReview: boolean
    canonicalDraft?: CreateOrderPayload
    validation?: {
      readyForReview: boolean
      invalidFields: Record<string, string>
      fieldSteps?: Record<string, number>
    }
  }
}

/** Customer confirmation only. The model cannot set geometry, permissions or terms. */
export function applyConfirmedAgentChanges(
  current: FormState,
  changes: AgentChanges,
): FormState {
  const visibleChanges = Object.fromEntries(
    Object.entries(changes).filter(([key]) => key !== 'estimatedLengthM'),
  ) as AgentChanges
  const allowed = [
    'serviceId',
    'description',
    'flightPurpose',
    'otherFlightPurpose',
    'siteContactName',
    'siteContactPhone',
    'accessNotes',
    'altitudeM',
    'monitoringRelationship',
    'preferredDateFrom',
    'preferredDateTo',
    'preferredTimeId',
    'checklistItems',
  ]
  if (Object.keys(visibleChanges).some((key) => !allowed.includes(key)))
    throw new Error('AI đề xuất trường không được phép.')
  // A server proposal may still carry checklist items; the item flow has no checklist, so they are
  // ignored and the customer adds items on step 2 instead.
  const { checklistItems: ignoredChecklistItems, ...fields } = visibleChanges
  void ignoredChecklistItems
  const changedService = Boolean(
    fields.serviceId && fields.serviceId !== current.serviceId,
  )
  return {
    ...current,
    ...fields,
    ...(changedService ? { deliverableTypeId: '' } : {}),
  }
}

function member<T extends string | number>(
  value: unknown,
  values: readonly T[],
  label: string,
): T {
  if (!values.includes(value as T))
    throw new Error(`Dữ liệu ${label} chưa hợp lệ.`)
  return value as T
}

/**
 * Converts the actual Spring OrderCreateRequest, never an AI readiness assertion.
 * A checklist-based draft maps into an items-less form: service, purpose, schedule, contact and
 * delivery are kept, the checklist is dropped and `monitoringItems` stay exactly as the customer
 * has them, so the customer adds the items on step 2.
 */
export function canonicalDraftToFormState(
  current: FormState,
  session: OrderAgentSession,
): FormState {
  const draft = session.state.canonicalDraft
  if (!session.state.readyForReview || !draft)
    throw new Error('Bản nháp chưa được hệ thống xác thực.')
  if (
    current.locationStatus !== 'confirmed' ||
    !current.locationConfirmedAt ||
    !draft.coverageArea.coordinates.every((ring) =>
      ring.every((point) => point.length === 2 && point.every(Number.isFinite)),
    ) ||
    !isValidCoverageArea(draft.coverageArea as FormState['coverageArea']) ||
    JSON.stringify(current.coverageArea) !==
      JSON.stringify(draft.coverageArea) ||
    Number(current.latitude) !== draft.latitude ||
    Number(current.longitude) !== draft.longitude
  )
    throw new Error('Hãy xác nhận khu vực trên bản đồ trước khi mở xem lại.')
  if (
    !draft.serviceId ||
    !draft.deliverables.length ||
    !draft.termsAccepted ||
    !draft.monitoringAuthorizationConfirmed ||
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.preferredDateFrom) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(draft.preferredDateTo) ||
    (!draft.startTime || !draft.endTime)
  )
    throw new Error('Bản nháp xác thực còn thiếu dữ liệu.')
  const first = draft.deliverables[0]
  const requirement = first.requirement
  return {
    ...current,
    serviceId: draft.serviceId,
    description: draft.description ?? '',
    flightPurpose: member(
      draft.flightPurpose,
      FLIGHT_PURPOSES,
      'mục đích chuyến bay',
    ),
    address: draft.address ?? current.address,
    normalizedAddress: draft.address ?? current.normalizedAddress,
    longitude: String(draft.longitude),
    latitude: String(draft.latitude),
    coverageArea: draft.coverageArea as FormState['coverageArea'],
    altitudeM: draft.altitudeM ?? current.altitudeM,
    siteContactName: draft.siteContactName ?? '',
    siteContactPhone: draft.siteContactPhone ?? '',
    accessNotes: draft.accessNotes ?? '',
    permitStatus: draft.permitStatus ?? current.permitStatus,
    permitNumber: draft.permitNumber ?? '',
    permitExpiresOn: draft.permitExpiresOn ?? '',
    permitDocuments: draft.permitDocuments ?? [],
    monitoringRelationship: member(
      draft.monitoringRelationship,
      MONITORING_RELATIONSHIPS,
      'quyền giám sát',
    ),
    monitoringAuthorizationConfirmed: draft.monitoringAuthorizationConfirmed,
    preferredDateFrom: draft.preferredDateFrom,
    preferredDateTo: draft.preferredDateTo,
    preferredTimeId: `CUSTOM:${draft.startTime.slice(0, 5)}-${draft.endTime.slice(0, 5)}`,
    dataRetentionDays: member(
      draft.dataRetentionDays,
      RETENTION_DAYS,
      'thời hạn lưu trữ',
    ),
    termsAccepted: draft.termsAccepted,
    deliverableTypeId: first.deliverableTypeId,
    mediaType: requirement.mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE',
    quantity:
      typeof requirement.quantity === 'number'
        ? requirement.quantity
        : current.quantity,
    orderAgentSessionId: session.id,
  }
}



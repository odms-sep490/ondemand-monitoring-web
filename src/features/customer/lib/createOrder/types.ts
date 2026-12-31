import type { Clip } from './clips'
export type Step = 1 | 2 | 3 | 4 | 5 | 6
/** Screens the customer walks through; id 3 (items only) was merged into step 2, see `steps.ts`. */
export const STEPS: readonly Step[] = [1, 2, 4, 5, 6]

export type MapPoint = { x: number; y: number }
export type CoverageAreaShape =
  'POLYGON' | 'FREEHAND' | 'RECTANGLE' | 'CIRCLE' | ''
export type GeoPosition = [longitude: number, latitude: number]
export type CoverageAreaGeometry = {
  type: 'Polygon'
  coordinates: GeoPosition[][]
}

export type LocationStatus =
  'unconfirmed' | 'resolving' | 'confirmed' | 'stale' | 'error'
export type LocationSource = 'search' | 'map' | 'gps' | 'file' | 'restored' | ''

export type ReadinessScore = {
  score: number
  level: 'good' | 'warn' | 'bad'
  notes: string[]
}

/** Flight purpose per Decree 288/2025/ND-CP, Article 4.3 — only the classes this service sells. */
export const FLIGHT_PURPOSES = [
  'SURVEY_MONITORING',
  'AGRICULTURE',
  'CONSTRUCTION_MONITORING',
  'INDUSTRIAL_INSPECTION',
  'AREA_MONITORING',
  'FOREST_MONITORING',
  'OTHER',
] as const
export type FlightPurpose = (typeof FLIGHT_PURPOSES)[number]
export type PermitStatus = 'NONE' | 'HAVE_PERMIT' | 'NEED_SUPPORT'
export const MONITORING_RELATIONSHIPS = [
  'OWNER',
  'INVESTOR',
  'AUTHORIZED_PERSON',
  'CONTRACTOR',
  'CONSTRUCTION_UNIT',
  'MANAGEMENT_UNIT',
  'SUPERVISION_CONSULTANT',
  'OTHER',
] as const
export type MonitoringRelationship = (typeof MONITORING_RELATIONSHIPS)[number] | 'MANAGER_OR_SUPERVISOR'
export const AUTHORIZATION_DOCUMENT_TYPES = [
  'OWNERSHIP_PROOF',
  'OWNER_CONSENT',
  'AUTHORIZATION_LETTER',
  'SERVICE_CONTRACT',
  'ASSIGNMENT_LETTER',
  'OTHER',
] as const
export type AuthorizationDocumentType =
  (typeof AUTHORIZATION_DOCUMENT_TYPES)[number]
export type MonitoringAuthorizationDocument = CustomerOrderAttachment & {
  documentType: AuthorizationDocumentType
  documentName: string
  notes: string
}

export const RETENTION_DAYS = [30] as const
export type RetentionDays = (typeof RETENTION_DAYS)[number]

/** One item the customer pins on the monitoring area; quantities only, prices come from the server. */
export type MonitoringItemDraft = {
  id: string
  name: string
  observationTypeCode: string
  /** Estimated object height in metres; null until the customer enters it. */
  heightM: number | null
  /** The object has no height (a field, a road surface…): no height is sent and none is priced. */
  noHeight?: boolean
  /** WGS84 [longitude, latitude] of the pin; null when the item is marked by a footprint only. */
  pin: GeoPosition | null
  /** Optional outline drawn inside the monitoring area; its area is informational and never priced. */
  footprint: CoverageAreaGeometry | null
  monitoringDescription: string
  referenceImageUrl: string
  photoCount: number
  /** What to shoot in each photo; kept as long as `photoCount` (see photos.ts). */
  photoDescriptions?: string[]
  /** One entry per requested clip. */
  clips: Clip[]
  /** OpenStreetMap object this item was created from (client only, never sent). */
  osmKey?: string
}

export type FormState = {
  /** Printed as the flight purpose on the flight-permit application. */
  flightPurpose: FlightPurpose | ''
  /** Free-text detail required when `flightPurpose` is OTHER. */
  otherFlightPurpose: string
  description: string
  orderAgentSessionId?: string
  address: string
  normalizedAddress: string
  latitude: string
  longitude: string
  locationStatus: LocationStatus
  locationSource: LocationSource
  locationConfirmedAt: string
  radiusM: number
  coverageAreaShape: CoverageAreaShape
  coverageArea: CoverageAreaGeometry | null
  /** WGS84 [longitude, latitude], used to resize or move a circle. */
  coverageAreaCenter: GeoPosition | null
  monitoringRelationship: MonitoringRelationship | ''
  /** Free-text detail required when `monitoringRelationship` is OTHER. */
  otherMonitoringRelationship: string
  monitoringAuthorizationConfirmed: boolean
  monitoringAuthorizationDocuments: MonitoringAuthorizationDocument[]
  altitudeM: number
  siteContactName: string
  siteContactPhone: string
  accessNotes: string
  permitStatus: PermitStatus
  permitNumber: string
  /** Last day the permit is valid (ISO date); required with HAVE_PERMIT. */
  permitExpiresOn: string
  /** Permit files (PDF or image); required with HAVE_PERMIT. */
  permitDocuments: CustomerOrderAttachment[]
  /** KML / GeoJSON / drawings describing the area. */
  areaFiles: CustomerOrderAttachment[]
  /** Chosen automatically from the catalog; the customer no longer picks a service. */
  serviceId: string
  /** Items pinned on the monitoring area; they drive the live quotation. */
  monitoringItems?: MonitoringItemDraft[]
  preferredDateFrom: string
  minimumNoticeDays?: number
  preferredDateTo: string
  preferredTimeId: string
  /** One answer for every reason a flight might not go ahead. */
  deliverableTypeId: string
  mediaType: 'IMAGE' | 'VIDEO'
  quantity: number
  resolution: string
  /** Days the result data is kept after handover. */
  dataRetentionDays: RetentionDays
  /** Customer accepted the terms and the data-security commitment. */
  termsAccepted: boolean
  policyConsent?: import('../../api/orderPolicyApi').OrderPolicyReference
  attachments: CustomerOrderAttachment[]
}

export type CustomerOrderAttachment = {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  dataUrl: string
}

export type FormErrors = Partial<Record<keyof FormState, string>>

export type StoredCreateOrderDraft = {
  step?: Step
  form?: FormState
  mapPoint?: MapPoint
}

export type UpdateField = <K extends keyof FormState>(
  key: K,
  value: FormState[K],
) => void


import { suggestedTimeWindows, timeWindowLabel } from '../lib/createOrder/customPreferredTime'
import { apiRequest } from '../../../shared/api/httpClient'
import { displayOrderCode } from '../../../shared/lib/orderCode'
import type { OrderStatus } from '../../../shared/types/domain'
import type { CustomerOrderItem } from '../types/orders'
import { normalizeStatus } from '../lib/orders/mapOrder'
import type { OrderCreateResponse } from './orderApi'
import type {
  ChecklistInput,
  ChecklistUpdatePayload,
  ServiceChecklistItem,
} from '../lib/checklist/types'
import type { GeoJsonPolygon as SharedGeoJsonPolygon } from '../../../shared/types/geo'

export type GeoJsonPolygon = SharedGeoJsonPolygon

/** Item-based pricing: the area picked on the map. The server computes hectares and price. */
export type MonitoringAreaPayload = { name?: string; polygon: GeoJsonPolygon }

export type MonitoringItemPayload = {
  name: string
  observationTypeCode: string
  /** Null = the object has no height. */
  heightM: number | null
  pinLatitude?: number
  pinLongitude?: number
  /** Optional outline inside the area (GeoJSON Polygon [lon, lat]); informational only. */
  footprint?: GeoJsonPolygon
  monitoringDescription?: string
  referenceImageUrl?: string
  photoCount: number
  /** One entry per photo with what to shoot; required by the server for new requests. */
  photos?: Array<{ id?: string; description: string }>
  /** Requests send `clips`; `clipSeconds` only comes back in responses. */
  clips?: import('../lib/createOrder/clips').Clip[]
  clipSeconds?: number[]
}

/** `PUT /api/orders/{id}/monitoring`: the full list; omitted items are deleted, kept items carry their `id`. */
export type UpdateMonitoringPayload = {
  monitoringArea: MonitoringAreaPayload
  monitoringItems: Array<MonitoringItemPayload & { id?: string }>
}

export type CreateOrderPayload = {
  checklistItems?: ChecklistInput[] | null
  monitoringArea?: MonitoringAreaPayload
  monitoringItems?: MonitoringItemPayload[]
  description?: string
  /** Omitted for item-based orders: the server assigns its default service. */
  serviceId?: string
  address?: string
  longitude: number
  latitude: number
  coverageArea: GeoJsonPolygon
  preferredDateFrom: string
  preferredDateTo: string
  startTime: string
  endTime: string
  flightPurpose?: string
  altitudeM?: number
  siteContactName?: string
  siteContactPhone?: string
  accessNotes?: string
  permitStatus?: 'NONE' | 'HAVE_PERMIT' | 'NEED_SUPPORT'
  permitNumber?: string
  permitExpiresOn?: string
  permitDocuments?: import('../lib/createOrder/types').CustomerOrderAttachment[]
  monitoringRelationship?: string
  monitoringAuthorizationConfirmed?: boolean
  monitoringAuthorizationDocuments?: Array<{
    id: string
    documentType: string
    documentName: string
    fileName: string
    contentType: string
    sizeBytes: number
    dataUrl: string
    notes?: string
  }>
  dataRetentionDays?: number
  termsAccepted?: boolean
  policyConsent?: import('./orderPolicyApi').OrderPolicyReference
  deliverables: Array<{
    deliverableTypeId: string
    requirement: Record<string, unknown>
  }>
}

export type ServicePricingEstimate = {
  serviceId: string
  servicePrice: number
  additionalRequirements: Array<{
    type: string
    description: string
    additionalPrice: number
  }>
  totalPrice: number
  quotePending?: boolean
  /** Visits of a repeating order; the figures already include them. */
}

export type ServiceOption = {
  id: string
  name: string
  description?: string
  defaultPrice?: number
  priceSource?: 'CHECKLISTS' | 'UNPRICED'
  imageUrl?: string | null
  fallbackImageUrl?: string | null
  isActive?: boolean
  createdAt?: string
  updatedAt?: string
}

export type WeatherSuitability = 'GOOD' | 'CAUTION' | 'POOR'

/**
 * `GET /api/weather/forecast` data. `FORECAST_NOT_AVAILABLE` is a normal 200
 * response (date outside the provider range); every measurement is then absent.
 * Advisory only - it never blocks creating an order.
 */
export type WeatherForecast = {
  status: 'AVAILABLE' | 'FORECAST_NOT_AVAILABLE'
  latitude: number
  longitude: number
  forecastTime?: string
  temperatureC?: number
  relativeHumidityPercent?: number
  precipitationProbabilityPercent?: number
  precipitationMm?: number
  windSpeedKmh?: number
  windGustKmh?: number
  cloudCoverPercent?: number
  visibilityMeters?: number
  weatherCode?: number
  weatherLabel?: string
  suitability?: WeatherSuitability
  warnings?: string[]
}

/** Advisory result only; final flight conditions are confirmed during planning and preflight. */
export type FlightAreaRiskLevel = 'FAVORABLE' | 'NEEDS_REVIEW' | 'HIGH_RISK'
export type FlightAreaFindingSeverity = 'INFO' | 'WARNING' | 'HIGH'

export type FlightAreaNearbyFeature = {
  type: string
  name?: string | null
  distanceMeters?: number | null
  heightMeters?: number | null
  latitude?: number | null
  longitude?: number | null
  source?: string
}

export type FlightAreaAssessment = {
  location: { latitude: number; longitude: number; radiusMeters: number }
  elevation: {
    available: boolean
    terrainElevationMeters?: number | null
    reference?: string
    requestedAltitudeAglMeters?: number | null
    estimatedFlightAltitudeAmslMeters?: number | null
    provider?: string
    errorCode?: string | null
  }
  restrictedZones: {
    dataAvailable: boolean
    pointInsideRestrictedZone: boolean
    monitoringAreaIntersectsRestrictedZone: boolean
    nearestRestrictedZoneDistanceMeters?: number | null
    affectedZones: Array<{
      id: string
      code: string
      name: string
      zoneType?: string
      purpose?: string | null
      restricted: boolean
      distanceMeters?: number | null
      intersectsMonitoringArea: boolean
    }>
  }
  osmContext: {
    available: boolean
    errorCode?: string | null
    queryRadiusMeters?: number | null
    buildingCount: number
    towerCount: number
    mastCount: number
    powerTowerCount: number
    aerodromeNearby: boolean
    helipadNearby: boolean
    importantFeatures: FlightAreaNearbyFeature[]
  }
  ministryFlightBan?: {
    available: boolean
    totalAreaSquareMeters?: number | null
    violatedAreaSquareMeters?: number | null
    safeAreaSquareMeters?: number | null
    violatedZones: string[]
    sourceUrl: string
    errorCode?: string | null
  }
  assessment: {
    level: FlightAreaRiskLevel
    findings: Array<{
      code: string
      severity: FlightAreaFindingSeverity
      message: string
    }>
    disclaimer: string
  }
}

export type FlightAreaAssessmentQuery = {
  coverageArea?: Record<string, unknown>
  latitude: number
  longitude: number
  radiusMeters: number
  requestedAltitudeAgl?: number
  includeOsm?: boolean
}

export type WeatherForecastQuery = {
  latitude: number
  longitude: number
  /** yyyy-MM-dd, local date at the location. */
  date: string
  /** HH:mm, local time at the location. */
  time: string
}

export type PreferredTimeOption = {
  id: string
  code?: string
  name: string
  startTime?: string
  endTime?: string
}

export type ServiceDeliverableOption = {
  id: string
  serviceId: string
  serviceName?: string
  deliverableTypeId: string
  deliverableTypeName?: string
}


const BACKEND_ORDER_STATUSES = new Set<OrderStatus>([
  'PENDING',
  'UNDER_REVIEW',
  'NEEDS_INFO',
  'APPROVED',
  'REJECTED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
])

function getPreferredDate(order: OrderCreateResponse) {
  return (
    order.preferredDateFrom ??
    order.preferredDateTo ??
    order.createdAt ??
    new Date().toISOString()
  )
}

function toCustomerOrderItem(order: OrderCreateResponse): CustomerOrderItem {
  const status = normalizeStatus(order.orderStatus)
  const orderCode = displayOrderCode(order.orderCode, order.id)
  return {
    id: order.id,
    orderCode,
    addressText: order.address ?? null,
    preferredDate: getPreferredDate(order),
    preferredTimeLabel: timeWindowLabel(order.preferredTimeStart, order.preferredTimeEnd) || null,
    radiusM: order.radiusM ?? null,
    status,
    serviceNames: order.serviceName ? [order.serviceName] : [],
    hasNewMedia: false,
    submittedAt: order.createdAt ?? null,
    canCancel: status === 'PENDING',
  }
}

export const customerApi = {
  getChecklistCatalog: (signal?: AbortSignal) =>
    apiRequest<import('../lib/checklist/types').CatalogChecklistItem[]>(
      '/api/checklists/catalog',
      { signal },
    ),
  getServiceChecklist: (serviceId: string, signal?: AbortSignal) =>
    apiRequest<ServiceChecklistItem[]>(
      `/api/services/${encodeURIComponent(serviceId)}/checklists`,
      { signal },
    ),
  /** `GET /api/orders/mine[?status]` [BE]: the whole list, no paging. */
  listMyOrders: (params: { status?: OrderStatus; signal?: AbortSignal } = {}) =>
    apiRequest<OrderCreateResponse[]>('/api/orders/mine', {
      query: { status: params.status },
      signal: params.signal,
    }),

  /** `GET /api/orders/{id}` [BE] `OrderCreateResponse`. */
  updateOrderMonitoring: (orderId: string, body: UpdateMonitoringPayload) =>
    apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(orderId)}/monitoring`,
      { method: 'PUT', body },
    ),
  getOrderById: (orderId: string, signal?: AbortSignal) =>
    apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(orderId)}`,
      { signal },
    ),

  /** Legacy list shape, still used by the support ticket dialog. */
  listOrders: (params: {
    status?: string
    serviceId?: string
    signal?: AbortSignal
  }) => {
    const status = params.status as OrderStatus | undefined
    if (status && !BACKEND_ORDER_STATUSES.has(status)) {
      return Promise.resolve({ items: [] as CustomerOrderItem[] })
    }
    return customerApi
      .listMyOrders({ status, signal: params.signal })
      .then((orders) => ({ items: orders.map(toCustomerOrderItem) }))
  },

  listServices: (signal?: AbortSignal) =>
    apiRequest<ServiceOption[]>('/api/services', {
      query: { activeOnly: true },
      signal,
    }),

  listPreferredTimes: (_signal?: AbortSignal) => Promise.resolve(suggestedTimeWindows),

  getFlightScheduleSettings: (signal?: AbortSignal) =>
    apiRequest<{ minimumNoticeDays: number }>('/api/customer/flight-schedule-settings', { signal }),

  getWeatherForecast: (query: WeatherForecastQuery, signal?: AbortSignal) =>
    apiRequest<WeatherForecast>('/api/weather/forecast', {
      query: {
        latitude: query.latitude.toFixed(6),
        longitude: query.longitude.toFixed(6),
        date: query.date,
        time: query.time,
      },
      signal,
    }),

  getFlightAreaAssessment: (query: FlightAreaAssessmentQuery, signal?: AbortSignal) =>
    apiRequest<FlightAreaAssessment>('/api/flight-area-assessment', {
      method: query.coverageArea ? 'POST' : 'GET',
      body: query.coverageArea,
      query: {
        latitude: query.latitude.toFixed(7),
        longitude: query.longitude.toFixed(7),
        radiusMeters: Math.round(query.radiusMeters),
        requestedAltitudeAgl: query.requestedAltitudeAgl,
        includeOsm: query.includeOsm,
      },
      signal,
    }),

  /** Without a service id the server returns every service-deliverable link. */
  listServiceDeliverables: (serviceId?: string, signal?: AbortSignal) =>
    apiRequest<ServiceDeliverableOption[]>('/api/service-deliverables', {
      query: serviceId ? { serviceId } : {},
      signal,
    }),

  getPricingEstimate: (serviceId: string, signal?: AbortSignal) =>
    apiRequest<ServicePricingEstimate>('/api/services/pricing-estimate', {
      query: { serviceId },
      signal,
    }),


  /** `PUT /api/orders/{id}/checklist` [BE] `OrderChecklistUpdateRequest` -> `OrderCreateResponse`. */
  updateOrderChecklist: (orderId: string, payload: ChecklistUpdatePayload) =>
    apiRequest<OrderCreateResponse>(
      `/api/orders/${encodeURIComponent(orderId)}/checklist`,
      {
        method: 'PUT',
        body: payload,
      },
    ),

  /** `POST /api/orders` [BE] `OrderCreateRequest` -> `OrderCreateResponse`. */
  createOrder: (payload: CreateOrderPayload) =>
    apiRequest<OrderCreateResponse>('/api/orders', {
      method: 'POST',
      body: payload,
    }),


}


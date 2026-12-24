import { apiRequest } from '../../../shared/api/httpClient'
import type { AdminDashboard } from '../types/accounts'
import type {
  AdminStation,
  CreateStationPayload,
  UpdateStationPayload,
} from '../types/catalog'
import type {
  DispatchWeight,
  OperatingPolicy,
  OrderExpirationSettingAudit,
  OrderExpirationSettings,
  UpdateOrderExpirationSettingsPayload,
  UpdatePolicyPayload,
  UpdateWeightsPayload,
} from '../types/operatingConfig'
import type { AuditEntry, AuditLogFilters, AuditLogPage } from '../types/auditLog'

function auditQuery(filters: AuditLogFilters): string {
  const qs = new URLSearchParams()
  const keys = ['actorId', 'actorQuery', 'action', 'entityType', 'entityId', 'actorRole', 'outcome', 'q', 'from', 'to'] as const
  for (const key of keys) {
    const value = filters[key]
    if (value) qs.set(key, value)
  }
  if (filters.page) qs.set('page', String(filters.page))
  if (filters.limit) qs.set('limit', String(filters.limit))
  const query = qs.toString()
  return query ? `?${query}` : ''
}

export const adminApi = {
  // Dashboard
  getDashboard: (signal?: AbortSignal) =>
    apiRequest<AdminDashboard>('/api/admin/dashboard', { signal }),

  // Accounts
  // Account list/detail/create/status/update use `adminUsersApi` (real BE endpoints).
  // Catalog — Stations
  listStations: (signal?: AbortSignal) =>
    apiRequest<{ items: AdminStation[] }>('/api/admin/catalog/stations', {
      signal,
    }),

  createStation: (payload: CreateStationPayload) =>
    apiRequest<AdminStation>('/api/admin/catalog/stations', {
      method: 'POST',
      body: payload,
    }),

  updateStation: (stationId: string, payload: UpdateStationPayload) =>
    apiRequest<AdminStation>(`/api/admin/catalog/stations/${stationId}`, {
      method: 'PATCH',
      body: payload,
    }),

  toggleStationActive: (stationId: string, isActive: boolean) =>
    apiRequest<AdminStation>(`/api/admin/catalog/stations/${stationId}`, {
      method: 'PATCH',
      body: { isActive },
    }),

  // Operating Config — Policies
  getFlightScheduleSettings: (signal?: AbortSignal) =>
    apiRequest<{ minimumNoticeDays: number }>('/api/admin/config/flight-schedule', { signal }),

  updateFlightScheduleSettings: (minimumNoticeDays: number) =>
    apiRequest<{ minimumNoticeDays: number }>('/api/admin/config/flight-schedule', {
      method: 'PUT',
      body: { minimumNoticeDays },
    }),

  listPolicies: (signal?: AbortSignal) =>
    apiRequest<{ items: OperatingPolicy[] }>('/api/admin/config/policies', {
      signal,
    }),

  updatePolicy: (policyId: string, payload: UpdatePolicyPayload) =>
    apiRequest<OperatingPolicy>(`/api/admin/config/policies/${policyId}`, {
      method: 'PATCH',
      body: payload,
    }),

  // Operating Config — Dispatch Weights
  listWeights: (signal?: AbortSignal) =>
    apiRequest<{ items: DispatchWeight[] }>('/api/admin/config/weights', {
      signal,
    }),

  updateWeights: (payload: UpdateWeightsPayload) =>
    apiRequest<{ items: DispatchWeight[] }>('/api/admin/config/weights', {
      method: 'PUT',
      body: payload,
    }),

  // Operating Config — Quote and deposit expiration windows
  getOrderExpirationSettings: (signal?: AbortSignal) =>
    apiRequest<OrderExpirationSettings>('/api/admin/config/order-expiration', {
      signal,
    }),

  updateOrderExpirationSettings: (payload: UpdateOrderExpirationSettingsPayload) =>
    apiRequest<OrderExpirationSettings>('/api/admin/config/order-expiration', {
      method: 'PUT',
      body: payload,
    }),

  listOrderExpirationAudit: (signal?: AbortSignal) =>
    apiRequest<OrderExpirationSettingAudit[]>(
      '/api/admin/config/order-expiration/audit',
      { signal },
    ),

  // Audit Log
  listAuditLog: (filters: AuditLogFilters = {}, signal?: AbortSignal) =>
    apiRequest<AuditLogPage>(`/api/admin/audit-log${auditQuery(filters)}`, { signal }),
  getAuditEntry: (id: string, signal?: AbortSignal) =>
    apiRequest<AuditEntry>(`/api/admin/audit-log/${encodeURIComponent(id)}`, { signal }),
  exportAuditLog: (filters: AuditLogFilters = {}) =>
    apiRequest<Blob>(
      `/api/admin/audit-log/export${auditQuery({ ...filters, page: undefined, limit: undefined })}`,
      { responseType: 'blob' },
    ),
}

import { apiRequest } from '../../shared/api/httpClient'
import type {
  DroneHealthResponse,
  OverviewResponse,
  PolicyFamily,
  PolicyImpactPreview,
  PolicyRequest,
  PolicyResponse,
  PolicyVersionResponse,
  ResourceIssuesResponse,
  StaffWorkloadResponse,
} from './types'

const BASE = '/api/resource-lifecycle'

export const resourceLifecycleApi = {
  getOverview: (signal?: AbortSignal) =>
    apiRequest<OverviewResponse>(`${BASE}/overview`, { signal }),

  getIssues: (signal?: AbortSignal) =>
    apiRequest<ResourceIssuesResponse>(`${BASE}/issues`, { signal }),

  listDrones: (signal?: AbortSignal) =>
    apiRequest<DroneHealthResponse[]>(`${BASE}/drones`, { signal }),

  listStaff: (signal?: AbortSignal, date?: string) => {
    const suffix = date ? `?date=${encodeURIComponent(date)}` : ''
    return apiRequest<StaffWorkloadResponse[]>(`${BASE}/staff${suffix}`, { signal })
  },

  listPolicies: (family?: PolicyFamily, signal?: AbortSignal) => {
    const suffix = family ? `?family=${encodeURIComponent(family)}` : ''
    return apiRequest<PolicyResponse[]>(`${BASE}/policies${suffix}`, { signal })
  },

  createPolicy: (body: PolicyRequest) =>
    apiRequest<PolicyResponse>(`${BASE}/policies`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  previewPolicy: (policyId: string) =>
    apiRequest<PolicyImpactPreview>(`${BASE}/policies/${encodeURIComponent(policyId)}/preview`, {
      method: 'POST',
    }),

  activatePolicy: (policyId: string, body: { expectedRevision: number; reason: string }) =>
    apiRequest<PolicyResponse>(`${BASE}/policies/${encodeURIComponent(policyId)}/activate`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deactivatePolicy: (policyId: string, body: { expectedRevision: number; reason: string }) =>
    apiRequest<PolicyResponse>(`${BASE}/policies/${encodeURIComponent(policyId)}/deactivate`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listPolicyVersions: (policyId: string) =>
    apiRequest<PolicyVersionResponse[]>(`${BASE}/policies/${encodeURIComponent(policyId)}/versions`),
}

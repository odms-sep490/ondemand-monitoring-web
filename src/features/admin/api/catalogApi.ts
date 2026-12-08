import { apiRequest } from '../../../shared/api/httpClient'

// DTOs mirror the backend OpenAPI schemas (http://localhost:8080/v3/api-docs).
export type ServiceResponse = {
  id: string
  name: string
  description?: string
  defaultPrice?: number
  priceSource?: 'CHECKLISTS' | 'UNPRICED'
  imageUrl?: string | null
  fallbackImageUrl?: string | null
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

/** `ServiceRequest`: only `name` is required. */
export type ServiceRequest = {
  name: string
  description?: string
  isActive?: boolean
}

const enc = encodeURIComponent

export const catalogApi = {
  /** `GET /api/services` [BE]: a plain list, no paging. */
  listServices(signal?: AbortSignal) {
    return apiRequest<ServiceResponse[]>('/api/services', { signal })
  },
  /** `GET /api/services/{id}` [BE]. */
  getService(id: string, signal?: AbortSignal) {
    return apiRequest<ServiceResponse>(`/api/services/${enc(id)}`, { signal })
  },
  /** `POST /api/services` [BE]. */
  createService(body: ServiceRequest) {
    return apiRequest<ServiceResponse>('/api/services', {
      method: 'POST',
      body,
    })
  },
  /** `PUT /api/services/{id}` [BE]. */
  updateService(id: string, body: ServiceRequest) {
    return apiRequest<ServiceResponse>(`/api/services/${enc(id)}`, {
      method: 'PUT',
      body,
    })
  },
  /** `PUT /api/services/{id}/image` [BE]: multipart illustration upload. */
  uploadServiceImage(id: string, file: File) {
    const body = new FormData()
    body.append('file', file)
    return apiRequest<ServiceResponse>(`/api/services/${enc(id)}/image`, {
      method: 'PUT',
      body,
    })
  },
  /** `DELETE /api/services/{id}/image` [BE]. */
  removeServiceImage(id: string) {
    return apiRequest<ServiceResponse>(`/api/services/${enc(id)}/image`, {
      method: 'DELETE',
    })
  },
  /** `DELETE /api/services/{id}` [BE]. */
  deleteService(id: string) {
    return apiRequest<void>(`/api/services/${enc(id)}`, { method: 'DELETE' })
  },
}

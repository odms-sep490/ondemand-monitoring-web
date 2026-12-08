import type {
  ServiceRequest,
  ServiceResponse,
} from '../api/catalogApi'
import type { AdminService } from '../types/catalog'

export type ServiceFormValues = {
  name: string
  description: string
  isActive: boolean
}

export function mapService(dto: ServiceResponse): AdminService {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description ?? '',
    defaultPrice: dto.defaultPrice,
    priceSource: dto.priceSource,
    imageUrl: dto.imageUrl ?? null,
    isActive: dto.isActive,
    createdAt: dto.createdAt ?? null,
    updatedAt: dto.updatedAt ?? null,
  }
}

export function emptyServiceForm(): ServiceFormValues {
  return { name: '', description: '', isActive: true }
}

export function serviceToForm(s: AdminService): ServiceFormValues {
  return {
    name: s.name,
    description: s.description,
    isActive: s.isActive,
  }
}

export function toServiceRequest(v: ServiceFormValues): ServiceRequest {
  return {
    name: v.name.trim(),
    description: v.description.trim(),
    isActive: v.isActive,
  }
}

/** Extracts the message and per-field errors from a failed API call. */
export function readApiError(
  err: unknown,
  fallback: string,
): { message: string; fields: Record<string, string> } {
  const fields =
    err && typeof err === 'object' && 'errors' in err
      ? ((err as { errors?: Record<string, string> }).errors ?? {})
      : {}
  const message = err instanceof Error && err.message ? err.message : fallback
  return { message, fields }
}

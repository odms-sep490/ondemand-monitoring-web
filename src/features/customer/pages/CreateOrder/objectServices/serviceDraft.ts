import { ApiError } from '../../../../../shared/api/httpClient'
import { api, type Body, type BodyV2, type Draft } from '../objects/draft'
import type { ServiceOptions } from './contract'

// The draft envelope owns id/version. Only the body is stored as JSONB.
export function adaptServices(draft: Draft, options: ServiceOptions): BodyV2 {
  if (
    draft.version !== options.draftVersion ||
    draft.body.catalogVersion !== options.catalogVersion
  )
    throw new Error('CONFIG_CHANGED')
  const body = draft.body
  if (body.schemaVersion === 2) return body
  return {
    ...body,
    schemaVersion: 2,
    serviceConfigVersion: options.serviceConfigVersion,
    serviceApplications: [],
    customServiceRequests: [],
    pairReasons: [],
  }
}

export function scopedEdit(body: Body | undefined, change: Body): Body {
  if (body?.schemaVersion !== 2 || change.schemaVersion === 2) return change
  return { ...body, ...change, schemaVersion: 2 }
}

export const serviceDelay = { selection: 400, text: 900, immediate: 0 }

// One bounded retry with the same version. A lost successful response will
// result in a conflict rather than overwriting a newer edit.
export async function saveDraft(
  id: string,
  version: number,
  body: Body,
): Promise<Draft> {
  try {
    return await api.save(id, version, body)
  } catch (error) {
    if (
      body.schemaVersion !== 2 ||
      !(error instanceof ApiError) ||
      (error.status !== undefined && error.status < 500)
    )
      throw error
    await new Promise((resolve) => setTimeout(resolve, 400))
    return api.save(id, version, body)
  }
}

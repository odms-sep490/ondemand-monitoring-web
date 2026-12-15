import { apiRequest } from '../../../../../shared/api/httpClient'
import type { FormState, Step } from '../types'
import { preferredTimeLabel, type PreferredTimeCatalogItem } from '../orderActionAgent'

export interface MimiLlmMapAction {
  type: 'NONE' | 'SEARCH_PLACE' | 'DRAW_AREA' | 'CLEAR_AREA'
  query?: string | null
  shape?: 'CIRCLE' | 'RECTANGLE' | 'POLYGON' | null
  areaHa?: number | null
  radiusM?: number | null
}

export interface MimiLlmChecklistAction {
  type: 'NONE' | 'SELECT_ALL' | 'CLEAR_ALL' | 'TOGGLE_ITEM'
  itemName?: string | null
}

export interface MimiLlmRouteResponse {
  handled: boolean
  intent: string
  reply: string
  draftPatch: Partial<FormState>
  navigation: 'NONE' | 'NEXT_STEP' | 'PREV_STEP' | 'GOTO_STEP'
  targetStep: Step | null
  mapAction: MimiLlmMapAction
  checklistAction: MimiLlmChecklistAction
  openSubmitConfirm: boolean
  clearFields?: string[]
  undoLastAction?: boolean
  validateForm?: boolean
  reviewOrder?: boolean
  model?: string
  provider?: string
  elapsedMs?: number
  ttftMs?: number
}

export interface MimiLlmRouteInput {
  utterance: string
  currentStep: Step
  form: FormState
  services: Array<{ id: string; name: string; description?: string | null; defaultPrice?: number | null }>
  preferredTimes: PreferredTimeCatalogItem[]
  checklistItems?: Array<{ id: string; name: string; selected: boolean }>
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  traceId?: string
  signal?: AbortSignal
}

/**
 * Calls the unified backend LLM System & Route Brain (`POST /api/customer/order-conversations/mimi-route`).
 * Returns null if the backend LLM is unreachable or disabled (allowing graceful offline fallback).
 */
export async function routeWithMimiLlm(input: MimiLlmRouteInput): Promise<MimiLlmRouteResponse | null> {
  try {
    const res = await apiRequest<MimiLlmRouteResponse>('/api/customer/order-conversations/mimi-route', {
      method: 'POST',
      headers: input.traceId ? { 'X-MiMi-Trace-Id': input.traceId } : undefined,
      body: {
        utterance: input.utterance,
        currentStep: input.currentStep,
        form: {
          serviceId: input.form.serviceId,
          flightPurpose: input.form.flightPurpose,
          otherFlightPurpose: input.form.otherFlightPurpose,
          description: input.form.description,
          address: input.form.address,
          locationStatus: input.form.locationStatus,
          coverageAreaShape: input.form.coverageAreaShape,
          hasCoverageArea: Boolean(input.form.coverageArea),
          siteContactName: input.form.siteContactName,
          siteContactPhone: input.form.siteContactPhone,
          monitoringRelationship: input.form.monitoringRelationship,
          otherMonitoringRelationship: input.form.otherMonitoringRelationship,
          monitoringAuthorizationConfirmed: input.form.monitoringAuthorizationConfirmed,
          accessNotes: input.form.accessNotes,
          preferredDateFrom: input.form.preferredDateFrom,
          preferredDateTo: input.form.preferredDateTo,
          preferredTimeId: input.form.preferredTimeId,
          termsAccepted: input.form.termsAccepted,
        },
        services: input.services.map((s) => ({
          id: s.id,
          name: s.name,
          description: (s.description ?? '').slice(0, 120),
          defaultPrice: s.defaultPrice ?? null,
        })),
        preferredTimes: input.preferredTimes.map((t) => ({
          id: t.id,
          label: preferredTimeLabel(t),
        })),
        checklistItems: input.checklistItems ?? [],
        history: input.history.slice(-8),
      },
      signal: input.signal,
      timeoutMs: 12_000,
    })
    if (res && res.handled && typeof res.reply === 'string' && res.reply.trim()) {
      return res
    }
    return null
  } catch {
    return null
  }
}

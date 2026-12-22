import { apiRequest } from '../../../../../shared/api/httpClient'
import type { FormState, Step } from '../types'
import { preferredTimeLabel, type PreferredTimeCatalogItem } from '../orderActionAgent'
import {
  executeItemToolAction,
  parseItemToolAction,
  type ItemToolAction,
  type MimiItemContext,
} from '../mimiItemTools'
import { mimiItemMessages } from '../mimiItemTools.messages'
import { getLanguage } from '../../../../../shared/i18n'

export interface MimiLlmMapAction {
  type: 'NONE' | 'SEARCH_PLACE' | 'DRAW_AREA' | 'CLEAR_AREA'
  query?: string | null
  shape?: 'CIRCLE' | 'RECTANGLE' | 'POLYGON' | null
  areaHa?: number | null
  radiusM?: number | null
}

/** One change to the monitoring items, or a quote read-out. It never carries a price or a difficulty. */
export interface MimiLlmItemAction {
  type: 'add' | 'update' | 'remove' | 'read_quote'
  /** 1-based position of the item to update or remove. */
  itemIndex?: number | null
  /** Name of the new item, the new name on update, or the item to remove when there is no index. */
  name?: string | null
  observationTypeCode?: string | null
  heightM?: number | null
  photoCount?: number | null
  /** The item's whole clip list; `clipSeconds` is the same list without descriptions. */
  clips?: Array<{ seconds: number; description?: string | null }> | null
  clipSeconds?: number[] | null
  monitoringDescription?: string | null
}

export interface MimiLlmRouteResponse {
  handled: boolean
  intent: string
  reply: string
  draftPatch: Partial<FormState>
  navigation: 'NONE' | 'NEXT_STEP' | 'PREV_STEP' | 'GOTO_STEP'
  targetStep: Step | null
  mapAction: MimiLlmMapAction
  itemAction?: MimiLlmItemAction | null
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
        items: (input.form.monitoringItems ?? []).map((item, index) => ({
          itemIndex: index + 1,
          name: item.name,
          observationTypeCode: item.observationTypeCode,
          heightM: item.heightM,
          photoCount: item.photoCount,
          clips: item.clips,
          monitoringDescription: item.monitoringDescription.slice(0, 120),
        })),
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

const ITEM_TOOL_TYPES: Record<MimiLlmItemAction['type'], ItemToolAction['type']> = {
  add: 'add_item',
  update: 'update_item',
  remove: 'remove_item',
  read_quote: 'read_quote',
}

/** Translates the router's action into an item tool action, with the same schema check as other callers. */
export function toItemToolAction(action: MimiLlmItemAction): ItemToolAction | null {
  const type = ITEM_TOOL_TYPES[action.type]
  if (!type) return null
  const remove = type === 'remove_item'
  const raw = {
    type,
    itemIndex: action.itemIndex,
    itemName: remove && action.itemIndex == null ? action.name : undefined,
    name: remove ? undefined : action.name,
    observationType: action.observationTypeCode,
    heightM: action.heightM,
    photoCount: action.photoCount,
    clips: action.clips,
    clipSeconds: action.clipSeconds,
    description: action.monitoringDescription,
  }
  // The server sends unused fields as null.
  return parseItemToolAction(Object.fromEntries(Object.entries(raw).filter(([, value]) => value != null)))
}

/** Runs the router's item action through the MiMi item tools (same validation as manual edits). */
export function runMimiLlmItemAction(form: FormState, action: MimiLlmItemAction, ctx: MimiItemContext) {
  const tool = toItemToolAction(action)
  if (!tool) {
    const reply = mimiItemMessages[ctx.lang ?? getLanguage()].actionInvalid
    return { nextForm: form, ok: false, reply, openItemsStep: false }
  }
  const result = executeItemToolAction(form, tool, ctx)
  return {
    nextForm: result.form,
    ok: result.ok,
    reply: result.message,
    openItemsStep: result.ok && tool.type !== 'read_quote',
  }
}

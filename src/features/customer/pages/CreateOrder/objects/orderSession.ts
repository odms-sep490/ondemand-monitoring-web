import type { Details } from '../objectChecklists/OrderPreflight'
import type { Body } from './draft'
import type { FormState } from '../../../lib/createOrder/types'
import type { Launch, Command } from '../objectChecklists/ChecklistWorkspace'

export const ttl = 30 * 60 * 1000
const slot = 'odms.order.creation.v1'
export type OrderSession = {
  owner: string
  id: string
  at: number
  server?: boolean
  area?: Partial<FormState>
  areaMode?: boolean
  active?: string
  service?: string
  board?: string
  editingChecklist?: string
  itemChecks?: Record<
    string,
    {
      extras?: import('../objectServices/ItemChecklist').ItemExtras
      choices: import('../objectChecklists/ChecklistPreview').Choice[]
      complete: boolean
    }
  >
  review?: {
    version: number
    revision: number
    details: Details
    page?: number
  }
  launch?: Launch
  pending?: { version: number; body: Body }
  checklist?: Command
}

function read(): OrderSession | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(slot) || 'null') ?? undefined
  } catch {
    return undefined
  }
}
export function forgetOrder(id: string) {
  try {
    if (read()?.id === id) sessionStorage.removeItem(slot)
  } catch {
    /* storage disabled */
  }
}
export function restoreOrder(owner: string) {
  const entry = read()
  // A new tab can inherit a copy of sessionStorage from its opener.
  const navigation = performance.getEntriesByType?.('navigation')[0] as
    PerformanceNavigationTiming | undefined
  if (
    owner &&
    entry?.owner === owner &&
    navigation?.type === 'reload' &&
    typeof entry.id === 'string' &&
    /^[a-f0-9-]{36}$/i.test(entry.id) &&
    Date.now() - entry.at >= 0 &&
    Date.now() - entry.at < ttl
  )
    return entry
}
export function startOrder(entry: OrderSession) {
  try {
    sessionStorage.setItem(slot, JSON.stringify(entry))
  } catch {
    /* backend still owns the session */
  }
}
export function cachedOrder(id: string) {
  const entry = read()
  return entry?.id === id && Date.now() - entry.at < ttl ? entry : undefined
}
export function rememberOrder(
  id: string,
  patch: Partial<Omit<OrderSession, 'id' | 'owner'>>,
) {
  const entry = cachedOrder(id)
  if (entry) startOrder({ ...entry, ...patch })
}

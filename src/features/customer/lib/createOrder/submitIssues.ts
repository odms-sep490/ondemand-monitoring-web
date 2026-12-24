import { ApiError } from '../../../../shared/api/httpClient'
import type { FormErrors, Step } from './types'

/** One thing that stops the order from being sent, with the step where the customer can fix it. */
export type SubmitIssue = {
  key: string
  step: Step
  message: string
  /** False when the customer cannot fix it themselves (missing configuration): offer support instead. */
  fixable: boolean
}

const STEP_ONE = new Set(['flightPurpose', 'otherFlightPurpose'])
const STEP_TWO = new Set(['address', 'coverageArea', 'latitude', 'longitude', 'monitoringItems', 'monitoringArea'])
const STEP_FOUR = new Set([
  'altitudeM',
  'siteContactName',
  'siteContactPhone',
  'accessNotes',
  'permitStatus',
  'permitNumber',
  'permitDocuments',
  'permitExpiresOn',
  'monitoringRelationship',
  'otherMonitoringRelationship',
  'monitoringAuthorizationConfirmed',
  'monitoringAuthorizationDocuments',
])
const STEP_FIVE = new Set(['preferredDateFrom', 'preferredDateTo', 'preferredTimeId', 'startTime', 'endTime'])

/** The wizard step that owns a form field or a server field path such as `monitoringItems[0].photos[1].description`. */
export function stepOfField(field: string): Step {
  const root = field.split(/[.[]/)[0]
  if (STEP_ONE.has(root)) return 1
  if (STEP_TWO.has(root)) return 2
  if (STEP_FOUR.has(root)) return 4
  if (STEP_FIVE.has(root)) return 5
  return 6
}

/** Conflicts caused by missing setup on our side; other conflicts have their own recovery flow. */
const SYSTEM_CONFLICTS = new Set([
  'ITEM_ORDER_SERVICE_UNAVAILABLE',
  'SERVICE_INACTIVE',
  'SERVICE_NOT_PRICED',
  'DELIVERABLE_TYPE_NOT_FOUND',
])

/** Fields the customer never sees: they are filled by the system, so a problem there is not theirs to fix. */
const SYSTEM_FIELDS = new Set(['deliverableTypeId', 'deliverables', 'serviceId'])

export function issuesFromFormErrors(errors: FormErrors): SubmitIssue[] {
  return (Object.entries(errors) as Array<[string, string | undefined]>)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([key, message]) => ({ key, step: stepOfField(key), message, fixable: !SYSTEM_FIELDS.has(key) }))
}

export type ServerIssueLabels = {
  item: (name: string) => string
  photo: (n: number) => string
  clip: (n: number) => string
}

/** Turns `monitoringItems[1].photos[0].description` into "Mái nhà · Ảnh 1" using the customer's item names. */
export function describeServerField(path: string, itemNames: string[], labels: ServerIssueLabels): string | null {
  const item = /^monitoringItems\[(\d+)\]/.exec(path)
  if (!item) return null
  const index = Number(item[1])
  const parts = [labels.item(itemNames[index]?.trim() || `#${index + 1}`)]
  const photo = /\.photos\[(\d+)\]/.exec(path)
  const clip = /\.clips\[(\d+)\]/.exec(path)
  if (photo) parts.push(labels.photo(Number(photo[1]) + 1))
  if (clip) parts.push(labels.clip(Number(clip[1]) + 1))
  return parts.join(' · ')
}

/**
 * Every field error the server returned, each tied to its step. When the server gave no field map, its own message is
 * kept as one issue so the customer never sees a bare "invalid request" with nothing to follow.
 */
export function issuesFromServerError(
  error: unknown,
  itemNames: string[],
  labels: ServerIssueLabels,
): SubmitIssue[] {
  if (!(error instanceof ApiError)) return []
  const entries = Object.entries(error.errors ?? {}).filter(([, message]) => Boolean(message))
  if (entries.length > 0) {
    return entries.map(([path, message]) => {
      const where = describeServerField(path, itemNames, labels)
      return {
        key: `server:${path}`,
        step: stepOfField(path),
        message: where ? `${where}: ${String(message)}` : String(message),
        fixable: !SYSTEM_FIELDS.has(path.split(/[.[]/)[0]),
      }
    })
  }
  const message = error.message?.trim()
  const status = error.status ?? 0
  if (!message) return []
  if (status === 400 && !error.code?.startsWith('ORDER_CHECKLIST_')) {
    return [{ key: `server:${error.code ?? status}`, step: 6, message, fixable: true }]
  }
  if (status === 409 && error.code && SYSTEM_CONFLICTS.has(error.code)) {
    return [{ key: `server:${error.code}`, step: 6, message, fixable: false }]
  }
  return []
}

/** Keeps the first issue per key and orders them by step, so the list reads like the wizard. */
export function mergeIssues(...groups: SubmitIssue[][]): SubmitIssue[] {
  const seen = new Set<string>()
  const merged: SubmitIssue[] = []
  for (const issue of groups.flat()) {
    const id = `${issue.key}|${issue.message}`
    if (seen.has(id)) continue
    seen.add(id)
    merged.push(issue)
  }
  return merged.sort((a, b) => a.step - b.step)
}

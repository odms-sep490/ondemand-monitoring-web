import { apiRequest } from '../../../../../shared/api/httpClient'
import type { DraftV2, Step } from '../objectServices/contract'

export type ChecklistStep = Step | 'CHECKLISTS' | 'CHECKLISTS_READY'
export type Count =
  | { intent: 'CUSTOMER_SET'; value: number }
  | { intent: 'DEFAULT' | 'CUSTOMER_CLEARED' | 'ADVICE_REQUESTED'; value: null }

export type ChecklistItem = {
  itemKey: string
  objectId: string
  definitionId: string
  definitionRevision: number
  sources: {
    applicationId: string
    selectionIntent: 'DEFAULT' | 'SELECTED' | 'DESELECTED'
  }[]
  overrides: {
    imageCount: Count | null
    videoCount: Count | null
    durationSeconds: Count | null
    notes: string | null
  }
  poiRequirements: {
    poiId: string
    role: 'REFERENCE' | 'PRIORITY' | 'REQUIRED'
    minimumImages: number
  }[]
  referenceIds: string[]
}

// V3 is deliberately outside the union accepted by the V1/V2 editor.
export type ChecklistBody = Omit<
  DraftV2,
  'id' | 'version' | 'schemaVersion' | 'step'
> & {
  schemaVersion: 3
  step: ChecklistStep
  checklistConfigVersion: number
  checklists: ChecklistItem[]
}

export type ChecklistProblem = {
  step: ChecklistStep
  objectId: string | null
  applicationId: string | null
  itemKey: string | null
  field: string
  code:
    | 'INVALID_SOURCE'
    | 'LIMIT_EXCEEDED'
    | 'INCOMPATIBLE_EVIDENCE'
    | 'INVALID_POI'
    | 'REQUIRED_ITEM'
    | 'STALE_CONFIG'
    | 'STALE_DRAFT'
    | 'NEEDS_REVIEW'
  severity: 'BLOCKING' | 'CONFIRMATION' | 'ADVICE' | 'INFO'
}

const thresholds = [
  'itemsPerObject',
  'itemsPerOrder',
  'customPerObject',
  'customPerOrder',
  'sourcesPerOrder',
  'groupsPerItem',
  'pointsPerItem',
  'pointsPerService',
  'pointsPerObject',
  'pointsPerOrder',
  'lineVertices',
  'polygonVertices',
  'imagesPerItem',
  'imagesPerObject',
  'imagesPerOrder',
  'videosPerItem',
  'videosPerObject',
  'videosPerOrder',
  'secondsPerVideo',
  'secondsPerOrder',
  'referencesPerItem',
  'referencesPerPoint',
  'annotationsPerImage',
] as const
const bounds = [
  'draftBytes',
  'referenceBytes',
  'totalReferenceBytes',
  'referencesPerOrder',
  'referencesPerObject',
  'referencesPerRequest',
  'objectsPerOrder',
  'servicesPerObject',
  'applicationsPerOrder',
  'customServicesPerObject',
  'customRequestsPerOrder',
] as const
type Limits = Record<
  (typeof thresholds)[number],
  { warning: number; max: number }
> &
  Record<(typeof bounds)[number], number>

export type ChecklistFeatures = {
  contractVersion: 3
  enabled: boolean
  draft: boolean
  bulk: boolean
  poi: boolean
  review: boolean
  ai: boolean
  writeV3: boolean
  submit: false
  limits: Limits | null
}

const disabled: ChecklistFeatures = {
  contractVersion: 3,
  enabled: false,
  draft: false,
  bulk: false,
  poi: false,
  review: false,
  ai: false,
  writeV3: false,
  submit: false,
  limits: null,
}

function positive(n: number) {
  return Number.isSafeInteger(n) && n > 0
}

export async function loadChecklistFeatures(): Promise<ChecklistFeatures> {
  try {
    const data = await apiRequest<Partial<ChecklistFeatures>>(
      '/api/monitoring-objects/checklist-features',
    )
    const limits = data.limits
    if (
      data.contractVersion !== 3 ||
      data.enabled !== true ||
      !limits ||
      !bounds.every((key) => positive(limits[key])) ||
      !thresholds.every((key) => {
        const pair = limits[key]
        return (
          pair &&
          positive(pair.warning) &&
          positive(pair.max) &&
          pair.warning <= pair.max
        )
      })
    )
      return { ...disabled }

    const draft = data.draft === true
    const review = data.review === true
    return {
      ...disabled,
      enabled: true,
      limits,
      draft,
      writeV3: draft && data.writeV3 === true,
      review,
      bulk: draft && data.bulk === true,
      poi: draft && data.poi === true,
      ai: review && data.ai === true,
    }
  } catch {
    // Older deployments have no checklist capabilities endpoint.
    return { ...disabled }
  }
}

export function supportsCurrentEditor(version: unknown) {
  return version == null || version === 1 || version === 2
}

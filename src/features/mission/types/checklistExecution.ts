import type { RequiredEvidenceType } from '../../../shared/types/domain'

export type ChecklistExecutionStatus =
  'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'UNABLE_TO_VERIFY'
export type ChecklistAssessmentStatus =
  'NOT_ASSESSED' | 'COMPLIANT' | 'NON_COMPLIANT'

export type MissionChecklistExecution = {
  fulfilledByMissionId?: string | null
  fulfilledByMissionCode?: string | null
  id: string
  orderChecklistItemId: string
  objectId?: string | null
  objectName?: string | null
  content: string
  customerRequestDescription?: string | null
  customerExpectedOutputs?: string[] | null
  customerAngles?: string | null
  customerFocusLocation?: string | null
  requestedVideoDurationSeconds?: number | null
  description?: string | null
  executionSteps?: string[] | null
  inputRequirements?: string[] | null
  expectedOutputs?: string[] | null
  displayOrder: number
  sourceType: 'SERVICE_TEMPLATE' | 'CUSTOMER_SELECTED' | 'CUSTOMER_CUSTOM'
  checklistRevision?: number
  guidanceVersion?: number
  guidanceConfirmedVersion?: number | null
  guidanceReady?: boolean
  executionStatus: ChecklistExecutionStatus
  assessmentStatus: ChecklistAssessmentStatus
  assessmentNote?: string | null
  assessedBy?: string | null
  assessedAt?: string | null
  observation: string | null
  unableToVerifyReason: string | null
  startedAt: string | null
  completedAt: string | null
  lastModifiedBy: string | null
  createdAt: string
  updatedAt: string | null
  version: number
  evidencePolicyVersion?: number
  minimumEvidenceCount?: number
  requiredEvidenceType?: RequiredEvidenceType
  eligibleEvidenceCount?: number
  /** Evidence policy V3: both per-type thresholds must be met. */
  minimumImageCount?: number
  minimumVideoCount?: number
  eligibleImageCount?: number
  eligibleVideoCount?: number
  evidenceRequirementSatisfied?: boolean
  readyForFinalApproval?: boolean
  /** Assigned inspector may correct the selection until the order is published. */
  customerSelectionEditable?: boolean
  evidenceReady?: boolean
  blockingReasons?: EvidenceBlockingReason[]
  evidence?: MissionChecklistEvidence[]
}

export type MissionChecklistResponse = {
  evidenceQuantity?: import('../../delivery/deliveryQuantity').DeliveryQuantitySummary | null
  deliveryQuantity?: import('../../delivery/deliveryQuantity').DeliveryQuantitySummary | null

  missionId: string
  legacySnapshot: boolean
  readyForSubmission: boolean
  executions: MissionChecklistExecution[]
  checklistEvidenceReady?: boolean
  readyForMissionCompletion?: boolean
  readyForFinalApproval?: boolean
  blockingReasons?: EvidenceBlockingReason[]
}

export type EvidenceBlockingReason =
  | 'CUSTOMER_MEDIA_ALREADY_SELECTED'
  | 'DELIVERY_MEDIA_QUANTITY_NOT_MET'
  | 'EVIDENCE_MEDIA_QUANTITY_NOT_MET'
  | 'EVIDENCE_SOURCE_NOT_ELIGIBLE'
  | 'EVIDENCE_TYPE_NOT_ELIGIBLE'
  | 'MEDIA_REJECTED'
  | 'MEDIA_NOT_VALIDATED'
  | 'MEDIA_APPROVAL_REQUIRED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'ASSESSMENT_REQUIRED'
  | 'EXECUTION_NOT_TERMINAL'
  | 'EXECUTION_NOT_COMPLETED'
  | 'UNABLE_REASON_REQUIRED'
  | 'CHECKLIST_INTEGRITY_INVALID'
export type EvidenceMediaStatus =
  | 'UPLOAD_PENDING'
  | 'UPLOADING'
  | 'VALIDATING'
  | 'RETRY_REQUIRED'
  | 'MANUAL_UPLOAD_REQUIRED'
  | 'PENDING_MANAGER_APPROVAL'
  | 'AVAILABLE'
  | 'REJECTED'
export type EvidenceEligibility = {
  eligibleForOperationalReadiness: boolean
  eligibleForFinalApproval: boolean
  ineligibilityReason: EvidenceBlockingReason | null
}
export type MissionChecklistEvidence = EvidenceEligibility & {
  /** Staff presentation only; not persisted or used to determine eligibility. */
  localPreviewUrl?: string | null
  localThumbnailUrl?: string | null
  deliveryIdentity?: string
  selectedForCustomer?: boolean
  selectedBy?: string | null
  selectedAt?: string | null
  evidenceId: string
  mediaId: string
  executionId: string
  attachedBy: string
  attachedAt: string
  note: string | null
  version: number
  mediaType: string
  contentType: string
  fileName: string
  mediaStatus: EvidenceMediaStatus | null
  sourceType: string | null
  capturedAt: string
  sourceCapturedAt: string | null
  validatedAt: string | null
  previewUrl?: string | null
  thumbnailUrl?: string | null
  urlExpiresAt: string | null
}
/** Inspector-selected files requiring replacement, scoped to each checklist. */
export type ChecklistEvidenceRejections = Readonly<Record<string, { mediaIds: readonly string[]; reason: string }>>

export type EvidenceCandidate = EvidenceEligibility & {
  mediaId: string
  fileName: string
  mediaType: string
  contentType: string
  status: EvidenceMediaStatus | null
  sourceType: string | null
  capturedAt: string
  validatedAt: string | null
  attachable: boolean
  previewUrl?: string | null
  thumbnailUrl?: string | null
  /** Staff-only presentation sources; never used as evidence identity. */
  localPreviewUrl?: string | null
  localThumbnailUrl?: string | null
  urlExpiresAt: string | null
  alreadyAttachedExecutionIds: string[]
}

export type EvidenceCandidatePage = {
  items: EvidenceCandidate[]
  unavailableSources: Array<'local' | 'uploaded'>
  hasMore: boolean
}
export type EvidenceCandidateLoadResult = EvidenceCandidate[] | EvidenceCandidatePage
export type EvidenceCandidateLoader = (page: number, signal?: AbortSignal) => Promise<EvidenceCandidateLoadResult>

export type DeliverySuggestion = {
  executionVersion: number
  /** The server has a configured provider and a supported rubric for this execution. */
  contentAssessmentAvailable?: boolean
  policyVersion: string
  requiredImageCount: number
  suggestedImageCount: number
  suggestedImageEvidenceIds: string[]
  warnings: string[]
  candidates: {
    evidenceId: string
    recommendation: 'SUGGESTED' | 'RESERVE' | 'REVIEW'
    reasonCodes: string[]
    qualityCheckId?: string | null
  }[]
}

export type ContentAssessmentRequest = {
  expectedVersion: number
  language: 'vi' | 'en'
}

export type ContentAssessmentVerdict = 'MATCH' | 'MISMATCH' | 'UNCERTAIN'

export type ContentAssessment = {
  executionVersion: number
  evidenceId: string
  verdict: ContentAssessmentVerdict
  criteria: {
    code: string
    label: string
    verdict: ContentAssessmentVerdict
    observation: string
  }[]
}

export type CustomerEvidenceSelectionRequest = {
  expectedVersion: number
  evidenceIds: string[]
  confirmSurplus: boolean
}

export type ChecklistExecutionUpdateRequest = {
  assessmentNote?: string | null
  expectedVersion: number
  executionStatus: ChecklistExecutionStatus
  assessmentStatus: ChecklistAssessmentStatus
  observation: string | null
  unableToVerifyReason: string | null
}

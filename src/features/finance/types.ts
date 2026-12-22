import type { ChecklistGuidanceData } from '../../shared/components/ChecklistGuidance'

export type ChecklistGuidanceSnapshot = {
  reviews?: Array<{
    itemId: string
    content: string
    status: 'DUPLICATE' | 'REJECTED'
    managerNote: string | null
    duplicateOfItemId: string | null
    duplicateOfItemContent: string | null
  }>
  schemaVersion: 1
  items: Array<
    ChecklistGuidanceData & {
      itemId: string
      checklistRevision: number
      guidanceVersion: number
    }
  >
}

export type ChecklistGuidanceRequest = {
  expectedChecklistRevision: number
  expectedGuidanceVersion: number
  description: string | null
  executionSteps: string[]
  inputRequirements: string[]
  expectedOutputs: string[]
  confirm: boolean
}

export type ChecklistReviewStatus =
  'PENDING' | 'INCLUDED' | 'ADDITIONAL' | 'DUPLICATE' | 'REJECTED'

export type PricingChecklistItem = ChecklistGuidanceData & {
  guidanceVersion?: number
  guidanceConfirmedVersion?: number | null
  guidanceReady?: boolean
  canEditGuidance?: boolean
  guidanceBlockedReason?: string | null
  id: string
  sourceChecklistId: string | null
  content: string
  displayOrder: number
  sourceType: 'SERVICE_TEMPLATE' | 'CUSTOMER_SELECTED' | 'CUSTOMER_CUSTOM'
  reviewStatus: ChecklistReviewStatus
  duplicateOfItemId?: string | null
  duplicateOfItemContent?: string | null
  managerNote: string | null
  managerQuoteRequired: boolean
  pricingSnapshotVersion?: number
  managerQuotedPrice: number | null
  systemCalculatedPrice?: number | null
  managerPriceAdjustmentReason?: string | null
  managerApprovedAmount?: number | null
  finalAmount?: number | null
  priceDifferenceAmount?: number | null
  priceDifferencePercent?: number | null
  requestedImageCount?: number
  requestedVideoCount?: number
  difficultySnapshot?: 'BASIC' | 'MEDIUM' | 'HARD' | 'VERY_HARD'
  checklistRevision?: number
  required?: boolean
  sourceChecklistVersion?: number | null
}

export type PricingCategory =
  | 'PACKAGE'
  | 'DISTANCE'
  | 'AREA'
  | 'ALTITUDE'
  | 'CHECKLIST'
  | 'OUTPUT'
  | 'RESOURCE'
  | 'TERRAIN'
  | 'CONDITION'
  | 'PERMIT'
  | 'DISCOUNT'
  | 'MANAGER_ADJUSTMENT'
  | 'MEDIA'
  | 'DEPLOYMENT'
  | 'ITEM_BASE'
  | 'DIFFICULTY'

export type QuoteItem = {
  id: string
  orderChecklistItemId: string | null
  type: PricingCategory | 'INCLUDED' | 'ADDITIONAL' | 'ADJUSTMENT'
  description: string
  quantity: number
  unitPrice: number
  amount: number
  displayOrder: number
}

export type Quote = {
  id: string
  orderId: string
  version: number
  status:
    | 'DRAFT'
    | 'PENDING_REVIEW'
    | 'APPROVED'
    | 'REJECTED'
    | 'ACCEPTED_BY_CUSTOMER'
    | 'EXPIRED'
    | 'SUPERSEDED'
  packagePrice: number
  additionalAmount: number
  discountAmount: number
  adjustmentAmount: number
  totalAmount: number
  managerNote: string | null
  approvedByName: string | null
  approvedAt: string | null
  acceptedAt: string | null
  expiresAt?: string | null
  checklistRevision?: number
  checklistGuidanceSnapshot?: ChecklistGuidanceSnapshot | null
  items: QuoteItem[]
  orderCancellationReason?:
    | 'QUOTATION_EXPIRED'
    | 'DEPOSIT_PAYMENT_EXPIRED'
    | 'PERMIT_REJECTED'
    | 'CONTRACT_REVIEW_REQUIRED'
    | 'CONTRACT_SYSTEM_RESPONSIBILITY'
    | 'CONTRACT_CUSTOMER_RESPONSIBILITY'
    | 'MANAGER_REQUEST'
    | 'CUSTOMER_REQUEST'
    | null
  pricingPolicyId?: string
  pricingPolicyVersion?: number
  systemCalculatedAmount?: number
  managerAdjustmentAmount?: number
  adjustmentType?:
    'DISCOUNT' | 'PROMOTION' | 'COMPENSATION' | 'GOODWILL' | 'CORRECTION' | null
  adjustmentReason?: string | null
  adjustmentRequestedById?: string | null
  adjustmentRequestedByName?: string | null
  adjustmentRequestedAt?: string | null
  pricingApprovalStatus?:
    | 'NOT_REQUIRED'
    | 'PENDING_SECOND_MANAGER'
    | 'APPROVED'
    | 'REJECTED'
    | 'BLOCKED_BY_POLICY'
  pricingApprovedByName?: string | null
  pricingApprovedAt?: string | null
  pricingApprovalNote?: string | null
  pricingRevision?: number
  riskFlags?: Array<
    | 'ZERO_PRICE'
    | 'HIGH_DISCOUNT'
    | 'BELOW_MINIMUM_PRICE'
    | 'CUSTOM_WORK_OVERRIDE'
    | 'LARGE_MARKUP'
    | 'REPEATED_OVERRIDE'
  >
}

/** Customer-safe quote: no system amount, manager difference/reason, audit or risk flags. */
export type CustomerQuote = {
  id: string
  orderId: string
  version: number
  status: Quote['status']
  estimatedBaseAmount: number
  approvedAdditionalServiceAmount: number
  finalOrderAmount: number
  pricingFinalized: boolean
  approvedAt: string | null
  acceptedAt: string | null
  expiresAt?: string | null
  checklistRevision?: number
  checklistGuidanceSnapshot?: ChecklistGuidanceSnapshot | null
  items: QuoteItem[]
  orderCancellationReason?:
    | 'QUOTATION_EXPIRED'
    | 'DEPOSIT_PAYMENT_EXPIRED'
    | 'PERMIT_REJECTED'
    | 'CONTRACT_REVIEW_REQUIRED'
    | 'CONTRACT_SYSTEM_RESPONSIBILITY'
    | 'CONTRACT_CUSTOMER_RESPONSIBILITY'
    | 'MANAGER_REQUEST'
    | 'CUSTOMER_REQUEST'
    | null
}

export type PricingBreakdownItem = {
  category: PricingCategory
  description: string
  quantity: number
  unitPrice: number
  amount: number
  orderChecklistItemId?: string | null
}

export type PricingBreakdown = {
  policyId: string
  policyVersion: number
  currency: string
  systemCalculatedAmount: number
  customWork: boolean
  assessmentComplete: boolean
  items: PricingBreakdownItem[]
}

export type DepositStatus = 'WAITING_DEPOSIT' | 'DEPOSIT_PAID'

export type Invoice = {
  contractRequired?: boolean
  contractConfirmedAt?: string | null
  contractSubmittedAt?: string | null
  id: string
  invoiceNumber: string
  orderId: string
  quoteId: string
  totalAmount: number
  depositAmount: number
  paidAmount: number
  remainingAmount: number
  status:
    'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED' | 'REFUNDED'
  depositStatus?: DepositStatus
  issuedAt: string
  /** @deprecated Legacy response field; mission milestones now control post-deposit payments. */
  finalPaymentAllowed?: boolean
  depositExpiresAt?: string | null
  /** @deprecated Legacy response field retained for stored response compatibility. */
  finalPaymentExpiresAt?: string | null
  /** @deprecated Legacy response field retained for stored response compatibility. */
  finalPaymentStartedAt?: string | null
  orderCancellationReason?:
    | 'QUOTATION_EXPIRED'
    | 'DEPOSIT_PAYMENT_EXPIRED'
    | 'PERMIT_REJECTED'
    | 'CONTRACT_REVIEW_REQUIRED'
    | 'CONTRACT_SYSTEM_RESPONSIBILITY'
    | 'CONTRACT_CUSTOMER_RESPONSIBILITY'
    | 'MANAGER_REQUEST'
    | 'CUSTOMER_REQUEST'
    | null
}

export type Payment = {
  id: string
  invoiceId: string
  paymentCode: number
  type: 'DEPOSIT' | 'FINAL_PAYMENT' | 'MISSION_PAYMENT' | 'REFUND' | 'SUPPLEMENTARY'
  missionPaymentMilestoneId?: string | null
  amount: number
  currency: 'VND'
  status:
    | 'PENDING'
    | 'PROCESSING'
    | 'SUCCESS'
    | 'FAILED'
    | 'CANCELLED'
    | 'REFUNDED'
    | 'REQUIRES_REVIEW'
  provider: 'VNPAY' | 'PAYOS'
  paymentUrl: string | null
  transactionReference: string
  providerTransactionId: string | null
  paidAt: string | null
  orderId?: string | null
  supplementaryQuoteId?: string | null
}

export type MissionPaymentMilestoneStatus =
  'NOT_YET_DUE' | 'UNPAID' | 'PENDING' | 'EXPIRED' | 'PAID' | 'CANCELLED'

export type MissionPaymentMilestone = {
  id: string
  missionId: string
  missionCode: string
  scopeLabel: string | null
  amount: number
  currency: 'VND'
  status: MissionPaymentMilestoneStatus
  handedOverAt: string | null
  paymentExpiresAt: string | null
  payments: Payment[]
}

export type MissionPaymentAllocation = {
  invoiceId: string
  allocationTargetAmount: number
  allocatedAmount: number
  allocationComplete: boolean
  milestones: MissionPaymentMilestone[]
}

export type MissionFinancialPaymentHistoryEntry = {
  id: string
  type: 'DEPOSIT' | 'MISSION_PAYMENT' | 'SUPPLEMENTARY'
  amount: number
  status: string
  provider: string
  transactionReferenceMasked: string | null
  paidAt: string | null
}

export type MissionFinancialSummary =
  | { missionId: string; purpose: 'REWORK' }
  | {
      missionId: string
      purpose: 'ORIGINAL'
      currency: 'VND'
      missionGrossChecklistAmount: number | null
      priceBreakdown?: {
        checklistAmount: number
        allocatedAdjustment: number
        missionTotalAmount: number
        allocatedDeposit: number
        milestoneAmount: number
      } | null
      invoice: {
        invoiceId: string
        totalAmount: number
        depositAmount: number
        paidAmount: number
        remainingAmount: number
        depositStatus: DepositStatus
        issuedAt: string
        depositExpiresAt: string | null
      } | null
      depositPayments: MissionFinancialPaymentHistoryEntry[]
      missionPayment: {
        milestoneId: string
        amount: number
        status: MissionPaymentMilestoneStatus
        handedOverAt: string | null
        paymentExpiresAt: string | null
        payments: MissionFinancialPaymentHistoryEntry[]
      } | null
    }

export type PricingReview = {
  orderId: string
  orderCode: string | null
  customerName: string
  serviceName: string
  basePackagePrice: number
  checklistItems: PricingChecklistItem[]
  currentQuote: Quote | null
  quoteHistory: Quote[]
  systemCalculation?: PricingBreakdown
  currentManagerId?: string
  managerMaxDiscountPercent?: number | null
  managerMaxMarkupPercent?: number | null
  checklistRevision?: number
}

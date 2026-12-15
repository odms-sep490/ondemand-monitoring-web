/**
 * MIMI AI V20 — Deterministic Next Question Engine, Workflow Guard,
 * Navigation Handshake, Map Command Executor & Developer Debug Observability.
 */

import type { FormState, Step } from '../types'
import {
  captureApplicationStateV20,
  getFieldStepIndexV20,
  getStepDefinitionV20,
  WORKFLOW_FIELDS_V20,
  type ApplicationStateSnapshotV20,
} from './workflowRegistryV20'
import {
  createMapHistory,
  executeMapToolV20,
  type MapGeometryHistoryState,
  type MapToolNameV20,
} from './mapToolsV20'

// ── Developer Debug Observability (never exposed to customers or API keys) ───

export interface DebugTraceV20 {
  turnId: string
  stateVersion: number
  actualStep: Step
  expectedStep: Step
  currentField: string | null
  missingFields: string[]
  nextField: string | null
  llmProposedField: string | null
  toolName: string | null
  toolResult: string | null
  navigationResult: string | null
  validationResult: boolean
  guardDecision: 'ALLOW' | 'BLOCK_WRONG_STEP' | 'BLOCK_HALLUCINATED_FIELD' | 'BLOCK_STALE_STATE' | 'BLOCK_PREMATURE_NAV'
  responseLatencyMs: number
  ttsLatencyMs?: number
}

const debugTraceRing: DebugTraceV20[] = []

export function recordDebugTraceV20(trace: DebugTraceV20): void {
  debugTraceRing.push(trace)
  if (debugTraceRing.length > 100) debugTraceRing.shift()
}

export function getDebugTracesV20(): readonly DebugTraceV20[] {
  return debugTraceRing
}

export function clearDebugTracesV20(): void {
  debugTraceRing.length = 0
}

// ── Deterministic Next Question Engine ───────────────────────────────────────

export interface NextQuestionDecisionV20 {
  step: Step
  nextField: string | null
  forbiddenFields: string[]
  question: string
  stepComplete: boolean
  reason: string
}

export function computeNextQuestionV20(snapshot: ApplicationStateSnapshotV20): NextQuestionDecisionV20 {
  const step = snapshot.currentStep
  const forbiddenFields = Object.values(WORKFLOW_FIELDS_V20)
    .filter((f) => f.stepIndex !== step)
    .map((f) => f.fieldId)

  // Step 2 — Location & Monitoring Area (Cases A, B, C, E, F)
  if (step === 2) {
    if (!snapshot.selectedLocation.confirmed) {
      const invalidAddr = snapshot.invalidFields.address
      return {
        step: 2,
        nextField: 'address',
        forbiddenFields,
        question: invalidAddr
          ? `${invalidAddr} Bạn chọn lại địa chỉ trong vùng hoạt động giúp MiMi nhé!`
          : 'Bạn muốn drone giám sát ở địa chỉ hoặc khu vực nào nè?',
        stepComplete: false,
        reason: invalidAddr ? 'STEP2_INVALID_ADDRESS' : 'STEP2_CASE_A_MISSING_ADDRESS',
      }
    }

    if (!snapshot.mapGeometry.valid) {
      // Case F: geometry exists but invalid
      if (snapshot.mapGeometry.geometry && snapshot.invalidFields.coverageArea) {
        return {
          step: 2,
          nextField: 'coverageArea',
          forbiddenFields,
          question: `${snapshot.invalidFields.coverageArea} Bạn vẽ hoặc khoanh lại vùng giám sát hợp lệ trên bản đồ giúp MiMi nha!`,
          stepComplete: false,
          reason: 'STEP2_CASE_F_INVALID_GEOMETRY',
        }
      }
      // Case C: shape selected, no geometry yet
      if (snapshot.mapGeometry.shape && !snapshot.mapGeometry.geometry) {
        const shapeLabel =
          snapshot.mapGeometry.shape === 'CIRCLE'
            ? 'hình tròn'
            : snapshot.mapGeometry.shape === 'RECTANGLE'
              ? 'hình chữ nhật'
              : 'đa giác'
        return {
          step: 2,
          nextField: 'coverageArea',
          forbiddenFields,
          question: `Bạn đã chọn ${shapeLabel} rồi nè. Bạn muốn khoanh vùng diện tích khoảng bao nhiêu hecta (hoặc bán kính bao nhiêu mét)?`,
          stepComplete: false,
          reason: 'STEP2_CASE_C_SHAPE_WITHOUT_GEOMETRY',
        }
      }
      // Case B: address confirmed, no geometry yet
      return {
        step: 2,
        nextField: 'coverageArea',
        forbiddenFields,
        question: 'MiMi đã xác định được vị trí rồi nha. Bạn muốn khoanh vùng hình tròn, hình chữ nhật hay đa giác nè?',
        stepComplete: false,
        reason: 'STEP2_CASE_B_MISSING_GEOMETRY',
      }
    }

    // Case E: both address and geometry valid -> ready for next step
    return {
      step: 2,
      nextField: null,
      forbiddenFields: [],
      question: `MiMi đã xác minh vị trí và vùng giám sát (${snapshot.mapGeometry.areaHa} ha) hợp lệ rồi nè. Mình sang bước 3 nhé!`,
      stepComplete: true,
      reason: 'STEP2_CASE_E_COMPLETE',
    }
  }

  // Generic deterministic rule for Steps 1, 3, 4, 5, 6
  const nextReq = snapshot.currentStepMissingRequired[0]
  if (nextReq) {
    const def = WORKFLOW_FIELDS_V20[nextReq]
    const invalidMsg = snapshot.invalidFields[nextReq]
    return {
      step,
      nextField: nextReq,
      forbiddenFields,
      question: invalidMsg ? `${invalidMsg} ${def.questionTemplate}` : def.questionTemplate,
      stepComplete: false,
      reason: invalidMsg ? `STEP${step}_INVALID_${nextReq}` : `STEP${step}_MISSING_${nextReq}`,
    }
  }

  // Optional fields on Step 1 (description, areaFiles) if not yet filled or skipped
  if (step === 1 && snapshot.currentStepMissingOptional.length > 0) {
    const nextOpt = snapshot.currentStepMissingOptional[0]
    const def = WORKFLOW_FIELDS_V20[nextOpt]
    return {
      step: 1,
      nextField: nextOpt,
      forbiddenFields,
      question: def.questionTemplate,
      stepComplete: false,
      reason: `STEP1_OPTIONAL_${nextOpt}`,
    }
  }

  // Current step complete!
  return {
    step,
    nextField: null,
    forbiddenFields: [],
    question:
      step < 6
        ? `Bước ${step} đã đủ thông tin hợp lệ rồi nè. Mình chuyển sang bước ${step + 1} nha!`
        : 'Tất cả thông tin 6 bước đã đầy đủ. Bạn kiểm tra lại và xác nhận để MiMi gửi yêu cầu nhé!',
    stepComplete: true,
    reason: `STEP${step}_COMPLETE`,
  }
}

// ── Workflow Guard (Blocks wrong-step, hallucinated, stale responses BEFORE TTS) ─

export interface WorkflowGuardInputV20 {
  snapshot: ApplicationStateSnapshotV20
  proposedField: string | null
  proposedReply: string
  responseStateVersion?: number
  allowCrossStepNavigation?: boolean
}

export interface WorkflowGuardResultV20 {
  allowed: boolean
  decision: DebugTraceV20['guardDecision']
  safeField: string | null
  safeReply: string
  reason?: string
}

const WRONG_STEP_REPLY_PATTERNS: Partial<Record<Step, RegExp>> = {
  1: /\b(người liên hệ|số điện thoại liên hệ|ngày bắt đầu bay|khoanh vùng)\b/i,
  2: /\b(người liên hệ|số điện thoại liên hệ|ngày bắt đầu bay|khung giờ bay|điều khoản dịch vụ)\b/i,
  3: /\b(người liên hệ|số điện thoại liên hệ|ngày bắt đầu bay|điều khoản dịch vụ)\b/i,
}

export function runWorkflowGuardV20(input: WorkflowGuardInputV20): WorkflowGuardResultV20 {
  const { snapshot, proposedField, proposedReply, responseStateVersion, allowCrossStepNavigation } = input
  const deterministic = computeNextQuestionV20(snapshot)

  // 1. Stale response check (Case 12)
  if (typeof responseStateVersion === 'number' && responseStateVersion !== snapshot.stateVersion) {
    return {
      allowed: false,
      decision: 'BLOCK_STALE_STATE',
      safeField: deterministic.nextField,
      safeReply: '',
      reason: `Stale response version ${responseStateVersion} != current ${snapshot.stateVersion}`,
    }
  }

  // 2. Hallucinated fieldId check
  if (proposedField && proposedField !== 'reviewConfirm' && !WORKFLOW_FIELDS_V20[proposedField]) {
    return {
      allowed: false,
      decision: 'BLOCK_HALLUCINATED_FIELD',
      safeField: deterministic.nextField,
      safeReply: deterministic.question,
      reason: `Field "${proposedField}" does not exist in WORKFLOW_FIELDS_V20`,
    }
  }

  // 3. Wrong-step field check while current step has missing required fields
  if (
    !allowCrossStepNavigation &&
    snapshot.currentStepMissingRequired.length > 0 &&
    proposedField
  ) {
    const fieldStep = getFieldStepIndexV20(proposedField)
    if (fieldStep !== null && fieldStep !== snapshot.currentStep) {
      return {
        allowed: false,
        decision: 'BLOCK_WRONG_STEP',
        safeField: deterministic.nextField,
        safeReply: deterministic.question,
        reason: `Blocked wrong-step field "${proposedField}" (Step ${fieldStep}) while UI is on Step ${snapshot.currentStep}`,
      }
    }
  }

  // 4. Text-level wrong-step leak guard (catches LLM hallucinating Step 4 contact question while on Step 2!)
  const forbiddenTextRe = WRONG_STEP_REPLY_PATTERNS[snapshot.currentStep]
  if (
    !allowCrossStepNavigation &&
    (snapshot.currentStep === 2 || snapshot.currentStepMissingRequired.length > 0) &&
    forbiddenTextRe &&
    forbiddenTextRe.test(proposedReply)
  ) {
    return {
      allowed: false,
      decision: 'BLOCK_WRONG_STEP',
      safeField: deterministic.nextField,
      safeReply: deterministic.question,
      reason: `Blocked wrong-step phrasing in reply while UI is on Step ${snapshot.currentStep}`,
    }
  }

  return {
    allowed: true,
    decision: 'ALLOW',
    safeField: proposedField ?? deterministic.nextField,
    safeReply: proposedReply,
  }
}

// ── Navigation Handshake ─────────────────────────────────────────────────────

export interface NavigationHandshakeResultV20 {
  ok: boolean
  previousStep: Step
  actualStep: Step
  reason?: string
}

export function executeNavigationHandshakeV20(params: {
  snapshot: ApplicationStateSnapshotV20
  targetStep: Step
  navigate: (step: Step) => boolean | void
  readActualStep: () => Step
  bypassValidationForBacktrack?: boolean
}): NavigationHandshakeResultV20 {
  const { snapshot, targetStep, navigate, readActualStep, bypassValidationForBacktrack } = params
  const prevStep = snapshot.currentStep

  // Forward navigation MUST pass validation of current step
  if (targetStep > prevStep && !bypassValidationForBacktrack) {
    if (!snapshot.navigationAvailability.stepValidity[prevStep]) {
      return {
        ok: false,
        previousStep: prevStep,
        actualStep: prevStep,
        reason: `Step ${prevStep} validation incomplete: missing ${snapshot.currentStepMissingRequired.join(', ')}`,
      }
    }
  }

  const navRet = navigate(targetStep)
  if (navRet === false) {
    return {
      ok: false,
      previousStep: prevStep,
      actualStep: readActualStep(),
      reason: 'NAVIGATION_REJECTED_OR_TIMEOUT',
    }
  }

  const actualStep = readActualStep()
  if (actualStep !== targetStep) {
    return {
      ok: false,
      previousStep: prevStep,
      actualStep,
      reason: `NAVIGATION_UNCONFIRMED (expected ${targetStep}, actual ${actualStep})`,
    }
  }

  return { ok: true, previousStep: prevStep, actualStep }
}

// ── V20 Unified Turn Processor (Step 2 Map, Cross-Step, Backtracking, Guard) ─

function normalizeVi(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9.,\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface MimiV20SessionState {
  stateVersion: number
  skippedOptionalFields: Set<string>
  mapHistory: MapGeometryHistoryState
  checkpointStep: Step | null
  pendingConfirmation: { tool: MapToolNameV20; args: Record<string, unknown> } | null
}

export function createMimiV20SessionState(): MimiV20SessionState {
  return {
    stateVersion: 1,
    skippedOptionalFields: new Set<string>(),
    mapHistory: createMapHistory(),
    checkpointStep: null,
    pendingConfirmation: null,
  }
}

export interface MimiV20TurnResult {
  handled: boolean
  intent: string
  nextForm: FormState
  nextStep: Step
  nextField: string | null
  reply: string
  mutated: boolean
  toolName: string | null
  requiresConfirmation?: boolean
  openFinalConfirmModal?: boolean
  snapshot: ApplicationStateSnapshotV20
  debugTrace: DebugTraceV20
}

export interface ChecklistActionsV20 {
  checklistSelectAll?: () => unknown
  checklistClearAll?: () => unknown
  checklistSelectMandatoryOnly?: () => unknown
  checklistToggleItem?: (index: number | undefined, keyword: string | undefined, selected: boolean) => unknown
  checklistSetImages?: (count: number) => unknown
  checklistSetVideos?: (count: number) => unknown
}

export function runMimiV20Turn(params: {
  utterance: string
  form: FormState
  step: Step
  services: Array<{ id: string; name: string; defaultPrice?: number | null }>
  preferredTimes?: Array<{ id: string; name?: string; label?: string }>
  checklistValid: boolean
  checklistActions?: ChecklistActionsV20
  session: MimiV20SessionState
  navigate?: (step: Step) => boolean | void
  readActualStep?: () => Step
  onRequestFinalConfirm?: () => void
}): MimiV20TurnResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const { utterance, services, checklistValid, session } = params
  let currentForm: FormState = { ...params.form }
  let currentStep: Step = params.step
  let mutated = false
  let toolName: string | null = null
  let toolResultMsg: string | null = null
  let navResultMsg: string | null = null
  let requiresConfirmation = false
  let openFinalConfirmModal = false

  const norm = normalizeVi(utterance)
  const turnId = `v20-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const beforeSnap = captureApplicationStateV20({
    stateVersion: session.stateVersion,
    step: currentStep,
    form: currentForm,
    services,
    checklistValid,
    skippedOptionalFields: session.skippedOptionalFields,
  })

  const finalize = (
    handled: boolean,
    intent: string,
    proposedReply: string,
    proposedField: string | null,
    allowCrossStepNav = false,
  ): MimiV20TurnResult => {
    if (mutated) session.stateVersion += 1
    const afterSnap = captureApplicationStateV20({
      stateVersion: session.stateVersion,
      step: currentStep,
      form: currentForm,
      services,
      checklistValid,
      skippedOptionalFields: session.skippedOptionalFields,
    })
    const guard = runWorkflowGuardV20({
      snapshot: afterSnap,
      proposedField,
      proposedReply,
      responseStateVersion: session.stateVersion,
      allowCrossStepNavigation: allowCrossStepNav,
    })
    const latency = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0) * 100) / 100
    const trace: DebugTraceV20 = {
      turnId,
      stateVersion: afterSnap.stateVersion,
      actualStep: afterSnap.currentStep,
      expectedStep: currentStep,
      currentField: beforeSnap.currentStepMissingRequired[0] ?? null,
      missingFields: afterSnap.missingFields,
      nextField: guard.safeField,
      llmProposedField: proposedField,
      toolName,
      toolResult: toolResultMsg,
      navigationResult: navResultMsg,
      validationResult: afterSnap.navigationAvailability.stepValidity[afterSnap.currentStep],
      guardDecision: guard.decision,
      responseLatencyMs: latency,
    }
    recordDebugTraceV20(trace)
    return {
      handled,
      intent,
      nextForm: currentForm,
      nextStep: currentStep,
      nextField: guard.safeField,
      reply: guard.safeReply,
      mutated,
      toolName,
      requiresConfirmation,
      openFinalConfirmModal,
      snapshot: afterSnap,
      debugTrace: trace,
    }
  }

  // 1. Greeting on ANY step (Case 05: brief greeting + current step's missing field, NEVER resets to Step 1!)
  if (/^(hello|hi|hey|alo|xin chao|chao|chao mimi|mimi oi)(\s+(mimi|ban|em|oi|nha|nhe)){0,2}$/.test(norm)) {
    const nq = computeNextQuestionV20(beforeSnap)
    return finalize(true, 'GREETING', `Chào bạn nè! ${nq.question}`, nq.nextField)
  }

  // 1b. Step 1 — Conditional "Mục đích khác" (`flightPurpose = 'OTHER'` & `otherFlightPurpose`)
  if (currentStep === 1) {
    const cleanRawStep1 = utterance.trim().replace(/[.!?]+$/g, '').trim()
    const normStep1 = norm.replace(/[.,]+$/g, '').trim()
    const isGarbageOther = (val: string) =>
      /^(muc dich khac|dich khac|khac|muc khac)$/.test(normalizeVi(val))

    // Case A: Bare "Chọn mục đích khác" / "Mục đích khác" -> select OTHER with empty detail & ask clearly
    if (/^(chon |doi sang |chuyen sang |lay )?(muc dich khac|muc khac)$/.test(normStep1)) {
      currentForm = { ...currentForm, flightPurpose: 'OTHER', otherFlightPurpose: '' }
      mutated = true
      toolName = 'select_flight_purpose'
      toolResultMsg = 'SELECT_FLIGHT_PURPOSE=OTHER'
      return finalize(
        true,
        'STEP1_SELECT_OTHER_PURPOSE',
        'MiMi đã chọn Mục đích khác rồi nè. Bạn nói rõ mục đích chuyến bay cụ thể để MiMi điền vào ô "Mô tả mục đích chuyến bay khác" nhé!',
        'otherFlightPurpose',
      )
    }

    // Case B: Explicit "Mục đích khác là ..." or (when already OTHER) "Mục đích của tôi là ..."
    const oneShotOther = cleanRawStep1.match(/(?:mục đích khác)\s*(?:là|:)\s*(.+)/i)
    const explicitOtherWhenSelected =
      currentForm.flightPurpose === 'OTHER'
        ? cleanRawStep1.match(/(?:mục đích(?:\s+chuyến bay)?(?:\s+của\s+(?:tôi|mình|anh|chị|em))?)\s*(?:là|:)\s*(.+)/i)
        : null
    const explicitDetail = (oneShotOther?.[1] ?? explicitOtherWhenSelected?.[1])?.trim()
    if (explicitDetail && explicitDetail.length >= 2 && !isGarbageOther(explicitDetail)) {
      const detail = explicitDetail.slice(0, 200)
      currentForm = { ...currentForm, flightPurpose: 'OTHER', otherFlightPurpose: detail }
      mutated = true
      toolName = 'update_field'
      toolResultMsg = `SET_OTHER_FLIGHT_PURPOSE=${detail}`
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 1,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      const nq = computeNextQuestionV20(afterSnap)
      return finalize(
        true,
        'STEP1_SET_OTHER_PURPOSE',
        `MiMi đã điền mục đích chuyến bay khác là "${detail}" rồi nè. ${nq.question}`,
        nq.nextField,
      )
    }

    // Case C: Direct answer when flightPurpose is OTHER and detail is empty (or corrupted garbage like "đích khác")
    if (
      currentForm.flightPurpose === 'OTHER' &&
      (!currentForm.otherFlightPurpose.trim() || isGarbageOther(currentForm.otherFlightPurpose)) &&
      cleanRawStep1.length >= 2 &&
      !isGarbageOther(cleanRawStep1) &&
      !/(doi dich vu|chon dich vu|kiem tra nha xuong|giam sat khu vuc|giam sat rung|giam sat cong trinh|do dac|nong nghiep|quay lai|tiep tuc|huy|dung)/.test(normStep1)
    ) {
      const detail = cleanRawStep1.slice(0, 200)
      currentForm = { ...currentForm, otherFlightPurpose: detail }
      mutated = true
      toolName = 'update_field'
      toolResultMsg = `SET_OTHER_FLIGHT_PURPOSE=${detail}`
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 1,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      const nq = computeNextQuestionV20(afterSnap)
      return finalize(
        true,
        'STEP1_FILL_OTHER_PURPOSE',
        `MiMi đã điền mục đích chuyến bay khác là "${detail}" rồi nè. ${nq.question}`,
        nq.nextField,
      )
    }
  }

  // 2. Explicit "Tiếp tục đi" / forward navigation with Handshake (Case 04, Case 06, Case 09)
  if (/^(tiep tuc|qua buoc|buoc tiep theo|sang buoc|next|di tiep)/.test(norm)) {
    const targetStep = Math.min(6, currentStep + 1) as Step
    let simulatedStep = currentStep
    const navFn = params.navigate ?? ((s: Step) => { simulatedStep = s; return true })
    const readStep = params.readActualStep ?? (() => simulatedStep)
    const hs = executeNavigationHandshakeV20({
      snapshot: beforeSnap,
      targetStep,
      navigate: navFn,
      readActualStep: readStep,
    })
    navResultMsg = hs.ok ? `NAV_OK_${hs.actualStep}` : (hs.reason ?? 'NAV_FAILED')
    if (!hs.ok) {
      const nq = computeNextQuestionV20(beforeSnap)
      const prefix = hs.reason?.includes('TIMEOUT') || hs.reason?.includes('UNCONFIRMED')
        ? 'Chưa chuyển được bước trên giao diện, mình giữ nguyên bước hiện tại nhé. '
        : `Bước ${currentStep} (${getStepDefinitionV20(currentStep).stepName}) chưa hoàn thành hợp lệ nên chưa qua bước sau được nha. `
      return finalize(true, 'NAVIGATION_BLOCKED', `${prefix}${nq.question}`, nq.nextField)
    }
    currentStep = hs.actualStep
    mutated = true
    const nextSnap = captureApplicationStateV20({
      stateVersion: session.stateVersion + 1,
      step: currentStep,
      form: currentForm,
      services,
      checklistValid,
      skippedOptionalFields: session.skippedOptionalFields,
    })
    const nq = computeNextQuestionV20(nextSnap)
    return finalize(true, 'NAVIGATION_NEXT', `Mình đã chuyển sang bước ${currentStep} (${nextSnap.currentStepName}) rồi nè. ${nq.question}`, nq.nextField, true)
  }

  // 3. Cross-step service change from Step 2+ (Case 08: checkpoint -> change service -> resume Step 2!)
  if (currentStep >= 2 && /(doi dich vu|chuyen dich vu|doi sang).*(nha xuong|khu vuc|rung|cong trinh)/.test(norm)) {
    const targetSvc = services.find((s) => {
      const sn = normalizeVi(s.name)
      return norm.includes(sn) || (sn.includes('rung') && norm.includes('rung')) || (sn.includes('nha xuong') && norm.includes('nha xuong')) || (sn.includes('cong trinh') && norm.includes('cong trinh')) || (sn.includes('khu vuc') && norm.includes('khu vuc'))
    })
    if (targetSvc) {
      session.checkpointStep = currentStep
      currentForm = { ...currentForm, serviceId: targetSvc.id }
      mutated = true
      toolName = 'select_service'
      toolResultMsg = `UPDATED_SERVICE_${targetSvc.id}_RESUMED_STEP_${currentStep}`
      const resumedSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: currentStep,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      const nq = computeNextQuestionV20(resumedSnap)
      return finalize(
        true,
        'CROSS_STEP_CORRECTION',
        `MiMi đã đổi dịch vụ sang ${targetSvc.name} và giữ nguyên vị trí ở bước ${currentStep} rồi nè. ${nq.question}`,
        nq.nextField,
      )
    }
  }

  // 4. Cross-step info capture while on Step 2 (Case 10: user gives contact name while on Step 2 -> store & resume Step 2!)
  if (currentStep === 2 && /(ten nguoi lien he|nguoi lien he|lien he anh|lien he chi|ten lien he)/.test(norm)) {
    const m = utterance.match(/(?:tên người liên hệ|người liên hệ|tên liên hệ|liên hệ(?:\s+anh|\s+chị)?)\s*(?:là|:)?\s*([A-ZÀ-Ỹa-zà-ỹ\s]{2,40})/i)
    if (m && m[1]) {
      const contactName = m[1].trim()
      currentForm = { ...currentForm, siteContactName: contactName }
      mutated = true
      toolName = 'update_field'
      toolResultMsg = `CAPTURED_CROSS_STEP_siteContactName=${contactName}`
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 2,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      const nq = computeNextQuestionV20(afterSnap)
      return finalize(
        true,
        'CROSS_STEP_INFO_CAPTURE',
        `MiMi đã ghi nhận người liên hệ "${contactName}" cho bước 4 rồi nha. Mình hoàn tất tiếp bước 2 trước nhé: ${nq.question}`,
        nq.nextField,
      )
    }
  }

  // 5. Step 2 Map & Geometry Commands (Cases B, C, D, E, F, Case 11)
  if (currentStep === 2) {
    // 5a. Confirm pending anomalous area
    if (session.pendingConfirmation && /^(dung|xac nhan|chinh xac|dong y|ok)/.test(norm)) {
      const pending = session.pendingConfirmation
      session.pendingConfirmation = null
      const res = executeMapToolV20(pending.tool, { ...pending.args, confirmed: true }, currentForm, session.mapHistory)
      toolName = res.tool
      toolResultMsg = res.message
      if (res.ok) {
        currentForm = res.nextForm
        mutated = true
      }
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 2,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      const nq = computeNextQuestionV20(afterSnap)
      return finalize(true, 'MAP_GEOMETRY_CONFIRMED', `${res.message} ${nq.question}`, nq.nextField)
    }

    // 5b. Clear / Undo / Redo geometry
    if (/(xoa vung|bo vung|clear vung)/.test(norm)) {
      const res = executeMapToolV20('clear_geometry', {}, currentForm, session.mapHistory)
      toolName = res.tool
      toolResultMsg = res.message
      currentForm = res.nextForm
      mutated = true
      return finalize(true, 'MAP_CLEAR_GEOMETRY', `${res.message} Bạn muốn khoanh lại hình tròn, hình chữ nhật hay đa giác nè?`, 'coverageArea')
    }
    if (/(hoan tac vung|undo vung)/.test(norm)) {
      const res = executeMapToolV20('undo_geometry', {}, currentForm, session.mapHistory)
      toolName = res.tool
      toolResultMsg = res.message
      if (res.ok) { currentForm = res.nextForm; mutated = true }
      return finalize(true, 'MAP_UNDO_GEOMETRY', res.message, 'coverageArea')
    }

    // 5c. Parse area (hectares) or radius (meters) or dimensions
    const haMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(?:ha|hecta|hec ta)/)
    const radiusMatch = norm.match(/(?:ban kinh|r\s*=)\s*(\d+(?:[.,]\d+)?)\s*(?:m|met)?/)
    const hectares = haMatch ? Number(haMatch[1].replace(',', '.')) : undefined
    const radiusM = radiusMatch ? Number(radiusMatch[1].replace(',', '.')) : undefined
    const wantsCircle = /(hinh tron|tron|vong tron)/.test(norm)
    const wantsRect = /(hinh chu nhat|chu nhat|hinh vuong)/.test(norm)
    const wantsPoly = /(da giac|tu ve)/.test(norm)

    // Draw circle or rectangle when area/radius provided (Case D: area-first supported!)
    if (hectares || radiusM) {
      const shapeTool: MapToolNameV20 =
        wantsRect || (!wantsCircle && currentForm.coverageAreaShape === 'RECTANGLE')
          ? 'draw_rectangle'
          : 'draw_circle'
      const args: Record<string, unknown> = {}
      if (hectares) args.hectares = hectares
      if (radiusM) args.radiusM = radiusM

      const res = executeMapToolV20(shapeTool, args, currentForm, session.mapHistory)
      toolName = res.tool
      toolResultMsg = res.message
      if (res.requiresConfirmation) {
        requiresConfirmation = true
        session.pendingConfirmation = { tool: shapeTool, args }
        return finalize(true, 'MAP_AREA_CONFIRMATION', res.message, 'coverageArea')
      }
      if (res.ok) {
        currentForm = res.nextForm
        mutated = true
        const afterSnap = captureApplicationStateV20({
          stateVersion: session.stateVersion + 1,
          step: 2,
          form: currentForm,
          services,
          checklistValid,
          skippedOptionalFields: session.skippedOptionalFields,
        })
        const nq = computeNextQuestionV20(afterSnap)
        return finalize(true, 'MAP_DRAW_GEOMETRY', `${res.message} ${nq.question}`, nq.nextField)
      }
      return finalize(true, 'MAP_DRAW_FAILED', res.message, beforeSnap.selectedLocation.confirmed ? 'coverageArea' : 'address')
    }

    // Shape-only selection ("Hình tròn", "Đổi sang hình chữ nhật", "Đa giác") -> Case C
    if (wantsCircle || wantsRect || wantsPoly) {
      const shape = wantsCircle ? 'CIRCLE' : wantsRect ? 'RECTANGLE' : 'POLYGON'
      const res = executeMapToolV20('select_geometry_type', { shape }, currentForm, session.mapHistory)
      toolName = res.tool
      toolResultMsg = res.message
      if (res.ok) {
        currentForm = res.nextForm
        mutated = true
      }
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 2,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      const nq = computeNextQuestionV20(afterSnap)
      return finalize(true, 'MAP_SELECT_SHAPE', nq.question, 'coverageArea')
    }
  }

  // 6. Step 3 — Monitoring Content (Checklist) Guidance, Direct UI Actions & Auto-Advance
  if (currentStep === 3) {
    const actions = params.checklistActions
    const wantsNoChange =
      /(khong muon|khong can|khong chinh sua|khong sua|khong doi|giu nguyen|on roi|duoc roi|du roi|xong roi|chot vay|nhu vay duoc)/.test(norm) ||
      /^(khong|ko|k|ok|okay|duoc|roi|bo qua|thoi)$/.test(norm)

    if (wantsNoChange) {
      if (!checklistValid) {
        return finalize(
          true,
          'CHECKLIST_INCOMPLETE',
          'Bước 3 cần chọn ít nhất một hạng mục giám sát để tiếp tục nha. Bạn nói "chọn tất cả" hoặc chọn hạng mục trên trang giúp MiMi nhé!',
          'checklist',
        )
      }
      let simulatedStep: Step = 3
      const navFn = params.navigate ?? ((s: Step) => { simulatedStep = s; return true })
      const readStep = params.readActualStep ?? (() => simulatedStep)
      const hs = executeNavigationHandshakeV20({
        snapshot: beforeSnap,
        targetStep: 4,
        navigate: navFn,
        readActualStep: readStep,
      })
      navResultMsg = hs.ok ? `NAV_OK_${hs.actualStep}` : (hs.reason ?? 'NAV_FAILED')
      if (hs.ok) {
        currentStep = hs.actualStep
        mutated = true
        toolName = 'go_next_step'
        toolResultMsg = 'KEPT_CHECKLIST_AND_ADVANCED_TO_STEP_4'
        const nextSnap = captureApplicationStateV20({
          stateVersion: session.stateVersion + 1,
          step: currentStep,
          form: currentForm,
          services,
          checklistValid,
          skippedOptionalFields: session.skippedOptionalFields,
        })
        const nq = computeNextQuestionV20(nextSnap)
        return finalize(
          true,
          'CHECKLIST_KEEP_AND_ADVANCE',
          `Dạ được nha, MiMi giữ nguyên các hạng mục giám sát hiện tại và chuyển sang bước 4 luôn nè! ${nq.question}`,
          nq.nextField,
          true,
        )
      }
      return finalize(
        true,
        'NAVIGATION_BLOCKED',
        'Chưa chuyển sang bước 4 được trên giao diện, bạn bấm nút Tiếp tục hoặc nói lại giúp MiMi nha.',
        'checklist',
      )
    }

    if (/(chon tat ca|chon het|lay het)/.test(norm)) {
      actions?.checklistSelectAll?.()
      toolName = 'update_checklist'
      toolResultMsg = 'CHECKLIST_SELECT_ALL'
      return finalize(
        true,
        'CHECKLIST_SELECT_ALL',
        'MiMi đã chọn tất cả các hạng mục giám sát rồi nè. Bạn còn muốn chỉnh số lượng ảnh, video hay giữ nguyên để qua bước 4 nha?',
        'checklist',
      )
    }

    if (/(bo chon tat ca|bo het|xoa het)/.test(norm)) {
      actions?.checklistClearAll?.()
      toolName = 'update_checklist'
      toolResultMsg = 'CHECKLIST_CLEAR_ALL'
      return finalize(
        true,
        'CHECKLIST_CLEAR_ALL',
        'MiMi đã bỏ chọn toàn bộ hạng mục rồi nè. Bạn muốn chọn lại hạng mục chụp ảnh hay quay video nào?',
        'checklist',
      )
    }

    if (/(bat buoc|muc bat buoc)/.test(norm)) {
      actions?.checklistSelectMandatoryOnly?.()
      toolName = 'update_checklist'
      toolResultMsg = 'CHECKLIST_MANDATORY_ONLY'
      return finalize(
        true,
        'CHECKLIST_MANDATORY_ONLY',
        'MiMi đã giữ lại các hạng mục bắt buộc thôi nha. Bạn muốn chỉnh thêm hay sang bước 4 luôn nè?',
        'checklist',
      )
    }

    if (/(bo quay video|khong quay video|khong can video|chi chup anh)/.test(norm)) {
      actions?.checklistSetVideos?.(0)
      toolName = 'update_checklist'
      toolResultMsg = 'CHECKLIST_SET_VIDEOS=0'
      return finalize(
        true,
        'CHECKLIST_UPDATE_VIDEOS',
        'MiMi đã bỏ phần quay video và giữ phần chụp ảnh rồi nè. Bạn còn muốn chỉnh sửa gì nữa không, hay giữ nguyên để qua bước 4 nha?',
        'checklist',
      )
    }

    if (/(bo chup anh|khong chup anh|khong can anh|chi quay video)/.test(norm)) {
      actions?.checklistSetImages?.(0)
      toolName = 'update_checklist'
      toolResultMsg = 'CHECKLIST_SET_IMAGES=0'
      return finalize(
        true,
        'CHECKLIST_UPDATE_IMAGES',
        'MiMi đã bỏ phần chụp ảnh và giữ phần quay video rồi nè. Bạn còn muốn chỉnh sửa gì nữa không, hay giữ nguyên để qua bước 4 nha?',
        'checklist',
      )
    }

    const imgMatch = norm.match(/(\d+)\s*(?:anh|tam anh|hinh)/)
    if (imgMatch) {
      const count = Math.max(0, Math.min(100, Number(imgMatch[1])))
      actions?.checklistSetImages?.(count)
      toolName = 'update_checklist'
      toolResultMsg = `CHECKLIST_SET_IMAGES=${count}`
      return finalize(
        true,
        'CHECKLIST_UPDATE_IMAGES',
        `MiMi đã cập nhật yêu cầu thành ${count} ảnh rồi nè. Bạn còn muốn chỉnh sửa gì nữa không, hay nói "giữ nguyên" để qua bước 4 nha?`,
        'checklist',
      )
    }

    const vidMatch = norm.match(/(\d+)\s*(?:video|clip)/)
    if (vidMatch) {
      const count = Math.max(0, Math.min(20, Number(vidMatch[1])))
      actions?.checklistSetVideos?.(count)
      toolName = 'update_checklist'
      toolResultMsg = `CHECKLIST_SET_VIDEOS=${count}`
      return finalize(
        true,
        'CHECKLIST_UPDATE_VIDEOS',
        `MiMi đã cập nhật yêu cầu thành ${count} video rồi nè. Bạn còn muốn chỉnh sửa gì nữa không, hay nói "giữ nguyên" để qua bước 4 nha?`,
        'checklist',
      )
    }

    const itemMatch = norm.match(/(?:muc|hang muc|so)\s*(\d+)/)
    if (itemMatch && /(bo|chon|tat|bat|toggle)/.test(norm)) {
      const num = Number(itemMatch[1])
      if (num >= 1) {
        actions?.checklistToggleItem?.(num - 1, undefined, !/(bo|tat)/.test(norm))
        toolName = 'update_checklist'
        toolResultMsg = `CHECKLIST_TOGGLE_ITEM=${num - 1}`
        return finalize(
          true,
          'CHECKLIST_TOGGLE_ITEM',
          `MiMi đã cập nhật hạng mục số ${num} rồi nè. Bạn còn muốn chỉnh gì nữa không, hay qua bước 4 luôn nha?`,
          'checklist',
        )
      }
    }
  }

  // 7. Step 4 — Site Contact, Access Notes, Relationship & Authorization (Direct Slot Filling + Auto-Advance)
  if (currentStep === 4) {
    const activeMissing = beforeSnap.currentStepMissingRequired[0] ?? null
    const updatedParts: string[] = []
    const cleanRaw = utterance.trim().replace(/[.!?]+$/g, '').trim()

    // 7a. Phone extraction (supports spaces, dots, hyphens, and spoken Vietnamese digits)
    const digitWords: Record<string, string> = {
      khong: '0', mot: '1', hai: '2', ba: '3', bon: '4', tu: '4', nam: '5', lam: '5', sau: '6', bay: '7', tam: '8', chin: '9',
    }
    const spokenDigits = norm
      .split(' ')
      .map((w) => (digitWords[w] !== undefined ? digitWords[w] : /^\d+$/.test(w) ? w : ''))
      .join('')
    const rawPhoneMatch = utterance.match(/(?:\+?84|0)[\d\s.-]{8,15}/)
    const extractedPhone = rawPhoneMatch
      ? rawPhoneMatch[0].replace(/[^\d+]/g, '')
      : /^0\d{8,11}$/.test(spokenDigits)
        ? spokenDigits
        : null
    if (extractedPhone && extractedPhone.length >= 9 && extractedPhone.length <= 15) {
      currentForm = { ...currentForm, siteContactPhone: extractedPhone }
      mutated = true
      toolName = 'update_field'
      updatedParts.push(`số điện thoại ${extractedPhone}`)
    }

    // 7b. Relationship extraction
    let rel: FormState['monitoringRelationship'] | null = null
    if (/\bchu dau tu\b/.test(norm)) rel = 'INVESTOR'
    else if (/\b(chu so huu|chu nha|chu dat)\b/.test(norm)) rel = 'OWNER'
    else if (/(uy quyen|dai dien)/.test(norm)) rel = 'AUTHORIZED_PERSON'
    else if (/\bdon vi thi cong\b/.test(norm)) rel = 'CONSTRUCTION_UNIT'
    else if (/\b(nha thau|thau thi cong)\b/.test(norm)) rel = 'CONTRACTOR'
    else if (/\b(tu van giam sat|giam sat vien)\b/.test(norm)) rel = 'SUPERVISION_CONSULTANT'
    else if (/\b(don vi quan ly|ban quan ly)\b/.test(norm)) rel = 'MANAGEMENT_UNIT'
    else if (activeMissing === 'monitoringRelationship' && /\bkhac\b/.test(norm)) rel = 'OTHER'
    if (rel) {
      currentForm = { ...currentForm, monitoringRelationship: rel }
      mutated = true
      toolName = 'update_field'
      const relLabel =
        rel === 'OWNER'
          ? 'Chủ sở hữu'
          : rel === 'AUTHORIZED_PERSON'
            ? 'Người được ủy quyền'
            : rel === 'CONTRACTOR'
              ? 'Nhà thầu'
              : rel === 'INVESTOR' ? 'Chủ đầu tư'
                : rel === 'CONSTRUCTION_UNIT' ? 'Đơn vị thi công'
                  : rel === 'MANAGEMENT_UNIT' ? 'Đơn vị quản lý'
                    : rel === 'SUPERVISION_CONSULTANT' ? 'Tư vấn giám sát'
                      : 'Khác'
      updatedParts.push(`vai trò ${relLabel}`)
    }

    // 7c. Altitude extraction ("độ cao 60m", "80 mét")
    const altMatch = norm.match(/(?:do cao|bay cao|cao)\s*(\d{2,3})\s*(?:m|met)?/)
    if (altMatch) {
      const alt = Math.max(10, Math.min(120, Number(altMatch[1])))
      currentForm = { ...currentForm, altitudeM: alt }
      mutated = true
      toolName = 'update_field'
      updatedParts.push(`độ cao ${alt}m`)
    }

    // 7d. Authorization checkbox confirmation
    if (
      (activeMissing === 'monitoringAuthorizationConfirmed' &&
        /^(co|dong y|xac nhan|ok|okay|duoc|tick|vang|da|chac chan|toi xac nhan|dong y xac nhan)/.test(norm)) ||
      /(xac nhan quyen giam sat|toi co quyen hop phap|dong y quyen giam sat)/.test(norm)
    ) {
      currentForm = { ...currentForm, monitoringAuthorizationConfirmed: true }
      mutated = true
      toolName = 'update_field'
      updatedParts.push('xác nhận quyền giám sát hợp pháp')
    }

    // 7e. Contact name extraction (explicit prefix OR direct answer when asking siteContactName)
    const explicitNameMatch = cleanRaw.match(
      /(?:tên người liên hệ|người liên hệ|tên liên hệ|tên tôi|tên mình|tên anh|tên chị|tên em|tôi tên|mình tên|anh tên|chị tên|em tên|tên là|gọi cho|liên hệ(?:\s+anh|\s+chị)?)\s*(?:là|:)?\s*([^,\d]{2,45})/i,
    )
    const directNameCandidate =
      !explicitNameMatch &&
      activeMissing === 'siteContactName' &&
      updatedParts.length === 0 &&
      cleanRaw.length >= 2 &&
      cleanRaw.length <= 50 &&
      !/\d{5,}/.test(cleanRaw) &&
      !/^(quay lai|tiep tuc|huy|dung|gia bao nhieu)/.test(norm)
        ? cleanRaw
        : null
    const contactName = (explicitNameMatch?.[1] ?? directNameCandidate)?.trim()
    if (contactName && contactName.length >= 2) {
      currentForm = { ...currentForm, siteContactName: contactName }
      mutated = true
      toolName = 'update_field'
      updatedParts.push(`người liên hệ "${contactName}"`)
    }

    // 7f. Access notes extraction (explicit OR direct answer when asking accessNotes)
    if (activeMissing === 'accessNotes' && updatedParts.length === 0 && cleanRaw.length >= 2) {
      const noteValue = /^(khong|khong co|binh thuong|khong co luu y|khong can|bo qua)$/.test(norm)
        ? 'Liên hệ người phụ trách tại cổng chính trước khi vào hiện trường.'
        : cleanRaw.slice(0, 500)
      currentForm = { ...currentForm, accessNotes: noteValue }
      mutated = true
      toolName = 'update_field'
      updatedParts.push('ghi chú tiếp cận hiện trường')
    }

    // 7g. Other relationship detail
    if (activeMissing === 'otherMonitoringRelationship' && updatedParts.length === 0 && cleanRaw.length >= 2) {
      currentForm = { ...currentForm, otherMonitoringRelationship: cleanRaw.slice(0, 120) }
      mutated = true
      toolName = 'update_field'
      updatedParts.push(`vai trò "${cleanRaw}"`)
    }

    if (updatedParts.length > 0) {
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 4,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      if (afterSnap.navigationAvailability.stepValidity[4]) {
        let simulatedStep: Step = 4
        const navFn = params.navigate ?? ((s: Step) => { simulatedStep = s; return true })
        const readStep = params.readActualStep ?? (() => simulatedStep)
        const hs = executeNavigationHandshakeV20({
          snapshot: afterSnap,
          targetStep: 5,
          navigate: navFn,
          readActualStep: readStep,
        })
        if (hs.ok) {
          currentStep = hs.actualStep
          const step5Snap = captureApplicationStateV20({
            stateVersion: session.stateVersion + 1,
            step: currentStep,
            form: currentForm,
            services,
            checklistValid,
            skippedOptionalFields: session.skippedOptionalFields,
          })
          const nq5 = computeNextQuestionV20(step5Snap)
          return finalize(
            true,
            'STEP4_COMPLETE_AND_ADVANCE',
            `MiMi đã cập nhật ${updatedParts.join(', ')} và hoàn thành bước 4 rồi nè, mình sang bước 5 luôn nha! ${nq5.question}`,
            nq5.nextField,
            true,
          )
        }
      }
      const nq4 = computeNextQuestionV20(afterSnap)
      return finalize(
        true,
        'STEP4_FILL_FIELD',
        `MiMi đã điền ${updatedParts.join(', ')} rồi nè. ${nq4.question}`,
        nq4.nextField,
      )
    }
  }

  // 8. Step 5 — Flight Schedule (Preferred Date From/To & Time Slot)
  if (currentStep === 5) {
    const updatedParts: string[] = []
    const preferredTimes = params.preferredTimes ?? []

    // 8a. Keep / OK -> advance to Step 6 if Step 5 already valid
    const wantsKeepStep5 =
      /(giu nguyen|on roi|duoc roi|khong doi|khong chinh sua|khong sua|du roi|xong roi)/.test(norm) ||
      /^(ok|okay|duoc|khong)$/.test(norm)
    if (wantsKeepStep5 && beforeSnap.navigationAvailability.stepValidity[5]) {
      let simulatedStep: Step = 5
      const navFn = params.navigate ?? ((s: Step) => { simulatedStep = s; return true })
      const readStep = params.readActualStep ?? (() => simulatedStep)
      const hs = executeNavigationHandshakeV20({
        snapshot: beforeSnap,
        targetStep: 6,
        navigate: navFn,
        readActualStep: readStep,
      })
      if (hs.ok) {
        currentStep = hs.actualStep
        mutated = true
        const step6Snap = captureApplicationStateV20({
          stateVersion: session.stateVersion + 1,
          step: currentStep,
          form: currentForm,
          services,
          checklistValid,
          skippedOptionalFields: session.skippedOptionalFields,
        })
        const nq6 = computeNextQuestionV20(step6Snap)
        return finalize(
          true,
          'STEP5_KEEP_AND_ADVANCE',
          `Dạ được nha, MiMi giữ nguyên lịch bay hiện tại và chuyển sang bước cuối (Bước 6) nè! ${nq6.question}`,
          nq6.nextField,
          true,
        )
      }
    }

    const pad2 = (n: number) => String(n).padStart(2, '0')
    const toIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
    const formatVnDate = (iso: string) => {
      const [y, m, d] = iso.split('-')
      return d && m && y ? `${d}/${m}/${y}` : iso
    }
    const today = new Date()
    const noticeDays = currentForm.minimumNoticeDays || 7
    const minValidDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + noticeDays)
    const minIso = toIso(minValidDate)

    // Base year/month inherited from current preferredDateFrom (or minValidDate) for bare day numbers like "ngày 30"
    const baseIso = currentForm.preferredDateFrom || minIso
    const [baseY, baseM] = baseIso.split('-').map(Number)

    const resolveSingleDate = (text: string, normText: string): string | null => {
      const isoM = text.match(/(\d{4})-(\d{2})-(\d{2})/)
      if (isoM) return `${isoM[1]}-${isoM[2]}-${isoM[3]}`
      const dmyM = text.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})(?:\s*[/-]\s*(\d{4}))?/)
      if (dmyM) {
        const yr = dmyM[3] ? Number(dmyM[3]) : baseY || today.getFullYear()
        return `${yr}-${pad2(Number(dmyM[2]))}-${pad2(Number(dmyM[1]))}`
      }
      const vnDateM = normText.match(/(?:ngay|mung)\s*(\d{1,2})\s*thang\s*(\d{1,2})(?:\s*nam\s*(\d{4}))?/)
      if (vnDateM) {
        const yr = vnDateM[3] ? Number(vnDateM[3]) : baseY || today.getFullYear()
        return `${yr}-${pad2(Number(vnDateM[2]))}-${pad2(Number(vnDateM[1]))}`
      }
      const daysAheadM = normText.match(/(\d{1,2})\s*ngay\s*nua/)
      if (daysAheadM) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + Number(daysAheadM[1]))
        return toIso(d)
      }
      if (/(tuan sau|7 ngay nua|som nhat)/.test(normText) && !/ngay som nhat/.test(normText)) {
        return minIso
      }
      // Bare day number: "ngày 30", "mùng 15", "là 30"
      const bareDayM = normText.match(/(?:ngay|mung|la|thanh|den|toi)\s*(\d{1,2})\b/)
      if (bareDayM) {
        const day = Number(bareDayM[1])
        if (day >= 1 && day <= 31) {
          const d = new Date(baseY || today.getFullYear(), (baseM || today.getMonth() + 1) - 1, day)
          return toIso(d)
        }
      }
      return null
    }

    // 8b. Date range ("từ ngày 10 đến ngày 25" / "từ 10/12 đến 20/12")
    const rangeM = norm.match(/tu\s+(.+?)\s+(?:den|toi)\s+(.+)/)
    if (rangeM) {
      const fromIso = resolveSingleDate(rangeM[1], rangeM[1])
      const toDateIso = resolveSingleDate(rangeM[2], rangeM[2])
      if (fromIso && toDateIso) {
        if (fromIso < minIso) {
          return finalize(
            true,
            'STEP5_DATE_TOO_SOON',
            `Ngày sớm nhất cần đặt trước tối thiểu ${noticeDays} ngày (từ ${formatVnDate(minIso)} trở đi). Bạn chọn lại giúp MiMi nha!`,
            'preferredDateFrom',
          )
        }
        if (toDateIso < fromIso) {
          return finalize(
            true,
            'STEP5_DATE_ORDER_INVALID',
            `Ngày muộn nhất (${formatVnDate(toDateIso)}) phải bằng hoặc sau ngày sớm nhất (${formatVnDate(fromIso)}) nha!`,
            'preferredDateTo',
          )
        }
        currentForm = { ...currentForm, preferredDateFrom: fromIso, preferredDateTo: toDateIso }
        mutated = true
        toolName = 'update_field'
        updatedParts.push(`lịch bay từ ${formatVnDate(fromIso)} đến ${formatVnDate(toDateIso)}`)
      }
    } else {
      const isTargetTo = /(ngay muon nhat|muon nhat|ngay ket thuc|ket thuc|han chot|den ngay|toi ngay)/.test(norm)
      const isTargetFrom = /(ngay som nhat|som nhat|ngay bat dau|bat dau|tu ngay)/.test(norm) && !isTargetTo
      const parsedIso = resolveSingleDate(utterance, norm)

      if (parsedIso) {
        if (isTargetTo) {
          const currentFrom = currentForm.preferredDateFrom || minIso
          if (parsedIso < currentFrom) {
            return finalize(
              true,
              'STEP5_DATE_ORDER_INVALID',
              `Ngày muộn nhất (${formatVnDate(parsedIso)}) phải bằng hoặc sau ngày sớm nhất (${formatVnDate(currentFrom)}) nha! Bạn chọn ngày khác giúp MiMi nhé.`,
              'preferredDateTo',
            )
          }
          currentForm = { ...currentForm, preferredDateTo: parsedIso }
          mutated = true
          toolName = 'update_field'
          updatedParts.push(`ngày muộn nhất ${formatVnDate(parsedIso)}`)
        } else {
          if (parsedIso < minIso) {
            return finalize(
              true,
              'STEP5_DATE_TOO_SOON',
              `Theo quy định xin phép bay, ngày bay cần đặt trước tối thiểu ${noticeDays} ngày (sớm nhất là ${formatVnDate(minIso)}). Bạn chọn từ ngày ${formatVnDate(minIso)} trở đi giúp MiMi nha!`,
              'preferredDateFrom',
            )
          }
          currentForm = {
            ...currentForm,
            preferredDateFrom: parsedIso,
            preferredDateTo:
              currentForm.preferredDateTo && currentForm.preferredDateTo >= parsedIso
                ? currentForm.preferredDateTo
                : parsedIso,
          }
          mutated = true
          toolName = 'update_field'
          updatedParts.push(`${isTargetFrom ? 'ngày sớm nhất' : 'ngày bay'} ${formatVnDate(parsedIso)}`)
        }
      }
    }

    // 8c. Preferred time slot (avoid confusing "đổi sang" with "buổi sáng"!)
    const wantsAfternoon = /\b(buoi chieu|chieu|13 gio|14 gio|15 gio|16 gio)\b/.test(norm)
    const wantsEvening = /\b(buoi toi|toi|18 gio|19 gio)\b/.test(norm)
    const wantsMorning =
      !wantsAfternoon &&
      !wantsEvening &&
      (/\b(buoi sang|sang mai|sang som|7 gio|8 gio|9 gio|10 gio)\b/.test(norm) ||
        (/\bsang\b/.test(norm) && !/\b(doi sang|chuyen sang|qua sang)\b/.test(norm)))

    const matchedTime = preferredTimes.find((t) => {
      const tn = normalizeVi(t.name ?? t.label ?? '')
      if (!tn) return false
      if (norm.includes(tn)) return true
      if (wantsAfternoon && tn.includes('chieu')) return true
      if (wantsEvening && tn.includes('toi')) return true
      if (wantsMorning && tn.includes('sang')) return true
      return false
    })
    if (matchedTime) {
      currentForm = { ...currentForm, preferredTimeId: matchedTime.id }
      mutated = true
      toolName = 'update_field'
      updatedParts.push(`khung giờ ${matchedTime.name ?? matchedTime.label ?? matchedTime.id}`)
    }

    if (updatedParts.length > 0) {
      const afterSnap = captureApplicationStateV20({
        stateVersion: session.stateVersion + 1,
        step: 5,
        form: currentForm,
        services,
        checklistValid,
        skippedOptionalFields: session.skippedOptionalFields,
      })
      // Auto-advance only if Step 5 was previously incomplete and just became complete
      const wasIncomplete = !beforeSnap.navigationAvailability.stepValidity[5]
      if (wasIncomplete && afterSnap.navigationAvailability.stepValidity[5]) {
        let simulatedStep: Step = 5
        const navFn = params.navigate ?? ((s: Step) => { simulatedStep = s; return true })
        const readStep = params.readActualStep ?? (() => simulatedStep)
        const hs = executeNavigationHandshakeV20({
          snapshot: afterSnap,
          targetStep: 6,
          navigate: navFn,
          readActualStep: readStep,
        })
        if (hs.ok) {
          currentStep = hs.actualStep
          const step6Snap = captureApplicationStateV20({
            stateVersion: session.stateVersion + 1,
            step: currentStep,
            form: currentForm,
            services,
            checklistValid,
            skippedOptionalFields: session.skippedOptionalFields,
          })
          const nq6 = computeNextQuestionV20(step6Snap)
          return finalize(
            true,
            'STEP5_COMPLETE_AND_ADVANCE',
            `MiMi đã cập nhật ${updatedParts.join(', ')} và chuyển sang bước cuối cùng (Bước 6) rồi nè! ${nq6.question}`,
            nq6.nextField,
            true,
          )
        }
      }
      if (afterSnap.navigationAvailability.stepValidity[5]) {
        return finalize(
          true,
          'STEP5_UPDATE_FIELD',
          `MiMi đã cập nhật ${updatedParts.join(', ')} rồi nè! Bạn còn muốn chỉnh ngày hoặc khung giờ bay nữa không, hay nói "tiếp tục" để sang bước 6 nha?`,
          null,
        )
      }
      const nq5 = computeNextQuestionV20(afterSnap)
      return finalize(true, 'STEP5_FILL_FIELD', `MiMi đã điền ${updatedParts.join(', ')} rồi nè. ${nq5.question}`, nq5.nextField)
    }
  }

  // 9. Step 6 — Deliverables, Terms Acceptance & Explicit Final Submission
  if (currentStep === 6) {
    const normStep6 = norm.replace(/[.,]+$/g, '').trim()
    const wantsSubmit =
      /(tao order|tao don|gui yeu cau|gui don|chot don|dat don|hoan tat don|xac nhan gui)/.test(normStep6) ||
      /^(xac nhan|chot|gui)$/.test(normStep6)
    const wantsTickTerms =
      /(tich vo|tich vao|tich do|tick vo|tick vao|tick dieu khoan|dong y dieu khoan|chap nhan dieu khoan|xac nhan dieu khoan|chinh sach|dieu khoan)/.test(normStep6) ||
      /^(dong y|ok|duoc|tick|tich)$/.test(normStep6)

    if (wantsSubmit) {
      if (!currentForm.termsAccepted) {
        currentForm = { ...currentForm, termsAccepted: true }
        mutated = true
      }
      openFinalConfirmModal = true
      toolName = 'confirm_submission'
      toolResultMsg = 'TERMS_ACCEPTED_AND_OPEN_FINAL_CONFIRM'
      return finalize(
        true,
        'STEP6_OPEN_CONFIRM',
        'MiMi đã tick đồng ý điều khoản và mở bảng xác nhận tạo đơn rồi nè! Bạn kiểm tra lại lần cuối rồi bấm xác nhận để gửi yêu cầu nha.',
        null,
      )
    }

    if (wantsTickTerms) {
      if (!currentForm.termsAccepted) {
        currentForm = { ...currentForm, termsAccepted: true }
        mutated = true
      }
      toolName = 'update_field'
      toolResultMsg = 'TERMS_ACCEPTED=true'
      return finalize(
        true,
        'STEP6_ACCEPT_TERMS',
        'MiMi đã tick đồng ý điều khoản và chính sách xử lý dữ liệu rồi nè! Bạn nói "tạo đơn" hoặc "xác nhận" để MiMi mở bảng gửi yêu cầu nha.',
        null,
      )
    }
  }

  // Not directly handled by V20 map/navigation layer -> let caller run V16/V15 and then pass through runWorkflowGuardV20!
  const nq = computeNextQuestionV20(beforeSnap)
  return finalize(false, 'DELEGATE_TO_V16', nq.question, nq.nextField)
}

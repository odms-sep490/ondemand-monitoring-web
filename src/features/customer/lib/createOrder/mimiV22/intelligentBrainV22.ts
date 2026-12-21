/**
 * MiMi AI V22 — Context-Aware Intent Brain, Short-Answer Resolution,
 * Structured Session Memory, Autonomous Location & Geometry Handling,
 * Strict Mutation Guard & Verify-Before-Response Engine.
 *
 * Solves all 8 critical production failure classes (and thousands of natural variations):
 *   - CASE 01: "Phong cần." (under optional attachment question) -> STT phonetic recovery -> SKIP_OPTIONAL_FIELD
 *   - CASE 02: "Qua." / "Khỏi." / "Khỏi đi." -> contextual SKIP_OPTIONAL_FIELD
 *   - CASE 03: "Tôi muốn bạn khoan hình chữ nhật vào khâu đó." -> SELECT_GEOMETRY (RECTANGLE), NEVER flight date!
 *   - CASE 04: "Con muốn tìm vị trí của nhà văn hóa sinh viên." -> SEARCH_LOCATION
 *   - CASE 05: "Nhà Quang nói sinh viên." -> phonetic recovery -> confirm "Bạn muốn MiMi tìm Nhà Văn hóa Sinh viên đúng hông?"
 *   - CASE 06: "Nhà văn hóa sinh viên." -> SEARCH_LOCATION
 *   - CASE 07: "Quận 12." -> REFINE_LOCATION (if pending search) or SEARCH_LOCATION + ask street for precision
 *   - CASE 08: "Đã rồi." -> verify real FormState (address + coverageArea); NEVER claim Step 2 complete when missing!
 */
import { isValidCoverageArea, coverageAreaMetrics } from '../coverageGeometry'
import { parseGeoMeasurement } from '../geoAiEngine'
import { computeDynamicProgressV19 } from '../mimiV19/globalFieldRegistryV19'
import type { CoverageAreaShape, FormState, Step } from '../types'
import {
  correctVietnameseSttContextuallyV22,
  type SttCorrectionResultV22,
} from './contextualSttCorrectorV22'
import {
  isGeometryRectangleNotSundayV22,
  verifyMutationGuardV22,
  type MimiIntentV22,
} from './strictToolGuardV22'

export interface ConversationMemoryV22 {
  currentStep: Step
  pendingQuestion: string
  pendingField: keyof FormState | null
  lastIntent: MimiIntentV22 | null
  lastMentionedLocation: string | null
  selectedLocation: string | null
  locationCandidates: Array<{ displayName: string; latitude: number; longitude: number }>
  selectedGeometryType: CoverageAreaShape | null
  lastSuccessfulTool: string | null
  lastFailedTool: string | null
  pendingConfirmation: {
    kind: 'SEARCH_LOCATION' | 'SKIP_OPTIONAL'
    value: string
  } | null
}

export interface StructuredIntentOutputV22 {
  rawTranscript: string
  normalizedTranscript: string
  primaryIntent: MimiIntentV22
  secondaryIntents: MimiIntentV22[]
  targetStepId: Step
  targetFieldId: keyof FormState | null
  extractedEntities: Record<string, unknown>
  proposedToolCalls: Array<{ tool: string; args: Record<string, unknown> }>
  confidence: number
  ambiguityReason: string | null
  requiresClarification: boolean
  requiresConfirmation: boolean
  expectedStateVersion: number
  expectedMutation: boolean
}

export interface V22TurnResult {
  handled: boolean
  stt: SttCorrectionResultV22
  structuredIntent: StructuredIntentOutputV22
  mutated: boolean
  nextForm: FormState
  nextStep: Step
  nextMemory: ConversationMemoryV22
  pendingLocationSearchQuery?: string
  pendingDistrictRefine?: string
  reply: string
  guardViolations: string[]
}

export function createInitialMemoryV22(step: Step = 1): ConversationMemoryV22 {
  return {
    currentStep: step,
    pendingQuestion: '',
    pendingField: null,
    lastIntent: null,
    lastMentionedLocation: null,
    selectedLocation: null,
    locationCandidates: [],
    selectedGeometryType: null,
    lastSuccessfulTool: null,
    lastFailedTool: null,
    pendingConfirmation: null,
  }
}

function stripAccents(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.,/\s-]/g, ' ')
    .replace(/[.,!?]+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isStep2Verified(form: FormState): { ok: boolean; hasAddress: boolean; hasArea: boolean; areaHa: number } {
  const hasAddress =
    Boolean(form.address?.trim()) &&
    form.locationStatus === 'confirmed' &&
    Number.isFinite(Number(form.latitude)) &&
    Number.isFinite(Number(form.longitude))
  const metrics = form.coverageArea ? coverageAreaMetrics(form.coverageArea) : null
  const hasArea = Boolean(form.coverageArea && isValidCoverageArea(form.coverageArea) && (metrics?.areaM2 ?? 0) > 0)
  return { ok: hasAddress && hasArea, hasAddress, hasArea, areaHa: metrics ? Math.round((metrics.areaM2 / 10_000) * 100) / 100 : 0 }
}

const HCMC_DISTRICT_RX = /\b(quan\s+(?:1[0-2]|[1-9]|binh thanh|binh tan|go vap|phu nhuan|tan binh|tan phu)|huyen\s+(?:binh chanh|can gio|cu chi|hoc mon|nha be)|thu duc|tp\s*thu duc|q\.?\s*(?:1[0-2]|[1-9]))\b/
const HCMC_LANDMARK_RX = /\b(nha van hoa sinh vien|lang dai hoc|dai hoc fpt|dai hoc bach khoa|suoi tien|cho ben thanh|landmark 81|ben xe mien dong|khu cong nghe cao|quang trung|khu cong nghiep|kcn|aeon|duong so \d+|duong [a-z]+)\b/

export function runMimiV22Turn(
  rawTranscript: string,
  ctx: {
    form: FormState
    currentStep: Step
    checklistValid: boolean
    memory: ConversationMemoryV22
    stateVersion: number
  },
): V22TurnResult {
  const { form, currentStep, checklistValid, stateVersion } = ctx
  const mem: ConversationMemoryV22 = {
    ...ctx.memory,
    currentStep,
    selectedLocation: form.locationStatus === 'confirmed' && form.address ? form.address : ctx.memory.selectedLocation,
  }

  // ── Stage 1: Contextual STT Correction ──
  const stt = correctVietnameseSttContextuallyV22(rawTranscript, {
    currentStep,
    pendingField: mem.pendingField,
    lastAssistantQuestion: mem.pendingQuestion,
    lastMentionedLocation: mem.lastMentionedLocation,
    selectedLocation: mem.selectedLocation,
  })
  const norm = stripAccents(stt.normalizedTranscript)

  const buildOut = (params: {
    handled: boolean
    intent: MimiIntentV22
    targetStepId?: Step
    targetFieldId?: keyof FormState | null
    proposedTool?: string
    proposedArgs?: Record<string, unknown>
    entities?: Record<string, unknown>
    confidence?: number
    requiresClarification?: boolean
    requiresConfirmation?: boolean
    ambiguityReason?: string | null
    nextForm?: FormState
    nextStep?: Step
    nextMemory?: Partial<ConversationMemoryV22>
    pendingLocationSearchQuery?: string
    pendingDistrictRefine?: string
    reply: string
  }): V22TurnResult => {
    const candidateForm = params.nextForm ?? form
    const proposedTool = params.proposedTool ?? 'get_form_state'
    const guard = verifyMutationGuardV22({
      intent: params.intent,
      proposedTool,
      beforeForm: form,
      afterForm: candidateForm,
      currentStateVersion: stateVersion,
      expectedStateVersion: stateVersion,
    })

    const safeForm = guard.allowed ? candidateForm : form
    const mutated = JSON.stringify(safeForm) !== JSON.stringify(form)
    const nextStep = params.nextStep ?? currentStep
    const nextMemory: ConversationMemoryV22 = {
      ...mem,
      currentStep: nextStep,
      lastIntent: params.intent,
      lastSuccessfulTool: guard.allowed ? proposedTool : mem.lastSuccessfulTool,
      lastFailedTool: guard.allowed ? mem.lastFailedTool : proposedTool,
      ...(params.nextMemory ?? {}),
    }

    return {
      handled: params.handled,
      stt,
      structuredIntent: {
        rawTranscript: stt.rawTranscript,
        normalizedTranscript: stt.normalizedTranscript,
        primaryIntent: params.intent,
        secondaryIntents: [],
        targetStepId: params.targetStepId ?? nextStep,
        targetFieldId: params.targetFieldId ?? null,
        extractedEntities: params.entities ?? {},
        proposedToolCalls: [{ tool: proposedTool, args: params.proposedArgs ?? {} }],
        confidence: params.confidence ?? stt.confidence,
        ambiguityReason: params.ambiguityReason ?? null,
        requiresClarification: params.requiresClarification ?? false,
        requiresConfirmation: params.requiresConfirmation ?? false,
        expectedStateVersion: stateVersion,
        expectedMutation: mutated,
      },
      mutated,
      nextForm: safeForm,
      nextStep,
      nextMemory,
      pendingLocationSearchQuery: params.pendingLocationSearchQuery,
      pendingDistrictRefine: params.pendingDistrictRefine,
      reply: guard.allowed ? params.reply : 'MiMi đã chặn thao tác vì phát hiện thay đổi ngoài phạm vi yêu cầu. Bạn nói rõ hơn giúp MiMi nha!',
      guardViolations: guard.violations,
    }
  }

  if (!norm) {
    return buildOut({ handled: false, intent: 'GENERAL_CONSULTATION', reply: '' })
  }

  // ── Stage 2: Pending Confirmation Resolution ("Đúng rồi" / "Có" / "Ừ" after MiMi asked confirmation) ──
  if (mem.pendingConfirmation) {
    if (/^(co|dung roi|dung|u|uh|da|da dung|ok|chinh xac|phai roi|phai)\b/.test(norm)) {
      const confirmed = mem.pendingConfirmation
      if (confirmed.kind === 'SEARCH_LOCATION') {
        return buildOut({
          handled: true,
          intent: 'SEARCH_LOCATION',
          targetStepId: 2,
          targetFieldId: 'address',
          proposedTool: 'search_location',
          proposedArgs: { query: confirmed.value },
          entities: { locationQuery: confirmed.value },
          nextStep: 2,
          nextMemory: { pendingConfirmation: null, lastMentionedLocation: confirmed.value },
          pendingLocationSearchQuery: confirmed.value,
          reply: `Dạ, để MiMi tìm "${confirmed.value}" trên bản đồ ngay nhé!`,
        })
      }
      if (confirmed.kind === 'SKIP_OPTIONAL') {
        const progress = computeDynamicProgressV19(form, checklistValid)
        const nextStep: Step = currentStep === 1 && progress.stepCompletion[1] ? 2 : currentStep
        return buildOut({
          handled: true,
          intent: 'SKIP_OPTIONAL_FIELD',
          targetFieldId: mem.pendingField,
          proposedTool: 'skip_optional_field',
          nextStep,
          nextMemory: { pendingConfirmation: null, pendingField: null },
          reply: nextStep === 2
            ? 'Dạ, MiMi đã bỏ qua phần đính kèm và chuyển sang Bước 2 (Vị trí & Khu vực giám sát) rồi nè!'
            : 'Dạ, MiMi đã bỏ qua mục tùy chọn này rồi nha!',
        })
      }
    }
    if (/^(khong|khong phai|sai roi|thoi)\b/.test(norm)) {
      return buildOut({
        handled: true,
        intent: 'REJECT',
        nextMemory: { pendingConfirmation: null },
        reply: 'Dạ, vậy bạn đọc lại chính xác tên địa điểm hoặc yêu cầu giúp MiMi nhé!',
      })
    }
  }

  // ── Stage 3: Medium-Confidence Phonetic Recovery -> Ask Targeted Confirmation (Case 05: "Nhà Quang nói sinh viên") ──
  if (stt.requiresConfirmation && stt.recoveredLocationCandidate) {
    return buildOut({
      handled: true,
      intent: 'SEARCH_LOCATION',
      targetStepId: 2,
      targetFieldId: 'address',
      proposedTool: 'search_location',
      entities: { candidateLocation: stt.recoveredLocationCandidate },
      confidence: stt.confidence,
      requiresConfirmation: true,
      ambiguityReason: 'phonetic_stt_uncertainty',
      nextMemory: {
        pendingConfirmation: { kind: 'SEARCH_LOCATION', value: stt.recoveredLocationCandidate },
        pendingQuestion: stt.confirmationQuestionVi ?? '',
        lastMentionedLocation: stt.recoveredLocationCandidate,
      },
      reply: stt.confirmationQuestionVi ?? `Bạn muốn MiMi tìm "${stt.recoveredLocationCandidate}" đúng hông?`,
    })
  }

  if (stt.requiresConfirmation && stt.normalizedTranscript === 'Không cần') {
    return buildOut({
      handled: true,
      intent: 'SKIP_OPTIONAL_FIELD',
      requiresConfirmation: true,
      ambiguityReason: 'phonetic_stt_uncertainty',
      nextMemory: {
        pendingConfirmation: { kind: 'SKIP_OPTIONAL', value: 'attachments' },
        pendingQuestion: stt.confirmationQuestionVi ?? '',
      },
      reply: stt.confirmationQuestionVi ?? 'Bạn muốn bỏ qua mục này đúng hông?',
    })
  }

  // ── Stage 4: Contextual Short Answers (Case 01: "Phong cần" -> "Không cần", Case 02: "Qua", "Khỏi", "Khỏi đi") ──
  const askingOptional =
    mem.pendingField === 'attachments' ||
    mem.pendingField === 'areaFiles' ||
    mem.pendingField === 'accessNotes' ||
    /\b(dinh kem|ban ve|anh khu vuc|khong bat buoc|bo qua)\b/.test(stripAccents(mem.pendingQuestion))

  if (
    askingOptional &&
    /^(qua|bo qua|khoi|khoi di|khong can|khong|thoi|khong co|de trong)$/.test(norm)
  ) {
    const progress = computeDynamicProgressV19(form, checklistValid)
    const nextStep: Step = currentStep === 1 && progress.stepCompletion[1] ? 2 : currentStep
    return buildOut({
      handled: true,
      intent: 'SKIP_OPTIONAL_FIELD',
      targetFieldId: mem.pendingField ?? 'attachments',
      proposedTool: 'skip_optional_field',
      confidence: 0.94,
      nextStep,
      nextMemory: { pendingField: nextStep === 2 ? 'address' : null, pendingQuestion: '' },
      reply: nextStep === 2
        ? 'Dạ, MiMi đã bỏ qua phần tệp đính kèm và chuyển sang Bước 2 (Vị trí & Khu vực giám sát) rồi nè! Bạn muốn giám sát ở địa điểm nào tại TP.HCM?'
        : 'Dạ, MiMi đã bỏ qua mục tùy chọn này rồi nha!',
    })
  }

  // Standalone "Qua" when not explicitly asked optional -> still treat as skip/next cleanly if Step 1 is valid
  if (/^(qua|khoi|khoi di)$/.test(norm)) {
    const progress = computeDynamicProgressV19(form, checklistValid)
    if (currentStep === 1 && progress.stepCompletion[1]) {
      return buildOut({
        handled: true,
        intent: 'SKIP_OPTIONAL_FIELD',
        proposedTool: 'go_next_step',
        nextStep: 2,
        nextMemory: { pendingField: 'address' },
        reply: 'Dạ, MiMi đã bỏ qua mục tùy chọn và chuyển sang Bước 2 (Vị trí & Khu vực giám sát) rồi nè!',
      })
    }
  }

  // ── Stage 5: CASE 08 — Verify-Before-Response for "Đã rồi." / "Xong rồi." / "Rồi." on Step 2! ──
  if (currentStep === 2 && /^(da roi|xong roi|roi|xong|hoan thanh|duoc roi)$/.test(norm)) {
    const check = isStep2Verified(form)
    if (!check.ok) {
      const missingParts: string[] = []
      if (!check.hasAddress) missingParts.push('địa chỉ/vị trí xác nhận trên bản đồ')
      if (!check.hasArea) missingParts.push('vùng khoanh giám sát hợp lệ')
      const nextField: keyof FormState = !check.hasAddress ? 'address' : 'coverageArea'
      return buildOut({
        handled: true,
        intent: 'CONFIRM',
        targetStepId: 2,
        targetFieldId: nextField,
        proposedTool: 'validate_current_step',
        nextStep: 2,
        nextMemory: {
          pendingField: nextField,
          pendingQuestion: !check.hasAddress
            ? 'Bạn đọc tên địa điểm hoặc địa chỉ tại TP.HCM để MiMi tìm trên bản đồ nhé?'
            : 'Bạn muốn khoanh vùng hình chữ nhật, hình tròn hay đa giác với diện tích bao nhiêu hecta?',
        },
        reply: `MiMi kiểm tra lại trên bản đồ thì Bước 2 vẫn còn thiếu ${missingParts.join(' và ')} nên chưa chuyển sang Bước 4 được ạ. ${
          !check.hasAddress
            ? 'Bạn cho MiMi biết tên địa điểm hoặc địa chỉ nhé!'
            : 'Bạn muốn khoanh bao nhiêu hecta (ví dụ "khoanh hình chữ nhật 2 hecta")?'
        }`,
      })
    }
    if (checklistValid) {
      return buildOut({
        handled: true,
        intent: 'NAVIGATE_NEXT',
        targetStepId: 4,
        proposedTool: 'go_next_step',
        nextStep: 4,
        nextMemory: { pendingField: null },
        reply: `MiMi đã xác minh vị trí ${form.address}, vùng giám sát ${check.areaHa} ha và các hạng mục hợp lệ. Mình chuyển sang Bước 4 (thông tin hiện trường) luôn nè!`,
      })
    }
    return buildOut({
      handled: true,
      intent: 'NAVIGATE_NEXT',
      targetStepId: 2,
      proposedTool: 'go_next_step',
      nextStep: 2,
      nextMemory: { pendingField: 'monitoringItems' },
      reply: `MiMi đã xác minh vị trí ${form.address} và vùng giám sát ${check.areaHa} ha hợp lệ. Bạn thêm các hạng mục cần giám sát ngay ở Bước 2 này nhé (nói loại quan sát hoặc bấm "Ghim điểm"/"Khoanh item" trên bản đồ), báo giá sẽ hiện ngay bên cạnh!`,
    })
  }

  // ── Stage 6: CASE 03 — Geometry Shape Selection / Rectangle Drawing (NEVER touches flight date!) ──
  if (
    isGeometryRectangleNotSundayV22(stt.normalizedTranscript) ||
    (/\b(khoanh|ve|chon)\b/.test(norm) && /\b(hinh tron|hinh chu nhat|da giac|tu ve vung|hinh vuong)\b/.test(norm))
  ) {
    // Hard negative: "Không chọn hình tròn, chọn hình chữ nhật"
    const negCircle = /\bkhong chon hinh tron\b/.test(norm)
    const shape: CoverageAreaShape =
      /\b(hinh chu nhat|hinh vuong)\b/.test(norm) || negCircle
        ? 'RECTANGLE'
        : /\bhinh tron\b/.test(norm)
          ? 'CIRCLE'
          : 'POLYGON'
    const measurement = parseGeoMeasurement(stt.normalizedTranscript)

    // If measurement IS provided (e.g. "khoanh hình chữ nhật 200m x 300m" or "khoanh 2 hecta"), let GeoAI V18 draw it!
    if (measurement) {
      return buildOut({ handled: false, intent: shape === 'RECTANGLE' ? 'DRAW_RECTANGLE' : 'DRAW_CIRCLE', reply: '' })
    }

    // Shape-only request ("Tôi muốn bạn khoan hình chữ nhật vào khâu đó.") -> select RECTANGLE tool & ask dimensions/area!
    // NEVER invent arbitrary area AND NEVER touch preferredDateFrom!
    const nextForm: FormState = { ...form, coverageAreaShape: shape }
    const shapeLabel = shape === 'RECTANGLE' ? 'hình chữ nhật' : shape === 'CIRCLE' ? 'hình tròn' : 'đa giác'
    const hasLoc = Boolean(form.locationStatus === 'confirmed' && form.address)
    return buildOut({
      handled: true,
      intent: 'SELECT_GEOMETRY',
      targetStepId: 2,
      targetFieldId: 'coverageAreaShape',
      proposedTool: 'select_geometry_shape',
      proposedArgs: { shape },
      entities: { shape, referencedLocation: mem.selectedLocation ?? mem.lastMentionedLocation },
      nextForm,
      nextStep: 2,
      nextMemory: {
        selectedGeometryType: shape,
        pendingField: 'coverageArea',
        pendingQuestion: `Bạn muốn khoanh ${shapeLabel} kích thước hoặc diện tích bao nhiêu hecta?`,
      },
      reply: hasLoc
        ? `Dạ, MiMi đã chọn công cụ vẽ ${shapeLabel} tại ${form.address} rồi nè! Bạn muốn kích thước bao nhiêu (ví dụ "200m x 300m" hoặc "2 hecta") để MiMi khoanh chính xác giúp bạn?`
        : `Dạ, MiMi đã chọn công cụ ${shapeLabel} rồi nè! Bạn cho MiMi biết địa điểm tại TP.HCM và diện tích muốn khoanh (ví dụ "Nhà Văn hóa Sinh viên, 2 hecta") nhé!`,
    })
  }

  // ── Stage 7: CASES 04, 06, 07 — Autonomous Location Search & District Refinement ──
  // 7a. Explicit search intent: "Con muốn tìm vị trí của nhà văn hóa sinh viên", "Tìm Chợ Bến Thành"
  const explicitSearch = stt.normalizedTranscript.match(
    /(?:tìm(?:\s+vị\s+trí(?:\s+của)?)?|tìm\s+địa\s+(?:điểm|chỉ)|(?:đổi|chuyển|dời|sửa)\s+(?:vị\s+trí|địa\s+điểm|địa\s+chỉ)\s+(?:sang|thành|qua|đến|về)|(?:địa\s+chỉ|địa\s+điểm|vị\s+trí)\s+(?:ở|tại|là))\s+(.+?)[.!?]*$/i,
  )
  if (
    explicitSearch?.[1]?.trim() &&
    !parseGeoMeasurement(stt.normalizedTranscript) &&
    !/\b(khong|dung|khoi|chua) (muon |can )?(doi|chuyen|doi|sua|tim)\b/.test(norm)
  ) {
    const query = explicitSearch[1].trim()
    return buildOut({
      handled: true,
      intent: 'SEARCH_LOCATION',
      targetStepId: 2,
      targetFieldId: 'address',
      proposedTool: 'search_location',
      proposedArgs: { query },
      entities: { locationQuery: query },
      nextStep: 2,
      nextMemory: { lastMentionedLocation: query, pendingField: 'address' },
      pendingLocationSearchQuery: query,
      reply: `Dạ, để MiMi tìm "${query}" trên bản đồ TP.HCM ngay nhé!`,
    })
  }

  // 7b. Bare District ("Quận 12.") -> refine pending search OR search district + ask for street/landmark
  if (HCMC_DISTRICT_RX.test(norm) && norm.split(' ').length <= 4 && !/\b(duong so)\b/.test(norm)) {
    const distQuery = stt.normalizedTranscript.replace(/[.!?]+$/, '').trim()
    if (mem.lastMentionedLocation && !mem.selectedLocation) {
      const combined = `${mem.lastMentionedLocation}, ${distQuery}`
      return buildOut({
        handled: true,
        intent: 'REFINE_LOCATION',
        targetStepId: 2,
        targetFieldId: 'address',
        proposedTool: 'search_location',
        proposedArgs: { query: combined, district: distQuery },
        entities: { district: distQuery, combinedQuery: combined },
        nextStep: 2,
        nextMemory: { lastMentionedLocation: combined },
        pendingLocationSearchQuery: combined,
        pendingDistrictRefine: distQuery,
        reply: `Dạ, MiMi lọc tìm "${combined}" trên bản đồ ngay nhé!`,
      })
    }
    return buildOut({
      handled: true,
      intent: 'SEARCH_LOCATION',
      targetStepId: 2,
      targetFieldId: 'address',
      proposedTool: 'search_location',
      proposedArgs: { query: distQuery },
      entities: { district: distQuery },
      nextStep: 2,
      nextMemory: { lastMentionedLocation: distQuery, pendingField: 'address' },
      pendingLocationSearchQuery: distQuery,
      reply: `Dạ, MiMi đưa bản đồ về khu vực ${distQuery} rồi nha! Để ghim đúng vị trí công trình (không chỉ tâm quận), bạn đọc thêm tên đường hoặc địa danh cụ thể ở ${distQuery} giúp MiMi nhé!`,
    })
  }

  // 7c. Bare HCMC Landmark ("Nhà văn hóa sinh viên.", "Đường số 12", "Chợ Bến Thành")
  if (
    HCMC_LANDMARK_RX.test(norm) &&
    !parseGeoMeasurement(stt.normalizedTranscript) &&
    !/\b(gia bao nhieu|khong chon|dung doi)\b/.test(norm)
  ) {
    const query = stt.normalizedTranscript.replace(/[.!?]+$/, '').trim()
    return buildOut({
      handled: true,
      intent: 'SEARCH_LOCATION',
      targetStepId: 2,
      targetFieldId: 'address',
      proposedTool: 'search_location',
      proposedArgs: { query },
      entities: { locationQuery: query },
      nextStep: 2,
      nextMemory: { lastMentionedLocation: query, pendingField: 'address' },
      pendingLocationSearchQuery: query,
      reply: `Dạ, để MiMi tìm "${query}" trên bản đồ TP.HCM ngay nhé!`,
    })
  }

  return buildOut({ handled: false, intent: 'GENERAL_CONSULTATION', reply: '' })
}

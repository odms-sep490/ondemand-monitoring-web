/**
 * MiMi AI V19 — Advanced Unhappy Path, Backtracking, Multi-Field Correction & Conversation Recovery Engine
 *
 * Implements:
 * - 24 Global Intent Classes (SELECT, UPDATE, REPLACE, APPEND, REMOVE, CLEAR, CANCEL, UNDO, REDO,
 *   BACKTRACK, RESTART, SKIP, KEEP_EXISTING, CHANGE_MIND, CORRECT_PREVIOUS, MULTI_FIELD_UPDATE,
 *   NAVIGATE, RESUME, QUESTION, CONSULTATION, CONFIRMATION, REJECTION, INTERRUPTION, AMBIGUOUS_REQUEST)
 * - Strict Question / Hypothetical vs Mutation Guard (0 accidental mutations)
 * - Strict Negation Scope Guard ("không chọn...", "đừng đổi...", "chỉ sửa mục đích, giữ nguyên dịch vụ")
 * - Intelligent Cross-Step Backtracking + Workflow Checkpoint & Auto-Resume
 * - Multi-Field Correction in Dependency Order
 * - Description Editing Intelligence (APPEND / REPLACE / REMOVE_PART / PARTIAL_EDIT / REWRITE_PRO / RESTORE)
 * - Natural Vietnamese Date & Time Correction (Asia/Ho_Chi_Minh)
 * - Ambiguity Resolution (uses context or asks 1 concise clarifying question, never guesses randomly)
 * - Interruption / Barge-In & Final Submission Safety (cancels pending submit; ambiguous "ừ" never submits)
 */
import type { FlightPurpose, FormState, Step } from '../types'
import {
  applyDescriptionEditV19,
  detectDescriptionEditOpV19,
} from './descriptionEditorV19'
import {
  parseAndApplyScheduleCorrectionV19,
  type PreferredTimeSlotV19,
} from './dateTimeCorrectionV19'
import {
  computeDynamicProgressV19,
  evaluateDependencyImpactV19,
  FIELD_BY_ID_V19,
  type DependencyImpactV19,
  type DynamicProgressV19,
} from './globalFieldRegistryV19'
import { SnapshotUndoEngineV19 } from './snapshotUndoEngineV19'
import { normalizeVietnameseSpeechV19 } from './speechNormalizerV19'

export type GlobalIntentV19 =
  | 'SELECT'
  | 'UPDATE'
  | 'REPLACE'
  | 'APPEND'
  | 'REMOVE'
  | 'CLEAR'
  | 'CANCEL'
  | 'UNDO'
  | 'REDO'
  | 'BACKTRACK'
  | 'RESTART'
  | 'SKIP'
  | 'KEEP_EXISTING'
  | 'CHANGE_MIND'
  | 'CORRECT_PREVIOUS'
  | 'MULTI_FIELD_UPDATE'
  | 'NAVIGATE'
  | 'RESUME'
  | 'QUESTION'
  | 'CONSULTATION'
  | 'CONFIRMATION'
  | 'REJECTION'
  | 'INTERRUPTION'
  | 'AMBIGUOUS_REQUEST'

export interface V19ServiceOption {
  id: string
  name: string
  basePrice?: number | null
  defaultPrice?: number | null
}

export interface V19RuntimeContext {
  form: FormState
  currentStep: Step
  services: V19ServiceOption[]
  preferredTimes: PreferredTimeSlotV19[]
  checklistValid: boolean
  awaitingSubmitConfirmation?: boolean
  turnId?: string
  now?: Date
  undoEngine: SnapshotUndoEngineV19
}

export interface V19TurnResult {
  handled: boolean
  intent: GlobalIntentV19
  activeSkills: string[]
  mutated: boolean
  changedFields: Array<keyof FormState>
  nextForm: FormState
  nextStep: Step
  backtrackedToStep?: Step
  resumedToStep?: Step
  cancelledPendingSubmission: boolean
  stopTtsImmediately: boolean
  openFilePicker?: boolean
  dependencyImpacts: DependencyImpactV19[]
  progress: DynamicProgressV19
  reply: string
}

const FLIGHT_PURPOSE_PATTERNS: Array<{ code: FlightPurpose; labelVi: string; rx: RegExp }> = [
  { code: 'CONSTRUCTION_MONITORING', labelVi: 'Giám sát thi công', rx: /\b(thi cong|giam sat thi cong|xay dung|cong trinh)\b/ },
  { code: 'INDUSTRIAL_INSPECTION', labelVi: 'Kiểm tra nhà xưởng', rx: /\b(nha xuong|kiem tra nha xuong|cong nghiep)\b/ },
  { code: 'SURVEY_MONITORING', labelVi: 'Đo đạc, khảo sát, giám sát từ trên cao', rx: /\b(khao sat|do dac|tren cao)\b/ },
  { code: 'AREA_MONITORING', labelVi: 'Giám sát khu vực', rx: /\b(giam sat khu vuc|khu vuc)\b/ },
  { code: 'FOREST_MONITORING', labelVi: 'Giám sát rừng', rx: /\b(giam sat rung|rung|lam nghiep)\b/ },
  { code: 'AGRICULTURE', labelVi: 'Nông nghiệp', rx: /\b(nong nghiep|cay trong|ruong)\b/ },
  { code: 'OTHER', labelVi: 'Mục đích khác', rx: /\b(muc dich khac)\b/ },
]

function stripAccents(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.,/\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function getServicePrice(svc: V19ServiceOption): number | null {
  if (typeof svc.defaultPrice === 'number') return svc.defaultPrice
  if (typeof svc.basePrice === 'number') return svc.basePrice
  return null
}

function matchServiceV19(
  norm: string,
  services: V19ServiceOption[],
  currentServiceId: string,
): V19ServiceOption | null {
  // 1. Cheapest / lower price ("lấy dịch vụ rẻ hơn", "gói rẻ nhất")
  if (/\b(re hon|re nhat|thap hon|gia thap)\b/.test(norm)) {
    const priced = services
      .filter((s) => getServicePrice(s) !== null)
      .sort((a, b) => (getServicePrice(a) ?? 9e9) - (getServicePrice(b) ?? 9e9))
    if (priced.length > 0) {
      const cur = services.find((s) => s.id === currentServiceId)
      const curPrice = cur ? getServicePrice(cur) : null
      if (curPrice !== null) {
        const cheaper = priced.find((s) => (getServicePrice(s) ?? 9e9) < curPrice)
        if (cheaper) return cheaper
      }
      return priced[0]
    }
  }

  // 2. Price match ("chọn gói hai triệu rưỡi", "gói 2.5 triệu", "gói 3,5 triệu")
  const priceWords = norm.match(/\b(hai|ba|bon|tu|nam|2|3|4|5)(?:[.,](\d))?\s*trieu(?:\s*(ruoi|\d))?\b/)
  if (priceWords) {
    const wordToNum: Record<string, number> = { hai: 2, ba: 3, bon: 4, tu: 4, nam: 5 }
    const base = wordToNum[priceWords[1]] ?? Number(priceWords[1])
    const dec = priceWords[2] ? Number(priceWords[2]) / 10 : priceWords[3] === 'ruoi' ? 0.5 : priceWords[3] ? Number(priceWords[3]) / 10 : 0
    const targetVnd = Math.round((base + dec) * 1_000_000)
    const matched = services.find((s) => {
      const p = getServicePrice(s)
      return p !== null && Math.abs(p - targetVnd) <= 100_000
    })
    if (matched) return matched
  }

  // 3. Direct name match
  for (const svc of services) {
    const sNorm = stripAccents(svc.name)
    if (norm.includes(sNorm)) return svc
    // Short aliases: "công trình", "nhà xưởng", "khu vực", "rừng"
    const core = sNorm.replace(/^(giam sat|kiem tra)\s+/, '')
    if (core.length >= 4 && new RegExp(`\\b${core}\\b`).test(norm)) return svc
  }

  return null
}

function matchFlightPurposeV19(norm: string): { code: FlightPurpose; labelVi: string } | null {
  // Ordinal ("mục đích thứ ba", "cái mục đích thứ 2")
  const ordMap: Array<[RegExp, number]> = [
    [/\b(thu nhat|dau tien|so 1|thu 1)\b/, 0],
    [/\b(thu hai|so 2|thu 2)\b/, 1],
    [/\b(thu ba|so 3|thu 3)\b/, 2],
    [/\b(thu tu|so 4|thu 4)\b/, 3],
    [/\b(thu nam|so 5|thu 5)\b/, 4],
    [/\b(thu sau|so 6|thu 6)\b/, 5],
    [/\b(thu bay|so 7|thu 7)\b/, 6],
  ]
  if (/\bmuc dich\b/.test(norm)) {
    for (const [rx, idx] of ordMap) {
      if (rx.test(norm) && idx < FLIGHT_PURPOSE_PATTERNS.length) {
        return { code: FLIGHT_PURPOSE_PATTERNS[idx].code, labelVi: FLIGHT_PURPOSE_PATTERNS[idx].labelVi }
      }
    }
  }
  for (const fp of FLIGHT_PURPOSE_PATTERNS) {
    if (fp.rx.test(norm)) return { code: fp.code, labelVi: fp.labelVi }
  }
  return null
}

export function selectV19Skills(intent: GlobalIntentV19): string[] {
  const map: Record<GlobalIntentV19, string[]> = {
    SELECT: ['form-correction', 'vietnamese-speech-normalization'],
    UPDATE: ['form-correction', 'field-dependency'],
    REPLACE: ['form-correction', 'description-editing'],
    APPEND: ['description-editing', 'vietnamese-speech-normalization'],
    REMOVE: ['description-editing', 'form-correction'],
    CLEAR: ['form-correction', 'state-recovery'],
    CANCEL: ['interruption-handling', 'state-recovery'],
    UNDO: ['undo-redo', 'state-recovery'],
    REDO: ['undo-redo', 'state-recovery'],
    BACKTRACK: ['backtracking', 'cross-step-navigation', 'workflow-resume'],
    RESTART: ['state-recovery', 'cross-step-navigation'],
    SKIP: ['form-correction', 'workflow-resume'],
    KEEP_EXISTING: ['negation-understanding', 'workflow-resume'],
    CHANGE_MIND: ['backtracking', 'undo-redo', 'field-dependency'],
    CORRECT_PREVIOUS: ['form-correction', 'backtracking', 'workflow-resume'],
    MULTI_FIELD_UPDATE: ['multi-field-update', 'field-dependency', 'cross-step-navigation'],
    NAVIGATE: ['cross-step-navigation', 'workflow-resume'],
    RESUME: ['workflow-resume', 'cross-step-navigation'],
    QUESTION: ['context-switching'],
    CONSULTATION: ['context-switching'],
    CONFIRMATION: ['workflow-resume'],
    REJECTION: ['negation-understanding'],
    INTERRUPTION: ['interruption-handling', 'state-recovery'],
    AMBIGUOUS_REQUEST: ['ambiguity-resolution'],
  }
  return map[intent] ?? ['form-correction']
}

export function runMimiV19Turn(rawUtterance: string, ctx: V19RuntimeContext): V19TurnResult {
  const turnId = ctx.turnId ?? `v19-${Date.now()}`
  ctx.undoEngine.beginTurn(turnId)

  const speech = normalizeVietnameseSpeechV19(rawUtterance)
  const norm = stripAccents(speech.normalized)
  const form = ctx.form
  const currentStep = ctx.currentStep
  const baseProgress = computeDynamicProgressV19(
    form,
    ctx.checklistValid,
    ctx.undoEngine.getSkippedOptionals(),
  )

  const makeResult = (partial: Partial<V19TurnResult> & { intent: GlobalIntentV19; handled: boolean; reply: string }): V19TurnResult => {
    const nextForm = partial.nextForm ?? form
    const progress = computeDynamicProgressV19(
      nextForm,
      ctx.checklistValid,
      ctx.undoEngine.getSkippedOptionals(),
    )
    return {
      handled: partial.handled,
      intent: partial.intent,
      activeSkills: selectV19Skills(partial.intent),
      mutated: partial.mutated ?? false,
      changedFields: partial.changedFields ?? [],
      nextForm,
      nextStep: partial.nextStep ?? currentStep,
      backtrackedToStep: partial.backtrackedToStep,
      resumedToStep: partial.resumedToStep,
      cancelledPendingSubmission: partial.cancelledPendingSubmission ?? false,
      stopTtsImmediately: partial.stopTtsImmediately ?? false,
      openFilePicker: partial.openFilePicker,
      dependencyImpacts: partial.dependencyImpacts ?? [],
      progress,
      reply: partial.reply,
    }
  }

  if (!norm) {
    return makeResult({ handled: false, intent: 'AMBIGUOUS_REQUEST', reply: '' })
  }

  // ── 1. INTERRUPTION / BARGE-IN & CANCEL PENDING SUBMISSION ──
  if (
    /^(khoan|dung lai|tu tu|nghe toi noi ne|de toi noi het|khoan da|khoan sua lai|dung gui|huy gui)\b/.test(norm) ||
    (ctx.awaitingSubmitConfirmation && /\b(khoan|sua lai|chua gui|dung gui|huy)\b/.test(norm))
  ) {
    return makeResult({
      handled: true,
      intent: 'INTERRUPTION',
      stopTtsImmediately: true,
      cancelledPendingSubmission: Boolean(ctx.awaitingSubmitConfirmation),
      reply: ctx.awaitingSubmitConfirmation
        ? 'Dạ, MiMi đã dừng việc gửi đơn rồi nè! Bạn muốn sửa lại mục nào ạ?'
        : 'Dạ, MiMi dừng lại lắng nghe bạn rồi nè! Bạn muốn sửa hay nói thêm gì ạ?',
    })
  }

  // ── 2. AMBIGUOUS "ừ" / "ờ" NEVER SUBMITS ORDER (Final Submission Safety) ──
  if (ctx.awaitingSubmitConfirmation && /^(u|uh|o|um|a|da)$/.test(norm)) {
    return makeResult({
      handled: true,
      intent: 'AMBIGUOUS_REQUEST',
      reply: 'Để tránh gửi nhầm đơn, bạn nói rõ "xác nhận gửi đơn" nếu đồng ý gửi, hoặc "sửa lại" nếu muốn chỉnh thêm nhé!',
    })
  }

  // ── 3. UNDO / REDO / RESTORE INITIAL SERVICE ──
  if (/\b(hoan tac|quay lai nhu cu|doi lai nhu cu|undo)\b/.test(norm)) {
    if (ctx.undoEngine.isSubmittedLocked()) {
      return makeResult({
        handled: true,
        intent: 'UNDO',
        reply: 'Yêu cầu này đã được gửi chính thức rồi nên không thể hoàn tác như bản nháp ạ.',
      })
    }
    const prev = ctx.undoEngine.undo()
    if (!prev) {
      return makeResult({
        handled: true,
        intent: 'UNDO',
        reply: 'Chưa có thao tác trước đó để hoàn tác ạ. Bạn muốn MiMi hỗ trợ mục nào nè?',
      })
    }
    return makeResult({
      handled: true,
      intent: 'UNDO',
      mutated: true,
      nextForm: prev.form,
      nextStep: prev.step,
      changedFields: prev.changedFields,
      reply: 'Dạ, MiMi đã hoàn tác về trạng thái ngay trước đó rồi nè!',
    })
  }

  if (/\b(lam lai thao tac|redo|tien lai thao tac)\b/.test(norm)) {
    const redone = ctx.undoEngine.redo()
    if (!redone) {
      return makeResult({
        handled: true,
        intent: 'REDO',
        reply: 'Chưa có thao tác nào để làm lại (redo) ạ.',
      })
    }
    return makeResult({
      handled: true,
      intent: 'REDO',
      mutated: true,
      nextForm: redone.form,
      nextStep: redone.step,
      changedFields: redone.changedFields,
      reply: 'Dạ, MiMi đã làm lại thao tác vừa hoàn tác rồi nè!',
    })
  }

  if (/\b(quay lai dich vu ban dau|chon lai dich vu ban dau|ve dich vu cu)\b/.test(norm)) {
    const initialSvcId = ctx.undoEngine.getInitialFieldValue('serviceId')
    if (initialSvcId && initialSvcId !== form.serviceId) {
      const svc = ctx.services.find((s) => s.id === initialSvcId)
      const nextForm: FormState = { ...form, serviceId: initialSvcId }
      const impact = evaluateDependencyImpactV19('serviceId', form, nextForm)
      ctx.undoEngine.record({
        turnId,
        step: currentStep,
        form: nextForm,
        calculatedPrice: svc ? getServicePrice(svc) : null,
        pendingQuestion: '',
        changedFields: ['serviceId'],
        reason: 'restore_initial_service',
      })
      return makeResult({
        handled: true,
        intent: 'CHANGE_MIND',
        mutated: true,
        nextForm,
        nextStep: currentStep,
        backtrackedToStep: currentStep !== 1 ? 1 : undefined,
        resumedToStep: currentStep !== 1 ? currentStep : undefined,
        changedFields: ['serviceId'],
        dependencyImpacts: [impact],
        reply: `Dạ, MiMi đã quay lại dịch vụ ban đầu (${svc?.name ?? initialSvcId}) rồi nè!`,
      })
    }
  }

  // ── 4. QUESTION / HYPOTHETICAL / CONSULTATION GUARD (0 mutations!) ──
  const isHypothetical = /\b(neu doi sang|neu chon|gia su|thi sao|khac .* the nao|nen chon|phu hop voi|tai sao can|bay duoc bao lau|la bao nhieu met vuong|gia bao nhieu)\b/.test(norm)
  if (isHypothetical || (/\?$/.test(rawUtterance.trim()) && !/\b(doi sang|chuyen sang|sua thanh|them|xoa)\b/.test(norm))) {
    const svc = matchServiceV19(norm, ctx.services, form.serviceId)
    if (/\b(neu doi sang|thi sao)\b/.test(norm) && svc) {
      const p = getServicePrice(svc)
      return makeResult({
        handled: true,
        intent: 'CONSULTATION',
        reply: `Nếu đổi sang ${svc.name}${p ? ` (giá tham khảo ${p.toLocaleString('vi-VN')} ₫)` : ''}, chi phí dự kiến và danh sách hạng mục checklist sẽ tự cập nhật lại; các thông tin vị trí và lịch bay vẫn được giữ nguyên. Bạn có muốn MiMi đổi không?`,
      })
    }
    if (/\b(gia bao nhieu|bao nhieu tien|chi phi)\b/.test(norm)) {
      if (svc) {
        const p = getServicePrice(svc)
        return makeResult({
          handled: true,
          intent: 'QUESTION',
          reply: `${svc.name} có mức giá tham khảo từ ${p ? `${p.toLocaleString('vi-VN')} ₫` : 'bảng giá hiện hành'}. MiMi vẫn giữ nguyên lựa chọn hiện tại của bạn nha!`,
        })
      }
      const list = ctx.services
        .map((s) => `${s.name}: ${getServicePrice(s)?.toLocaleString('vi-VN') ?? 'liên hệ'} ₫`)
        .join('; ')
      return makeResult({
        handled: true,
        intent: 'QUESTION',
        reply: `Giá tham khảo các dịch vụ hiện có: ${list}. MiMi không thay đổi lựa chọn trên form đâu nha!`,
      })
    }
    if (/\b(2 hecta|hecta).*met vuong\b/.test(norm)) {
      return makeResult({
        handled: true,
        intent: 'QUESTION',
        reply: '1 hecta bằng 10.000 m², nên 2 hecta là 20.000 m² (tương đương hình vuông khoảng 141m × 141m) ạ. Mình tiếp tục điền đơn nhé!',
      })
    }
    if (/\b(muc dich nao phu hop|tai sao can chon muc dich)\b/.test(norm)) {
      return makeResult({
        handled: true,
        intent: 'CONSULTATION',
        reply: 'Mục đích chuyến bay là thông tin bắt buộc theo Nghị định 288/2025 để lập hồ sơ xin phép bay. Với công trình xây dựng, mục đích phù hợp nhất là "Giám sát thi công" hoặc "Đo đạc, khảo sát, giám sát từ trên cao" ạ.',
      })
    }
    if (/\b(khac .* the nao|nen chon dich vu nao|bay duoc bao lau)\b/.test(norm)) {
      return makeResult({
        handled: true,
        intent: 'CONSULTATION',
        reply: 'Giám sát công trình tập trung theo dõi tiến độ thi công, kết cấu và góc chụp định kỳ; còn Giám sát khu vực phù hợp quan sát tổng thể diện rộng. Mỗi lượt bay drone tiêu chuẩn kéo dài khoảng 25–35 phút tùy diện tích. Mình tiếp tục nhé!',
      })
    }
  }

  // ── 5. KEEP EXISTING & PURE NEGATION GUARD (0 mutations!) ──
  if (
    /\b(thoi giu nguyen|giu nguyen di|khong can sua nua|dung doi dich vu|dung xoa mo ta|dung doi dien tich|chua muon qua buoc tiep theo)\b/.test(norm) ||
    (/^(khong chon|toi khong muon|minh khong muon|dung chon)\b/.test(norm) && !/\b(ma chon|doi sang|chuyen sang|chon lai)\b/.test(norm))
  ) {
    return makeResult({
      handled: true,
      intent: /\b(giu nguyen|dung doi|dung xoa)\b/.test(norm) ? 'KEEP_EXISTING' : 'REJECTION',
      reply: 'Dạ, MiMi giữ nguyên toàn bộ thông tin hiện tại và không thay đổi gì đâu nha! Bạn muốn làm gì tiếp theo ạ?',
    })
  }

  // ── 6. OPTIONAL FIELD HANDLING (Skip / Defer / Return to Attachments) ──
  if (/\b(quay lai phan dinh kem|mo dinh kem|them tep dinh kem|them file dinh kem)\b/.test(norm)) {
    return makeResult({
      handled: true,
      intent: 'BACKTRACK',
      nextStep: 1,
      backtrackedToStep: 1,
      openFilePicker: true,
      reply: 'MiMi đã quay lại phần Tệp đính kèm ở Bước 1 cho bạn rồi nè! Bạn chọn tệp từ thiết bị nhé.',
    })
  }
  if (/\b(de lat nua them|de sau them|lat nua bo sung)\b/.test(norm)) {
    ctx.undoEngine.markOptionalDeferred('attachments')
    return makeResult({
      handled: true,
      intent: 'SKIP',
      reply: 'Dạ, MiMi đánh dấu để lát nữa bạn bổ sung sau nha. Mình tiếp tục phần tiếp theo luôn nhé!',
    })
  }
  if (/\b(khong can dinh kem|khong co tep|bo qua dinh kem)\b/.test(norm)) {
    ctx.undoEngine.markOptionalSkipped('attachments')
    const nextStep: Step = currentStep === 1 && baseProgress.stepCompletion[1] ? 2 : currentStep
    return makeResult({
      handled: true,
      intent: 'SKIP',
      nextStep,
      reply: nextStep === 2
        ? 'Dạ, MiMi bỏ qua phần tệp đính kèm và chuyển sang Bước 2 (Vị trí & Khu vực giám sát) rồi nè!'
        : 'Dạ, MiMi đã bỏ qua phần tệp đính kèm rồi nha!',
    })
  }

  // ── 7. MULTI-FIELD CORRECTION ("Đổi sang giám sát khu vực, mục đích là khảo sát, mô tả thêm quay toàn cảnh") ──
  const multiSignals = [
    /\b(dich vu|giam sat cong trinh|giam sat khu vuc|giam sat rung|kiem tra nha xuong)\b/.test(norm),
    /\bmuc dich\b/.test(norm),
    /\b(mo ta|ghi chu)\b/.test(norm),
    /\b(ngay|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|buoi sang|buoi chieu|tuan sau)\b/.test(norm),
    /\b(so dien thoai|sdt)\b/.test(norm),
  ].filter(Boolean).length

  if (multiSignals >= 2 && /\b(doi|sua|chuyen|them|cap nhat|chon|doi lich)\b/.test(norm)) {
    let nextForm: FormState = { ...form }
    const changedFields: Array<keyof FormState> = []
    const impacts: DependencyImpactV19[] = []
    const doneNotes: string[] = []
    let earliestStep: Step = currentStep

    const onlyPurpose = /\b(giu nguyen dich vu|chi sua muc dich|doi muc dich thoi|dung doi cai khac)\b/.test(norm)

    // (a) Service update (only if not explicitly protected!)
    if (!onlyPurpose) {
      const clauses = rawUtterance.split(/[,;]|(?:\bvà\b)/i)
      const svcClause = clauses.find((c) => !/\bmuc dich\b/.test(stripAccents(c)) && !/\bmo ta\b/.test(stripAccents(c)))
      if (svcClause) {
        const svc = matchServiceV19(stripAccents(svcClause), ctx.services, nextForm.serviceId)
        if (svc && svc.id !== nextForm.serviceId) {
          const prev = nextForm
          nextForm = { ...nextForm, serviceId: svc.id }
          changedFields.push('serviceId')
          impacts.push(evaluateDependencyImpactV19('serviceId', prev, nextForm))
          doneNotes.push(`dịch vụ → ${svc.name}`)
          earliestStep = Math.min(earliestStep, 1) as Step
        }
      }
    }

    // (b) Flight purpose update
    if (/\bmuc dich\b/.test(norm)) {
      const fpClause = rawUtterance.split(/[,;]/).find((c) => /\bmuc dich\b/.test(stripAccents(c))) ?? rawUtterance
      const fp = matchFlightPurposeV19(stripAccents(fpClause))
      if (fp && fp.code !== nextForm.flightPurpose) {
        const prev = nextForm
        nextForm = { ...nextForm, flightPurpose: fp.code }
        changedFields.push('flightPurpose')
        impacts.push(evaluateDependencyImpactV19('flightPurpose', prev, nextForm))
        doneNotes.push(`mục đích → ${fp.labelVi}`)
        earliestStep = Math.min(earliestStep, 1) as Step
      }
    }

    // (c) Description append/edit
    if (/\b(mo ta|ghi chu)\b/.test(norm)) {
      const descClause = rawUtterance.split(/[,;]/).find((c) => /\b(mo ta|ghi chu)\b/.test(stripAccents(c))) ?? ''
      const payload = descClause.replace(/^.*?(?:mô\s+tả|ghi\s+chú)\s*(?:thêm|là|:)?\s*/i, '').trim()
      if (payload) {
        const op = /\bthem\b/.test(stripAccents(descClause)) ? 'APPEND' : 'REPLACE'
        const edited = applyDescriptionEditV19(nextForm.description, op, payload)
        if (edited.changed) {
          nextForm = { ...nextForm, description: edited.nextDescription }
          changedFields.push('description')
          doneNotes.push(`mô tả (${op === 'APPEND' ? 'bổ sung' : 'cập nhật'})`)
          earliestStep = Math.min(earliestStep, 1) as Step
        }
      }
    }

    // (d) Date/time schedule correction
    const sched = parseAndApplyScheduleCorrectionV19(rawUtterance, {
      preferredDateFrom: nextForm.preferredDateFrom,
      preferredTimeId: nextForm.preferredTimeId,
      preferredTimes: ctx.preferredTimes,
      now: ctx.now,
    })
    if (sched.handled && sched.valid) {
      if (sched.nextDateFrom) {
        nextForm = { ...nextForm, preferredDateFrom: sched.nextDateFrom }
        changedFields.push('preferredDateFrom')
        doneNotes.push(`ngày bay → ${sched.nextDateFrom}`)
      }
      if (sched.nextTimeId) {
        nextForm = { ...nextForm, preferredTimeId: sched.nextTimeId }
        changedFields.push('preferredTimeId')
        doneNotes.push(`khung giờ`)
      }
    }

    if (changedFields.length > 0) {
      ctx.undoEngine.saveCheckpoint({
        originalStep: currentStep,
        activeField: changedFields[0],
        lastCompletedField: changedFields[changedFields.length - 1],
        pendingQuestion: '',
        pendingCorrections: [],
        invalidatedFields: impacts.flatMap((i) => i.invalidatedFields),
        resumeTargetStep: currentStep,
        conversationMode: 'CORRECTION',
      })
      const svcObj = ctx.services.find((s) => s.id === nextForm.serviceId)
      ctx.undoEngine.record({
        turnId,
        step: currentStep,
        form: nextForm,
        calculatedPrice: svcObj ? getServicePrice(svcObj) : null,
        pendingQuestion: '',
        changedFields,
        reason: 'multi_field_update',
      })
      return makeResult({
        handled: true,
        intent: 'MULTI_FIELD_UPDATE',
        mutated: true,
        nextForm,
        nextStep: currentStep,
        backtrackedToStep: earliestStep !== currentStep ? earliestStep : undefined,
        resumedToStep: earliestStep !== currentStep ? currentStep : undefined,
        changedFields,
        dependencyImpacts: impacts,
        cancelledPendingSubmission: Boolean(ctx.awaitingSubmitConfirmation),
        reply: `Dạ, MiMi đã cập nhật cùng lúc: ${doneNotes.join(', ')} xong rồi nè!`,
      })
    }
  }

  // ── 8. FLIGHT PURPOSE ISOLATED CORRECTION (MUST NEVER TOUCH serviceId!) ──
  if (
    /\bmuc dich\b/.test(norm) &&
    /\b(sua|doi|chon lai|bo|thay|chinh|xem lai)\b/.test(norm)
  ) {
    if (/\b(xem lai|liet ke|nhung muc dich nao)\b/.test(norm)) {
      const list = FLIGHT_PURPOSE_PATTERNS.map((f, i) => `${i + 1}. ${f.labelVi}`).join(', ')
      return makeResult({
        handled: true,
        intent: 'QUESTION',
        reply: `Các mục đích chuyến bay hợp lệ gồm: ${list}. Bạn muốn chọn mục nào ạ?`,
      })
    }
    if (/\b(bo muc dich cu|xoa muc dich)\b/.test(norm)) {
      const nextForm: FormState = { ...form, flightPurpose: '', otherFlightPurpose: '' }
      ctx.undoEngine.record({
        turnId,
        step: 1,
        form: nextForm,
        calculatedPrice: null,
        pendingQuestion: '',
        changedFields: ['flightPurpose'],
        reason: 'clear_flight_purpose',
      })
      return makeResult({
        handled: true,
        intent: 'CLEAR',
        mutated: true,
        nextForm,
        nextStep: 1,
        backtrackedToStep: currentStep !== 1 ? 1 : undefined,
        changedFields: ['flightPurpose'],
        reply: 'MiMi đã bỏ mục đích chuyến bay cũ và giữ nguyên dịch vụ cho bạn. Bạn muốn chọn mục đích mới nào ạ?',
      })
    }
    const fp = matchFlightPurposeV19(norm)
    if (fp) {
      const nextForm: FormState = { ...form, flightPurpose: fp.code }
      const impact = evaluateDependencyImpactV19('flightPurpose', form, nextForm)
      ctx.undoEngine.saveCheckpoint({
        originalStep: currentStep,
        activeField: 'flightPurpose',
        lastCompletedField: 'flightPurpose',
        pendingQuestion: '',
        pendingCorrections: [],
        invalidatedFields: impact.invalidatedFields,
        resumeTargetStep: currentStep,
        conversationMode: 'CORRECTION',
      })
      ctx.undoEngine.record({
        turnId,
        step: currentStep,
        form: nextForm,
        calculatedPrice: null,
        pendingQuestion: '',
        changedFields: ['flightPurpose'],
        reason: 'update_flight_purpose',
      })
      return makeResult({
        handled: true,
        intent: currentStep !== 1 ? 'BACKTRACK' : 'UPDATE',
        mutated: true,
        nextForm,
        nextStep: currentStep,
        backtrackedToStep: currentStep !== 1 ? 1 : undefined,
        resumedToStep: currentStep !== 1 ? currentStep : undefined,
        changedFields: ['flightPurpose'],
        dependencyImpacts: [impact],
        cancelledPendingSubmission: Boolean(ctx.awaitingSubmitConfirmation),
        reply: `Dạ, MiMi đã giữ nguyên dịch vụ và đổi mục đích chuyến bay sang "${fp.labelVi}" rồi nè!`,
      })
    }
    return makeResult({
      handled: true,
      intent: 'BACKTRACK',
      nextStep: 1,
      backtrackedToStep: currentStep !== 1 ? 1 : undefined,
      reply: `MiMi đã mở lại mục Mục đích chuyến bay ở Bước 1 (giữ nguyên dịch vụ). Bạn muốn chọn mục đích nào trong: ${FLIGHT_PURPOSE_PATTERNS.map((f) => f.labelVi).join(', ')}?`,
    })
  }

  // ── 9. DESCRIPTION EDITING INTELLIGENCE (APPEND / REMOVE_PART / PARTIAL_EDIT / REPLACE / REWRITE / RESTORE) ──
  const descOp = detectDescriptionEditOpV19(rawUtterance)
  if (descOp) {
    const prevDesc = ctx.undoEngine.getPreviousFieldValue('description', form.description)
    const edited = applyDescriptionEditV19(form.description, descOp.op, descOp.payload, prevDesc)
    const nextForm: FormState = { ...form, description: edited.nextDescription }
    if (edited.changed) {
      ctx.undoEngine.record({
        turnId,
        step: currentStep,
        form: nextForm,
        calculatedPrice: null,
        pendingQuestion: '',
        changedFields: ['description'],
        reason: `description_${descOp.op.toLowerCase()}`,
      })
    }
    const intentMap: Record<typeof descOp.op, GlobalIntentV19> = {
      APPEND: 'APPEND',
      REPLACE: 'REPLACE',
      REMOVE_PART: 'REMOVE',
      PARTIAL_EDIT: 'UPDATE',
      REWRITE_PRO: 'UPDATE',
      SHORTEN: 'UPDATE',
      CLEAR: 'CLEAR',
      RESTORE: 'UNDO',
    }
    return makeResult({
      handled: true,
      intent: intentMap[descOp.op],
      mutated: edited.changed,
      nextForm,
      nextStep: currentStep,
      backtrackedToStep: currentStep !== 1 ? 1 : undefined,
      resumedToStep: currentStep !== 1 ? currentStep : undefined,
      changedFields: edited.changed ? ['description'] : [],
      reply: edited.summaryVi,
    })
  }

  // ── 10. CHANGE SERVICE UNHAPPY CASES (Cross-step Backtracking + Dependency Check + Auto-Resume) ──
  const isServiceConsultationQuestion =
    /(\?|\b(tu van|goi y|nen chon|phu hop|goi nao|dich vu nao|bao nhieu|gia|so sanh|khac nhau|co tot khong|la gi|re nhat|mac nhat|dat nhat|chua biet chon)\b)/.test(norm)

  if (
    !isServiceConsultationQuestion &&
    /\b(doi sang|thoi doi sang|chon lai|doi qua|lay dich vu|chon goi|muon doi loai giam sat|bo cai vua chon|doi dich vu)\b/.test(norm) &&
    !/\b(dia chi|ngay|gio|thu |tuan |muc dich|so dien thoai)\b/.test(norm)
  ) {
    if (/\b(bo cai vua chon)\b/.test(norm)) {
      const nextForm: FormState = { ...form, serviceId: '' }
      ctx.undoEngine.record({
        turnId,
        step: 1,
        form: nextForm,
        calculatedPrice: null,
        pendingQuestion: '',
        changedFields: ['serviceId'],
        reason: 'clear_service',
      })
      return makeResult({
        handled: true,
        intent: 'CLEAR',
        mutated: true,
        nextForm,
        nextStep: 1,
        backtrackedToStep: currentStep !== 1 ? 1 : undefined,
        changedFields: ['serviceId'],
        reply: 'MiMi đã bỏ dịch vụ vừa chọn rồi nè. Bạn muốn chọn dịch vụ nào trong danh sách ạ?',
      })
    }

    // Ordinal service ("đổi qua cái thứ hai")
    let matchedSvc = matchServiceV19(norm, ctx.services, form.serviceId)
    if (!matchedSvc) {
      const ordMatch = norm.match(/\b(?:cai|goi|dich vu)\s+thu\s+(nhat|hai|ba|tu|bon|1|2|3|4)\b/)
      if (ordMatch) {
        const idxMap: Record<string, number> = { nhat: 0, '1': 0, hai: 1, '2': 1, ba: 2, '3': 2, tu: 3, bon: 3, '4': 3 }
        const idx = idxMap[ordMatch[1]]
        if (idx !== undefined && idx < ctx.services.length) matchedSvc = ctx.services[idx]
      }
    }

    if (matchedSvc) {
      const nextForm: FormState = { ...form, serviceId: matchedSvc.id }
      const impact = evaluateDependencyImpactV19('serviceId', form, nextForm)
      const shouldResume = currentStep !== 1 && impact.invalidatedFields.length === 0
      ctx.undoEngine.saveCheckpoint({
        originalStep: currentStep,
        activeField: 'serviceId',
        lastCompletedField: 'serviceId',
        pendingQuestion: '',
        pendingCorrections: [],
        invalidatedFields: impact.invalidatedFields,
        resumeTargetStep: shouldResume ? currentStep : 1,
        conversationMode: 'CORRECTION',
      })
      ctx.undoEngine.record({
        turnId,
        step: shouldResume ? currentStep : 1,
        form: nextForm,
        calculatedPrice: getServicePrice(matchedSvc),
        pendingQuestion: '',
        changedFields: ['serviceId'],
        reason: 'change_service_v19',
      })
      const wasEmptyService = !form.serviceId
      const resumeNote = shouldResume
        ? ` Mục đích bay cũ vẫn phù hợp nên mình tiếp tục Bước ${currentStep} luôn nghen!`
        : wasEmptyService && currentStep === 1 && !nextForm.flightPurpose
          ? ' Tiếp theo mình chọn mục đích chuyến bay để ghi vào hồ sơ xin phép bay nha — bạn chọn mục đích nào ạ?'
          : ''
      return makeResult({
        handled: true,
        intent: currentStep !== 1 ? 'BACKTRACK' : 'CHANGE_MIND',
        mutated: true,
        nextForm,
        nextStep: shouldResume ? currentStep : 1,
        backtrackedToStep: currentStep !== 1 ? 1 : undefined,
        resumedToStep: shouldResume ? currentStep : undefined,
        changedFields: ['serviceId'],
        dependencyImpacts: [impact],
        cancelledPendingSubmission: Boolean(ctx.awaitingSubmitConfirmation),
        reply: wasEmptyService
          ? `Dạ, MiMi đã chọn dịch vụ ${matchedSvc.name} rồi nè!${resumeNote}`
          : `Dạ, MiMi đã đổi sang ${matchedSvc.name} rồi nha.${resumeNote}`,
      })
    }

    if (/\b(doi loai giam sat|doi dich vu)\b/.test(norm)) {
      return makeResult({
        handled: true,
        intent: 'BACKTRACK',
        nextStep: 1,
        backtrackedToStep: currentStep !== 1 ? 1 : undefined,
        reply: `MiMi đã quay lại Bước 1 để bạn chọn dịch vụ mới (${ctx.services.map((s) => s.name).join(', ')}). Bạn muốn đổi sang gói nào nè?`,
      })
    }
  }

  // ── 11. DATE & TIME CORRECTION (Cross-Step Backtracking to Step 5 + Auto-Resume) ──
  if (/\b(doi sang|doi qua|lui lai|som hon|tre hon|giu ngay|giu gio|tuan sau|buoi sang|buoi chieu|ngay mai|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|chu nhat)\b/.test(norm)) {
    const sched = parseAndApplyScheduleCorrectionV19(rawUtterance, {
      preferredDateFrom: form.preferredDateFrom,
      preferredTimeId: form.preferredTimeId,
      preferredTimes: ctx.preferredTimes,
      now: ctx.now,
    })
    if (sched.handled) {
      if (!sched.valid) {
        return makeResult({
          handled: true,
          intent: 'CORRECT_PREVIOUS',
          mutated: false,
          nextStep: currentStep === 5 ? 5 : currentStep,
          reply: sched.summaryVi,
        })
      }
      const nextForm: FormState = {
        ...form,
        preferredDateFrom: sched.nextDateFrom ?? form.preferredDateFrom,
        preferredTimeId: sched.nextTimeId ?? form.preferredTimeId,
      }
      const changed: Array<keyof FormState> = []
      if (sched.changedDate) changed.push('preferredDateFrom')
      if (sched.changedTime) changed.push('preferredTimeId')
      const impacts = changed.map((f) => evaluateDependencyImpactV19(f, form, nextForm))
      if (changed.length > 0) {
        ctx.undoEngine.record({
          turnId,
          step: currentStep,
          form: nextForm,
          calculatedPrice: null,
          pendingQuestion: '',
          changedFields: changed,
          reason: 'schedule_correction_v19',
        })
      }
      return makeResult({
        handled: true,
        intent: currentStep !== 5 ? 'BACKTRACK' : 'UPDATE',
        mutated: changed.length > 0,
        nextForm,
        nextStep: currentStep,
        backtrackedToStep: currentStep !== 5 ? 5 : undefined,
        resumedToStep: currentStep !== 5 ? currentStep : undefined,
        changedFields: changed,
        dependencyImpacts: impacts,
        cancelledPendingSubmission: Boolean(ctx.awaitingSubmitConfirmation),
        reply: sched.summaryVi,
      })
    }
  }

  // ── 12. CONTACT PHONE / NAME CROSS-STEP CORRECTION (Step 4 + Auto-Resume) ──
  const phoneMatch = rawUtterance.match(/\b((?:0|\+84)[\d\s.-]{8,12})\b/)
  if (phoneMatch && /\b(so dien thoai|sdt|dien thoai|lien he|doi so|sua so)\b/.test(norm)) {
    const cleanedPhone = phoneMatch[1].replace(/[\s.-]/g, '')
    if (/^(0|\+84)\d{8,10}$/.test(cleanedPhone)) {
      const nextForm: FormState = { ...form, siteContactPhone: cleanedPhone }
      ctx.undoEngine.record({
        turnId,
        step: currentStep,
        form: nextForm,
        calculatedPrice: null,
        pendingQuestion: '',
        changedFields: ['siteContactPhone'],
        reason: 'update_contact_phone',
      })
      return makeResult({
        handled: true,
        intent: currentStep !== 4 ? 'BACKTRACK' : 'UPDATE',
        mutated: true,
        nextForm,
        nextStep: currentStep,
        backtrackedToStep: currentStep !== 4 ? 4 : undefined,
        resumedToStep: currentStep !== 4 ? currentStep : undefined,
        changedFields: ['siteContactPhone'],
        cancelledPendingSubmission: Boolean(ctx.awaitingSubmitConfirmation),
        reply: `Dạ, MiMi đã cập nhật số điện thoại liên hệ hiện trường thành ${cleanedPhone} rồi nè!`,
      })
    }
  }

  // ── 13. EXPLICIT CROSS-STEP NAVIGATION ("Quay lại bước 1", "Về phần vị trí", "Qua bước 5") ──
  const explicitStepNav = norm.match(/\b(?:quay lai|ve|mo|qua|sang|den|toi)\s+(?:buoc|step)\s*([1-6])\b/)
  if (explicitStepNav) {
    const target = Number(explicitStepNav[1]) as Step
    return makeResult({
      handled: true,
      intent: target < currentStep ? 'BACKTRACK' : 'NAVIGATE',
      nextStep: target,
      backtrackedToStep: target < currentStep ? target : undefined,
      reply: `Dạ, MiMi đã chuyển sang Bước ${target} cho bạn rồi nè! Bạn muốn chỉnh sửa mục nào ạ?`,
    })
  }
  const sectionNavMap: Array<{ rx: RegExp; step: Step; label: string }> = [
    { rx: /\b(quay lai|ve|mo lai)\s+(?:phan\s+)?(dich vu|buoc 1)\b/, step: 1, label: 'chọn dịch vụ (Bước 1)' },
    { rx: /\b(quay lai|ve|mo lai)\s+(?:phan\s+)?(vi tri|dia chi|ban do|khoanh vung)\b/, step: 2, label: 'vị trí & bản đồ (Bước 2)' },
    { rx: /\b(quay lai|ve|mo lai)\s+(?:phan\s+)?(checklist|noi dung giam sat|dau ra)\b/, step: 3, label: 'nội dung giám sát (Bước 3)' },
    { rx: /\b(quay lai|ve|mo lai)\s+(?:phan\s+)?(lien he|quyen giam sat|giay phep)\b/, step: 4, label: 'liên hệ & quyền giám sát (Bước 4)' },
    { rx: /\b(quay lai|ve|mo lai)\s+(?:phan\s+)?(lich bay|ngay gio|thoi gian)\b/, step: 5, label: 'lịch bay (Bước 5)' },
  ]
  for (const s of sectionNavMap) {
    if (s.rx.test(norm)) {
      ctx.undoEngine.saveCheckpoint({
        originalStep: currentStep,
        activeField: null,
        lastCompletedField: null,
        pendingQuestion: '',
        pendingCorrections: [],
        invalidatedFields: [],
        resumeTargetStep: currentStep,
        conversationMode: 'CORRECTION',
      })
      return makeResult({
        handled: true,
        intent: 'BACKTRACK',
        nextStep: s.step,
        backtrackedToStep: s.step,
        reply: `MiMi đã quay lại phần ${s.label} cho bạn rồi nè. Bạn muốn sửa thông tin gì ạ?`,
      })
    }
  }

  // ── 14. RESUME WORKFLOW ("Quay lại bước đang làm", "Tiếp tục chỗ lúc nãy") ──
  if (/\b(quay lai buoc dang lam|tiep tuc cho luc nay|tiep tuc buoc truoc do)\b/.test(norm)) {
    const cp = ctx.undoEngine.getCheckpoint()
    const target = cp?.resumeTargetStep ?? currentStep
    ctx.undoEngine.clearCheckpoint()
    return makeResult({
      handled: true,
      intent: 'RESUME',
      nextStep: target,
      resumedToStep: target,
      reply: `Dạ, MiMi đã đưa bạn trở lại Bước ${target} để tiếp tục rồi nè!`,
    })
  }

  // ── 15. AMBIGUOUS COMMANDS (Never guess randomly!) ──
  if (
    /^(doi cai do di|sua lai cai kia|chon cai khac|khong phai cai nay|sua phan tren|bo cai do|lam lai di|cai ben trai|cai ben canh)$/.test(
      norm,
    )
  ) {
    const stepFields = Object.values(FIELD_BY_ID_V19)
      .filter((f) => f.stepId === currentStep && f.required)
      .map((f) => f.fieldName)
      .slice(0, 2)
    return makeResult({
      handled: true,
      intent: 'AMBIGUOUS_REQUEST',
      reply: `Bạn muốn MiMi sửa cụ thể mục nào${stepFields.length ? ` (${stepFields.join(' hay ')})` : ''} vậy ạ?`,
    })
  }

  return makeResult({ handled: false, intent: 'AMBIGUOUS_REQUEST', reply: '' })
}

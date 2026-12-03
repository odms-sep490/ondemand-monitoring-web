/**
 * MiMi AI V16 — Domain-Aware Turn Orchestrator
 *
 * Pipeline:
 *   1. Load active SKILL.md rules (`skillLoader.ts`)
 *   2. Sync `ActiveFieldContextV16` + build contextual hotwords (`contextualHotwords.ts`)
 *   3. Hybrid Intent + Entity Detection (`intentEngineV16.ts`)
 *   4. Structured Tool Routing + Cross-Field Guard (`crossFieldGuardV16.ts`)
 *   5. Execute typed runtime tool (`toolRegistryV16.ts`) + post-execution state verification
 *   6. Automatic Conversation Continuation (`find_next_missing_field`, no duplicate questions)
 */
import type { FormState, Step } from '../types'
import serviceCatalog from './knowledge/service-catalog.json'
import uiFieldRegistry from './knowledge/ui-field-registry.json'
import { selectActiveSkills } from './skillLoader'
import { buildContextualHotwords } from './contextualHotwords'
import {
  buildAllowedOptionsForField,
  computeMissingFieldsV16,
  STEP_FIELDS_V16,
  syncActiveFieldContext,
  type ActiveFieldContextV16,
} from './activeFieldContextV16'
import {
  detectIntentV16,
  type IntentDetectionResultV16,
  type MimiV16Intent,
} from './intentEngineV16'
import {
  computeForbiddenTools,
  type MimiToolName,
} from './crossFieldGuardV16'
import {
  executeToolV16,
  type ToolExecutionResult,
  type ToolRuntimeEnv,
} from './toolRegistryV16'

export interface CandidateAction {
  tool: MimiToolName
  args: Record<string, unknown>
  score: number
}

export interface StructuredRoutingDecision {
  originalTranscript: string
  normalizedTranscript: string
  intent: MimiV16Intent
  targetField: string | null
  extractedValue: unknown
  currentStep: Step
  activeField: string
  candidateActions: CandidateAction[]
  forbiddenTools: MimiToolName[]
  confidence: number
  clarificationRequired: boolean
  expectedStateChange: Record<string, unknown>
  activeSkillIds: string[]
}

export interface MimiV16TurnOutput {
  handled: boolean
  routing: StructuredRoutingDecision
  detection: IntentDetectionResultV16
  toolResults: ToolExecutionResult[]
  nextForm: FormState
  nextStep: Step
  nextContext: ActiveFieldContextV16
  contextualHotwords: string[]
  reply: string
  mutated: boolean
}

const NEXT_FIELD_QUESTIONS: Record<string, string> = {
  serviceId: 'Bạn muốn chọn dịch vụ giám sát nào trước nè: Kiểm tra nhà xưởng, Giám sát khu vực, Giám sát rừng hay Giám sát công trình?',
  flightPurpose: 'Tiếp theo mình chọn mục đích chuyến bay để ghi vào hồ sơ xin phép bay nha! Nếu theo dõi xây dựng thì chọn Giám sát tiến độ công trình; kiểm tra mái hoặc nhà máy thì chọn Kiểm tra nhà xưởng và cơ sở sản xuất; đo đạc bản đồ thì chọn Đo đạc khảo sát từ trên cao; quan sát mặt bằng thì chọn Giám sát khu vực; ngoài ra còn có Giám sát tài nguyên rừng, Nông nghiệp hoặc Mục đích khác. Bạn chọn mục đích nào nè?',
  otherFlightPurpose: 'Bạn nói rõ mục đích chuyến bay cụ thể để MiMi điền vào ô "Mô tả mục đích chuyến bay khác" nhé!',
  description: 'Tiếp theo là phần mô tả yêu cầu nha! Bạn muốn drone giám sát những nội dung cụ thể nào tại khu vực đó?',
  attachments: 'Bạn có cần đính kèm thêm bản vẽ hay ảnh khu vực không? Nếu không cần thì nói "không cần" hoặc "tiếp theo" để mình sang Bước 2 nhé!',
  address: 'Trên bản đồ bước 2, bạn nhập địa chỉ hoặc chọn vị trí cần giám sát (bấm Tìm vị trí hoặc Chọn trên bản đồ) nhé!',
  coverageArea: 'Trên bản đồ bước 2, bạn chọn công cụ khoanh vùng (Tự vẽ vùng, Đa giác, Hình chữ nhật hoặc Hình tròn) để khoanh phạm vi cần drone giám sát nhé!',
  checklist: 'Ở bước 3 (Nội dung giám sát), hệ thống đã chọn sẵn các hạng mục chụp ảnh và quay video mặc định. Bạn muốn giữ nguyên để qua bước 4, hay muốn bỏ chọn hoặc đổi số lượng ảnh, video nào không?',
  siteContactName: 'Bạn cho mình biết tên người liên hệ tại hiện trường nhé.',
  siteContactPhone: 'Bạn cho mình số điện thoại liên hệ tại hiện trường nhé.',
  monitoringRelationship: 'Vai trò của bạn đối với khu vực giám sát là gì (Chủ sở hữu, Nhà thầu, Người được ủy quyền...)?',
  preferredDateFrom: 'Bạn dự kiến bay vào ngày nào (cần đặt trước tối thiểu 7 ngày)?',
  preferredTimeId: 'Bạn muốn chọn khung giờ bay nào (buổi sáng hay buổi chiều)?',
  reviewConfirm: 'Thông tin đã đầy đủ rồi. Bạn xem lại và xác nhận để mình gửi yêu cầu nhé?',
}

const STEP_READY_PROMPTS: Record<Step, string> = {
  1: 'Thông tin Bước 1 đã đầy đủ. Bạn có muốn đính kèm tệp hay nói "tiếp theo" để sang Bước 2 (Vị trí & Khu vực) nhé?',
  2: 'Vị trí và vùng khoanh giám sát ở Bước 2 đã có sẵn rồi nè. Bạn muốn chỉnh lại địa chỉ/vùng khoanh hay nói "tiếp theo" để sang Bước 3 nhé?',
  3: 'Nội dung giám sát ở Bước 3 đã sẵn sàng. Bạn muốn chỉnh thêm hạng mục hay nói "tiếp theo" để sang Bước 4 nhé?',
  4: 'Thông tin liên hệ & quyền giám sát ở Bước 4 đã đầy đủ. Bạn muốn sửa gì thêm hay nói "tiếp theo" để sang Bước 5 nhé?',
  5: 'Lịch bay ở Bước 5 đã sẵn sàng. Bạn muốn đổi ngày/giờ hay nói "tiếp theo" để sang Bước 6 kiểm tra lại nhé?',
  6: NEXT_FIELD_QUESTIONS.reviewConfirm,
}

function buildNextGuidance(
  form: FormState,
  currentStep: Step,
  services: Array<{ id: string; name: string }>,
  preferredTimes: Array<{ id: string; name?: string; label?: string }>,
  checklistValid: boolean,
  prefix: string,
  explicitNextField?: string,
): {
  reply: string
  nextActiveField: string
  nextQuestion: string
  nextAllowedOptions: ReturnType<typeof buildAllowedOptionsForField>
} {
  const missing = computeMissingFieldsV16(form, checklistValid)
  const stepFields = STEP_FIELDS_V16[currentStep] ?? []
  const stepMissing = missing.filter((f) => stepFields.includes(f))

  // NEVER leak questions from a future step (e.g., asking Step 4 siteContactName while on Step 2!).
  let nextField = explicitNextField || stepMissing[0]
  let nextQuestion: string
  if (nextField && NEXT_FIELD_QUESTIONS[nextField]) {
    nextQuestion = NEXT_FIELD_QUESTIONS[nextField]
  } else if (currentStep === 1 && (form.attachments?.length ?? 0) === 0) {
    nextField = 'attachments'
    nextQuestion = NEXT_FIELD_QUESTIONS.attachments
  } else if (currentStep < 6) {
    nextField = stepFields[stepFields.length - 1] || 'reviewConfirm'
    nextQuestion = STEP_READY_PROMPTS[currentStep]
  } else {
    nextField = missing[0] || 'reviewConfirm'
    nextQuestion = NEXT_FIELD_QUESTIONS[nextField] || NEXT_FIELD_QUESTIONS.reviewConfirm
  }

  const nextAllowedOptions = buildAllowedOptionsForField(nextField, services, preferredTimes)
  const reply = prefix ? `${prefix} ${nextQuestion}` : nextQuestion
  return { reply, nextActiveField: nextField, nextQuestion, nextAllowedOptions }
}

function formatFlightPurposeList(): string {
  return serviceCatalog.flightPurposes
    .map((fp) => `${fp.index}. ${fp.labelVi}`)
    .join(', ')
}

export function runMimiV16Turn(
  rawTranscript: string,
  prevContext: ActiveFieldContextV16,
  envInput: Omit<ToolRuntimeEnv, 'context'>,
): MimiV16TurnOutput {
  const checklistValid = envInput.checklistValid ?? false
  const preferredTimes = envInput.preferredTimes ?? []
  const syncedContext = syncActiveFieldContext(
    prevContext,
    envInput.form,
    envInput.currentStep,
    envInput.services,
    preferredTimes,
    checklistValid,
  )

  const detection = detectIntentV16(rawTranscript, syncedContext, envInput.services)
  const activeSkills = selectActiveSkills(detection.intent)
  const forbiddenTools = computeForbiddenTools(
    detection,
    envInput.currentStep,
    syncedContext.awaitingSubmitConfirmation,
  )

  const env: ToolRuntimeEnv = {
    ...envInput,
    context: syncedContext,
  }

  let currentForm = envInput.form
  let currentStep: Step = envInput.currentStep
  const toolResults: ToolExecutionResult[] = []
  const candidateActions: CandidateAction[] = []
  const expectedStateChange: Record<string, unknown> = {}
  let extractedValue: unknown = null
  let reply = ''
  let handled = true
  let nextActiveField = syncedContext.activeField
  let nextQuestion = syncedContext.lastQuestion
  let awaitingSubmitConfirmation = syncedContext.awaitingSubmitConfirmation
  let lastSuccessfulAction = syncedContext.lastSuccessfulAction

  const runTool = (tool: MimiToolName, args: Record<string, unknown> = {}) => {
    candidateActions.push({ tool, args, score: detection.confidence })
    const res = executeToolV16(
      tool,
      args,
      { ...env, form: currentForm, currentStep },
      { forbiddenTools, targetField: detection.targetField },
    )
    toolResults.push(res)
    if (res.ok && res.nextForm) currentForm = res.nextForm
    if (res.ok && res.nextStep) currentStep = res.nextStep
    return res
  }

  // Defer Step-1 service consultation & recommendation confirmation to V15 Proactive Advisor
  // when no service has been selected yet so multi-turn recommendation memory works seamlessly.
  const normV16 = detection.accentFreeTranscript
  const isUnselectedStep1Consultation =
    currentStep === 1 &&
    !currentForm.serviceId &&
    (/\b(tu van|goi y|nen chon|phu hop|goi nao|dich vu nao|chua biet chon|so sanh|khac nhau|re nhat|mac nhat|dat nhat|gioi thieu cac goi|co may goi|co nhung dich vu nao)\b/.test(
      normV16,
    ) ||
      /^(u|uh|uk|ok|duoc|dong y|chot|chon di|chon luon|chon goi do|chon goi nay|lay goi do|lay goi nay|chon giup minh|chon cai do|chon cai nay)\b/.test(
        normV16,
      ))

  if (isUnselectedStep1Consultation) {
    handled = false
  } else switch (detection.intent) {
    case 'CONTEXT_STATEMENT': {
      // Never mutate! Read real form state and inspect what is filled vs missing.
      runTool('get_form_state')
      const nextMissingRes = runTool('find_next_missing_field')
      const nextMissing = (nextMissingRes.data?.nextMissingField as string | null) ?? null
      const purposeFilled = Boolean(currentForm.flightPurpose)
      const purposeLabel = serviceCatalog.flightPurposes.find(
        (fp) => fp.code === currentForm.flightPurpose,
      )?.labelVi

      if (detection.targetField === 'flightPurpose') {
        if (purposeFilled && purposeLabel) {
          const g = buildNextGuidance(
            currentForm,
            currentStep,
            envInput.services,
            preferredTimes,
            checklistValid,
            `Mình thấy bạn đã chọn mục đích chuyến bay là "${purposeLabel}" rồi.`,
            nextMissing ?? undefined,
          )
          reply = g.reply
          nextActiveField = g.nextActiveField
          nextQuestion = g.nextQuestion
        } else {
          runTool('get_flight_purposes')
          reply = `Mình kiểm tra thấy mục đích chuyến bay trên biểu mẫu vẫn chưa được chọn. Bạn muốn chọn mục đích nào trong các lựa chọn: ${formatFlightPurposeList()}?`
          nextActiveField = 'flightPurpose'
          nextQuestion = 'Bạn muốn chọn mục đích chuyến bay nào ạ?'
        }
      } else {
        const g = buildNextGuidance(
          currentForm,
          currentStep,
          envInput.services,
          preferredTimes,
          checklistValid,
          'Mình đã kiểm tra trạng thái biểu mẫu hiện tại của bạn rồi.',
          nextMissing ?? undefined,
        )
        reply = g.reply
        nextActiveField = g.nextActiveField
        nextQuestion = g.nextQuestion
      }
      break
    }

    case 'LIST_FLIGHT_PURPOSES': {
      runTool('get_flight_purposes')
      reply = `Hiện hệ thống có ${serviceCatalog.flightPurposes.length} mục đích chuyến bay: ${formatFlightPurposeList()}. Bạn muốn chọn mục nào ạ?`
      nextActiveField = 'flightPurpose'
      nextQuestion = 'Bạn muốn chọn mục đích chuyến bay nào ạ?'
      break
    }

    case 'SELECT_FLIGHT_PURPOSE': {
      const fp = detection.entities.flightPurpose
      extractedValue = fp
      if (!fp || detection.clarificationRequired) {
        runTool('get_flight_purposes')
        reply = `Bạn muốn chọn mục đích chuyến bay nào ạ? Hiện có: ${formatFlightPurposeList()}.`
        nextActiveField = 'flightPurpose'
        nextQuestion = 'Bạn muốn chọn mục đích chuyến bay nào ạ?'
      } else {
        expectedStateChange.flightPurpose = fp
        const res = runTool('select_flight_purpose', { purpose: fp })
        if (res.ok) {
          const label = (res.data?.labelVi as string) || fp
          lastSuccessfulAction = {
            tool: 'select_flight_purpose',
            targetField: 'flightPurpose',
            value: fp,
            timestamp: new Date().toISOString(),
          }
          const g = buildNextGuidance(
            currentForm,
            currentStep,
            envInput.services,
            preferredTimes,
            checklistValid,
            `Đã chọn mục đích chuyến bay: ${label}.`,
          )
          reply = g.reply
          nextActiveField = g.nextActiveField
          nextQuestion = g.nextQuestion
        } else {
          reply = 'Mình chưa cập nhật được mục đích chuyến bay. Bạn chọn lại giúp mình nhé?'
        }
      }
      break
    }

    case 'SELECT_SERVICE': {
      const svcId = detection.entities.serviceId
      extractedValue = svcId
      if (!svcId || detection.clarificationRequired) {
        runTool('get_available_services')
        const names = envInput.services.map((s, i) => `${i + 1}. ${s.name}`).join(', ')
        reply = `Bạn muốn chọn dịch vụ giám sát nào ạ? Hiện có: ${names}.`
        nextActiveField = 'serviceId'
        nextQuestion = 'Bạn muốn chọn dịch vụ giám sát nào ạ?'
      } else {
        expectedStateChange.serviceId = svcId
        const res = runTool('select_service', { serviceId: svcId })
        if (res.ok) {
          const svcName = (res.data?.serviceName as string) || svcId
          lastSuccessfulAction = {
            tool: 'select_service',
            targetField: 'serviceId',
            value: svcId,
            timestamp: new Date().toISOString(),
          }
          const nextAfterService =
            currentStep === 1 && (!currentForm.flightPurpose || currentForm.flightPurpose === 'SURVEY_MONITORING')
              ? 'flightPurpose'
              : undefined
          const g = buildNextGuidance(
            currentForm,
            currentStep,
            envInput.services,
            preferredTimes,
            checklistValid,
            `Đã chọn dịch vụ ${svcName} rồi nè.`,
            nextAfterService,
          )
          reply = g.reply
          nextActiveField = g.nextActiveField
          nextQuestion = g.nextQuestion
        } else {
          reply = 'Mình không tìm thấy dịch vụ phù hợp trong danh sách hiện tại. Bạn chọn lại giúp mình nhé?'
        }
      }
      break
    }

    case 'SET_DESCRIPTION':
    case 'APPEND_DESCRIPTION': {
      const text = detection.entities.descriptionText
      extractedValue = text
      if (!text) {
        reply = 'Bạn muốn ghi nội dung mô tả yêu cầu như thế nào ạ?'
        nextActiveField = 'description'
        nextQuestion = reply
      } else {
        const toolName: MimiToolName =
          detection.intent === 'APPEND_DESCRIPTION' ? 'append_description' : 'fill_description'
        expectedStateChange.description = text
        const res = runTool(toolName, { text })
        if (res.ok) {
          lastSuccessfulAction = {
            tool: toolName,
            targetField: 'description',
            value: res.data?.description ?? text,
            timestamp: new Date().toISOString(),
          }
          // Stay on Step 1 to ask about optional attachments first instead of skipping straight to Step 2!
          const stepPrefix =
            detection.intent === 'APPEND_DESCRIPTION'
              ? 'Đã bổ sung vào mô tả yêu cầu.'
              : 'Đã cập nhật mô tả yêu cầu.'
          const nextHintField =
            currentStep === 1 && (currentForm.attachments?.length ?? 0) === 0
              ? 'attachments'
              : undefined
          const g = buildNextGuidance(
            currentForm,
            currentStep,
            envInput.services,
            preferredTimes,
            checklistValid,
            stepPrefix,
            nextHintField,
          )
          reply = g.reply
          nextActiveField = g.nextActiveField
          nextQuestion = g.nextQuestion
        }
      }
      break
    }

    case 'CLEAR_DESCRIPTION': {
      expectedStateChange.description = ''
      const res = runTool('clear_field', { field: 'description' })
      if (res.ok) {
        reply = 'Đã xóa nội dung mô tả. Bạn muốn nhập lại mô tả mới như thế nào ạ?'
        nextActiveField = 'description'
        nextQuestion = reply
      }
      break
    }

    case 'KEEP_SELECTION': {
      runTool('get_form_state')
      const g = buildNextGuidance(
        currentForm,
        currentStep,
        envInput.services,
        preferredTimes,
        checklistValid,
        'Vâng, mình giữ nguyên lựa chọn hiện tại và không thay đổi gì nhé.',
      )
      reply = g.reply
      nextActiveField = g.nextActiveField
      nextQuestion = g.nextQuestion
      break
    }

    case 'REJECT': {
      runTool('get_form_state')
      const negated = detection.entities.negatedEntities.join(', ')
      reply = negated
        ? `Vâng, mình sẽ không chọn "${negated}" đâu ạ. Bạn muốn chọn phương án nào khác không?`
        : 'Vâng, mình không thực hiện thay đổi đó. Bạn muốn làm gì tiếp theo ạ?'
      awaitingSubmitConfirmation = false
      break
    }

    case 'ASK_INFORMATION': {
      runTool('get_available_services')
      const norm = detection.accentFreeTranscript
      if (/\b(gia|bao nhieu|chi phi)\b/.test(norm)) {
        // "Dịch vụ này" is about the selected service; otherwise list the catalog.
        const current = envInput.services.filter((s) => s.id === envInput.form.serviceId)
        const asked = /\b(dich vu|goi) (nay|do|dang chon|da chon)\b/.test(norm) && current.length ? current : envInput.services
        const priceInfo = asked
          .map((s) =>
            typeof s.basePrice === 'number' && s.basePrice > 0
              ? `${s.name}: từ ${Math.round(s.basePrice).toLocaleString('vi-VN')} ₫`
              : `${s.name}: chưa có mức giá mặc định`,
          )
          .join('; ')
        reply = `Chi phí dự kiến phụ thuộc dịch vụ, diện tích và hạng mục checklist (${priceInfo || 'sẽ tính tự động khi bạn chọn dịch vụ'}). Mình giữ nguyên các lựa chọn hiện tại — bạn có muốn tiếp tục điền yêu cầu không?`
      } else {
        const named = envInput.services.find((s) => {
          const name = s.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
          return norm.includes(name)
        })
        reply = named
          ? `${named.name}${named.description ? `: ${named.description}` : ' là một dịch vụ giám sát drone trong danh mục'}. Bạn muốn chọn dịch vụ này không?`
          : `Hệ thống hỗ trợ ${envInput.services.length} dịch vụ giám sát drone (${envInput.services.map((s) => s.name).join(', ')}) và 7 mục đích chuyến bay theo quy định, đặt lịch trước tối thiểu 7 ngày. Bạn cần MiMi tư vấn thêm mục nào?`
      }
      break
    }

    case 'SKIP_OPTIONAL_FIELD': {
      const target = detection.targetField || syncedContext.activeField
      const meta = uiFieldRegistry.fields.find((f) => f.field === target)
      if (meta && meta.required) {
        reply = `Mục "${meta.labelVi}" là thông tin bắt buộc nên chưa thể bỏ qua ạ. ${NEXT_FIELD_QUESTIONS[target] || ''}`
        nextActiveField = target
      } else {
        let skipPrefix = 'Đã bỏ qua mục không bắt buộc này.'
        if (currentStep < 6) {
          const stepCheck = runTool('validate_current_step', { step: currentStep })
          if (stepCheck.data?.valid) {
            const nav = runTool('go_next_step')
            if (nav.ok) {
              skipPrefix += ` Mình chuyển sang bước ${currentStep} nhé!`
            }
          }
        }
        const g = buildNextGuidance(
          currentForm,
          currentStep,
          envInput.services,
          preferredTimes,
          checklistValid,
          skipPrefix,
        )
        reply = g.reply
        nextActiveField = g.nextActiveField
        nextQuestion = g.nextQuestion
      }
      break
    }

    case 'NEXT_STEP': {
      const check = runTool('validate_current_step', { step: currentStep })
      if (check.data?.valid) {
        const nav = runTool('go_next_step')
        if (nav.ok) {
          const g = buildNextGuidance(
            currentForm,
            currentStep,
            envInput.services,
            preferredTimes,
            checklistValid,
            `Đã chuyển sang bước ${currentStep}.`,
          )
          reply = g.reply
          nextActiveField = g.nextActiveField
          nextQuestion = g.nextQuestion
        }
      } else {
        const missing = (check.data?.missing as string[]) || []
        const first = missing[0] || syncedContext.activeField
        const label = uiFieldRegistry.fields.find((f) => f.field === first)?.labelVi || first
        reply = `Bước ${currentStep} còn thiếu "${label}" nên chưa chuyển bước được. ${NEXT_FIELD_QUESTIONS[first] || ''}`
        nextActiveField = first
      }
      break
    }

    case 'PREVIOUS_STEP': {
      if (detection.targetField === 'flightPurpose') {
        runTool('get_flight_purposes')
        reply = `Đã quay lại phần Mục đích chuyến bay. Bạn muốn chọn mục đích nào trong: ${formatFlightPurposeList()}?`
        nextActiveField = 'flightPurpose'
        nextQuestion = 'Bạn muốn chọn mục đích chuyến bay nào ạ?'
      } else {
        const nav = runTool('go_previous_step')
        if (nav.ok) {
          reply = `Đã quay lại bước ${currentStep}. Bạn muốn chỉnh sửa thông tin nào ạ?`
        }
      }
      break
    }

    case 'CHANGE_SELECTION':
    case 'CORRECTION': {
      if (detection.targetField === 'flightPurpose' && detection.entities.flightPurpose) {
        expectedStateChange.flightPurpose = detection.entities.flightPurpose
        const res = runTool('select_flight_purpose', { purpose: detection.entities.flightPurpose })
        if (res.ok) {
          reply = `Đã sửa mục đích chuyến bay thành ${(res.data?.labelVi as string) || detection.entities.flightPurpose}.`
        }
      } else if (detection.targetField === 'serviceId' && detection.entities.serviceId) {
        expectedStateChange.serviceId = detection.entities.serviceId
        const res = runTool('select_service', { serviceId: detection.entities.serviceId })
        if (res.ok) {
          reply = `Đã đổi dịch vụ sang ${(res.data?.serviceName as string) || detection.entities.serviceId}.`
        }
      } else if (detection.targetField === 'flightPurpose') {
        runTool('get_flight_purposes')
        reply = `Bạn muốn đổi sang mục đích chuyến bay nào ạ? (${formatFlightPurposeList()})`
        nextActiveField = 'flightPurpose'
      } else if (detection.targetField === 'serviceId') {
        runTool('get_available_services')
        reply = `Bạn muốn đổi sang dịch vụ nào ạ? (${envInput.services.map((s) => s.name).join(', ')})`
        nextActiveField = 'serviceId'
      } else {
        reply = 'Bạn muốn thay đổi mục nào trên biểu mẫu ạ?'
      }
      break
    }

    case 'CONFIRM': {
      if (currentStep === 6) {
        if (!syncedContext.awaitingSubmitConfirmation) {
          const rev = runTool('review_request')
          if (rev.data?.readyToSubmit) {
            awaitingSubmitConfirmation = true
            reply = 'Tất cả thông tin yêu cầu đã đầy đủ. Bạn xác nhận gửi yêu cầu này ngay bây giờ nhé?'
          } else {
            const missing = (rev.data?.missingFields as string[]) || []
            reply = `Yêu cầu vẫn còn thiếu: ${missing.join(', ')}. Mình bổ sung trước khi gửi nhé.`
          }
        } else {
          const sub = runTool('confirm_submission')
          if (sub.ok) {
            awaitingSubmitConfirmation = false
            reply = 'Đã xác nhận và gửi yêu cầu giám sát của bạn thành công!'
          } else {
            reply = 'Chưa thể gửi yêu cầu lúc này vì còn thiếu thông tin bắt buộc.'
          }
        }
      } else {
        let confirmPrefix = 'Đã ghi nhận xác nhận của bạn.'
        const stepCheck = runTool('validate_current_step', { step: currentStep })
        if (stepCheck.data?.valid) {
          const nav = runTool('go_next_step')
          if (nav.ok) {
            confirmPrefix = `Đã xác nhận và chuyển sang bước ${currentStep} nhé!`
          }
        }
        const g = buildNextGuidance(
          currentForm,
          currentStep,
          envInput.services,
          preferredTimes,
          checklistValid,
          confirmPrefix,
        )
        reply = g.reply
        nextActiveField = g.nextActiveField
        nextQuestion = g.nextQuestion
      }
      break
    }

    case 'UNKNOWN': {
      if (detection.outOfDomain) {
        reply = 'Mình là trợ lý MiMi chuyên hỗ trợ đặt lịch giám sát drone. Bạn có muốn tiếp tục hoàn thiện yêu cầu giám sát hiện tại không?'
      } else if (detection.entities.ordinalIndex !== null) {
        reply = 'Mình chưa rõ bạn muốn chọn mục số đó ở phần dịch vụ hay mục đích chuyến bay. Bạn nói rõ giúp mình nhé?'
      } else {
        // Let legacy location/contact/schedule handlers handle specialized step 2-5 inputs
        handled = false
      }
      break
    }
  }

  const nextContext: ActiveFieldContextV16 = {
    ...syncActiveFieldContext(
      syncedContext,
      currentForm,
      currentStep,
      envInput.services,
      preferredTimes,
      checklistValid,
      nextActiveField,
    ),
    lastQuestion: nextQuestion,
    recentUtterances: [...syncedContext.recentUtterances.slice(-5), rawTranscript],
    lastSuccessfulAction,
    awaitingSubmitConfirmation,
  }

  const contextualHotwords = buildContextualHotwords({
    currentPage: nextContext.currentPage,
    currentStep,
    activeField: nextContext.activeField,
    dropdownOpen: nextContext.dropdownOpen,
    allowedOptions: nextContext.allowedOptions.map((o) => o.label),
    recentUtterances: nextContext.recentUtterances,
  })

  const routing: StructuredRoutingDecision = {
    originalTranscript: detection.originalTranscript,
    normalizedTranscript: detection.normalizedTranscript,
    intent: detection.intent,
    targetField: detection.targetField,
    extractedValue,
    currentStep,
    activeField: syncedContext.activeField,
    candidateActions,
    forbiddenTools,
    confidence: detection.confidence,
    clarificationRequired: detection.clarificationRequired,
    expectedStateChange,
    activeSkillIds: activeSkills.map((s) => s.id),
  }

  return {
    handled,
    routing,
    detection,
    toolResults,
    nextForm: currentForm,
    nextStep: currentStep,
    nextContext,
    contextualHotwords,
    reply,
    mutated: currentForm !== envInput.form,
  }
}

import { describe, expect, it, vi } from 'vitest'
import { createDefaultForm } from '../../draftStorage'
import { loadMimiSkills, verifyAllSkillsComplete } from '../skillLoader'
import { buildContextualHotwords, ALL_VIETNAMESE_HOTWORDS } from '../contextualHotwords'
import { createInitialActiveFieldContext } from '../activeFieldContextV16'
import { runMimiV16Turn } from '../mimiOrchestratorV16'
import { executeToolV16, REGISTERED_TOOL_NAMES } from '../toolRegistryV16'
import { ContinuousCorrectionPipelineV16 } from '../correctionPipelineV16'

const LIVE_SERVICES = [
  { id: 'svc-construction', name: 'Giám sát công trình', basePrice: 2500000 },
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', basePrice: 3000000 },
  { id: 'svc-area', name: 'Giám sát khu vực', basePrice: 2000000 },
  { id: 'svc-forest', name: 'Giám sát rừng', basePrice: 4000000 },
]

describe('MiMi AI V16 — Skills, Hotwords, 22 Tools, Cross-Field Guard & Hard Negatives', () => {
  it('loads all 12 runtime SKILL.md files with all required sections', () => {
    const verification = verifyAllSkillsComplete()
    expect(verification.count).toBe(12)
    expect(verification.valid).toBe(true)
    expect(verification.missingSections).toEqual([])
    expect(loadMimiSkills().map((s) => s.id)).toContain('tool-routing')
    expect(loadMimiSkills().map((s) => s.id)).toContain('vietnamese-voice-recognition')
  })

  it('registers all 22 runtime tools', () => {
    expect(REGISTERED_TOOL_NAMES).toHaveLength(22)
  })

  it('builds contextual hotwords capped at <= 24 terms and never stuffs full dictionary', () => {
    expect(ALL_VIETNAMESE_HOTWORDS.length).toBeGreaterThan(30)
    const fpHotwords = buildContextualHotwords({
      currentStep: 1,
      activeField: 'flightPurpose',
      dropdownOpen: true,
    })
    expect(fpHotwords.length).toBeLessThanOrEqual(24)
    expect(fpHotwords).toContain('Mục đích chuyến bay')

    const descHotwords = buildContextualHotwords({
      currentStep: 1,
      activeField: 'description',
    })
    expect(descHotwords.length).toBeLessThanOrEqual(10)
    expect(descHotwords).not.toContain('Giám sát khu vực')
  })

  it('CRITICAL BUG FIX: "Tôi mới chọn một mục đích bay." NEVER changes serviceId', () => {
    const form = {
      ...createDefaultForm(),
      serviceId: 'svc-construction',
      flightPurpose: 'CONSTRUCTION_MONITORING' as const,
      description: '',
    }
    const ctx = createInitialActiveFieldContext(form, 1, LIVE_SERVICES)
    const out = runMimiV16Turn('Tôi mới chọn một mục đích bay.', ctx, {
      form,
      currentStep: 1,
      services: LIVE_SERVICES,
    })

    expect(out.handled).toBe(true)
    expect(out.routing.intent).toBe('CONTEXT_STATEMENT')
    expect(out.routing.forbiddenTools).toContain('select_service')
    expect(out.mutated).toBe(false)
    expect(out.nextForm.serviceId).toBe('svc-construction')
    expect(out.nextForm.flightPurpose).toBe('CONSTRUCTION_MONITORING')
    expect(out.nextContext.activeField).toBe('description')
    expect(out.reply).toContain('mô tả')
  })

  it('"Chọn mục đích bay." lists valid flight purposes and forbids select_service', () => {
    const form = { ...createDefaultForm(), serviceId: 'svc-construction', flightPurpose: '' as const }
    const ctx = createInitialActiveFieldContext(form, 1, LIVE_SERVICES)
    const out = runMimiV16Turn('Chọn mục đích bay.', ctx, {
      form,
      currentStep: 1,
      services: LIVE_SERVICES,
    })

    expect(out.routing.intent).toBe('SELECT_FLIGHT_PURPOSE')
    expect(out.routing.targetField).toBe('flightPurpose')
    expect(out.routing.forbiddenTools).toContain('select_service')
    expect(out.routing.clarificationRequired).toBe(true)
    expect(out.mutated).toBe(false)
    expect(out.nextForm.serviceId).toBe('svc-construction')
    expect(out.reply).toContain('Nông nghiệp')
  })

  it('resolves "Cái thứ hai" strictly against active flightPurpose list, NOT 2nd service card', () => {
    const form = { ...createDefaultForm(), serviceId: 'svc-construction', flightPurpose: '' as const }
    const ctx = {
      ...createInitialActiveFieldContext(form, 1, LIVE_SERVICES),
      activeField: 'flightPurpose',
      lastQuestion: 'Bạn muốn chọn mục đích chuyến bay nào?',
    }
    const out = runMimiV16Turn('Cái thứ hai.', ctx, {
      form,
      currentStep: 1,
      services: LIVE_SERVICES,
    })

    expect(out.routing.intent).toBe('SELECT_FLIGHT_PURPOSE')
    expect(out.nextForm.flightPurpose).toBe('AGRICULTURE')
    expect(out.nextForm.serviceId).toBe('svc-construction')
  })

  it('Hard Negative Suite: distinguishes selection, negation, status, question, description, keep, backtrack', () => {
    const baseForm = {
      ...createDefaultForm(),
      serviceId: 'svc-area',
      flightPurpose: 'AREA_MONITORING' as const,
      description: '',
    }
    const ctx = createInitialActiveFieldContext(baseForm, 1, LIVE_SERVICES)

    // 1. Positive selection
    const pos = runMimiV16Turn('Tôi muốn chọn công trình.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(pos.routing.intent).toBe('SELECT_SERVICE')
    expect(pos.nextForm.serviceId).toBe('svc-construction')

    // 2. Negated selection -> ZERO mutation
    const neg = runMimiV16Turn('Tôi không muốn chọn công trình.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(neg.routing.intent).toBe('REJECT')
    expect(neg.mutated).toBe(false)
    expect(neg.nextForm.serviceId).toBe('svc-area')

    // 3. Status statement -> ZERO mutation
    const stmt = runMimiV16Turn('Tôi đã chọn công trình.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(stmt.routing.intent).toBe('CONTEXT_STATEMENT')
    expect(stmt.mutated).toBe(false)
    expect(stmt.nextForm.serviceId).toBe('svc-area')

    // 4. Question "là sao?" -> ZERO mutation
    const q1 = runMimiV16Turn('Chọn công trình là sao?', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(q1.routing.intent).toBe('ASK_INFORMATION')
    expect(q1.mutated).toBe(false)

    // 5. Price question -> ZERO mutation
    const q2 = runMimiV16Turn('Công trình giá bao nhiêu?', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(q2.routing.intent).toBe('ASK_INFORMATION')
    expect(q2.mutated).toBe(false)

    // 6. Keep selection -> ZERO mutation
    const keep = runMimiV16Turn('Đừng đổi công trình nữa.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(keep.routing.intent).toBe('KEEP_SELECTION')
    expect(keep.mutated).toBe(false)

    // 7. Flight purpose mentioning "công trình" -> ONLY mutates flightPurpose, NEVER serviceId
    const fp = runMimiV16Turn('Chọn mục đích bay cho công trình.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(fp.routing.intent).toBe('SELECT_FLIGHT_PURPOSE')
    expect(fp.nextForm.flightPurpose).toBe('CONSTRUCTION_MONITORING')
    expect(fp.nextForm.serviceId).toBe('svc-area')

    // 8. Description mentioning "công trình" -> ONLY mutates description, NEVER serviceId
    const desc = runMimiV16Turn('Mô tả là kiểm tra công trình.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(desc.routing.intent).toBe('SET_DESCRIPTION')
    expect(desc.nextForm.description).toBe('kiểm tra công trình.')
    expect(desc.nextForm.serviceId).toBe('svc-area')

    // 9. Backtrack to flight purpose
    const back = runMimiV16Turn('Quay lại mục đích bay.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(back.routing.intent).toBe('PREVIOUS_STEP')
    expect(back.nextContext.activeField).toBe('flightPurpose')
    expect(back.nextForm.serviceId).toBe('svc-area')

    // 10. Negated backtrack -> ZERO mutation
    const noBack = runMimiV16Turn('Không cần quay lại mục đích bay.', ctx, { form: baseForm, currentStep: 1, services: LIVE_SERVICES })
    expect(noBack.routing.intent).toBe('KEEP_SELECTION')
    expect(noBack.mutated).toBe(false)
  })

  it('blocks unconfirmed submission at Step 6 and requires explicit confirmation', () => {
    const onSubmitOrder = vi.fn()
    const completeForm = {
      ...createDefaultForm(),
      serviceId: 'svc-construction',
      flightPurpose: 'CONSTRUCTION_MONITORING' as const,
      description: 'Giám sát tiến độ tòa nhà A',
      address: 'Quận 9, TP. Hồ Chí Minh',
      locationStatus: 'confirmed' as const,
      siteContactName: 'Nguyễn Văn A',
      siteContactPhone: '0901234567',
      monitoringRelationship: 'OWNER' as const,
      coverageAreaShape: 'POLYGON' as const,
      coverageArea: {
        type: 'Polygon' as const,
        coordinates: [[[106.7, 10.7], [106.71, 10.7], [106.71, 10.71], [106.7, 10.7]]] as [number, number][][],
      },
      preferredDateFrom: '2026-12-20',
      preferredTimeId: 'time-morning',
    }
    const ctx = createInitialActiveFieldContext(completeForm, 6, LIVE_SERVICES)

    // Direct confirm_submission before awaitingSubmitConfirmation MUST be blocked
    const directRes = executeToolV16('confirm_submission', {}, {
      form: completeForm,
      currentStep: 6,
      context: ctx,
      services: LIVE_SERVICES,
      checklistValid: true,
      onSubmitOrder,
    })
    expect(directRes.ok).toBe(false)
    expect(directRes.blockedByGuard).toBe(true)
    expect(onSubmitOrder).not.toHaveBeenCalled()

    // First CONFIRM at Step 6 summarizes and asks for explicit confirmation
    const turn1 = runMimiV16Turn('Xác nhận', ctx, {
      form: completeForm,
      currentStep: 6,
      services: LIVE_SERVICES,
      checklistValid: true,
      onSubmitOrder,
    })
    expect(turn1.nextContext.awaitingSubmitConfirmation).toBe(true)
    expect(onSubmitOrder).not.toHaveBeenCalled()

    // Second explicit CONFIRM executes confirm_submission
    const turn2 = runMimiV16Turn('Đồng ý gửi yêu cầu', turn1.nextContext, {
      form: completeForm,
      currentStep: 6,
      services: LIVE_SERVICES,
      checklistValid: true,
      onSubmitOrder,
    })
    expect(onSubmitOrder).toHaveBeenCalledTimes(1)
    expect(turn2.reply).toContain('thành công')
  })

  it('asks for Step 2 map coverageArea (NEVER Step 4 siteContactName) after advancing Step 1 -> Step 2', () => {
    const formWithAddressOnly = {
      ...createDefaultForm(),
      serviceId: 'svc-area',
      flightPurpose: 'AREA_MONITORING' as const,
      description: '',
      address: 'Đường Nguyễn Đôn Tiết, Bình Trưng Đông, Hồ Chí Minh',
      locationStatus: 'confirmed' as const,
      coverageAreaShape: '' as const,
      coverageArea: null,
    }
    const ctx = createInitialActiveFieldContext(formWithAddressOnly, 1, LIVE_SERVICES)
    // Turn 1: fills description -> asks about optional attachments on Step 1 (does NOT skip attachment prompt!)
    const out1 = runMimiV16Turn('Tôi muốn giám sát từ trên cao.', ctx, {
      form: formWithAddressOnly,
      currentStep: 1,
      services: LIVE_SERVICES,
      checklistValid: true,
    })
    expect(out1.nextStep).toBe(1)
    expect(out1.nextContext.activeField).toBe('attachments')
    expect(out1.reply).toContain('đính kèm')
    expect(out1.reply).not.toContain('người liên hệ')

    // Turn 2: user says "Tiếp theo" -> advances Step 1 -> Step 2 and asks for coverageArea (NEVER Step 4 siteContactName!)
    const out2 = runMimiV16Turn('Tiếp theo.', out1.nextContext, {
      form: out1.nextForm,
      currentStep: 1,
      services: LIVE_SERVICES,
      checklistValid: true,
    })
    expect(out2.nextStep).toBe(2)
    expect(out2.nextContext.activeField).toBe('coverageArea')
    expect(out2.reply).toContain('bản đồ bước 2')
    expect(out2.reply).toContain('khoanh vùng')
    expect(out2.reply).not.toContain('người liên hệ')
  })

  it('respects privacy consent and PII redaction in ContinuousCorrectionPipelineV16', () => {
    const pipeline = new ContinuousCorrectionPipelineV16()
    const denied = pipeline.recordCorrection({
      consentGiven: false,
      transcript: 'Số của tôi là 0909123456',
      predictedIntent: 'SELECT_SERVICE',
      predictedTool: 'select_service',
      currentStep: 1,
      activeField: 'flightPurpose',
    })
    expect(denied).toBeNull()
    expect(pipeline.getPendingQueue()).toHaveLength(0)

    const accepted = pipeline.recordCorrection({
      consentGiven: true,
      transcript: 'Liên hệ 0909123456 test@example.com',
      predictedIntent: 'SELECT_SERVICE',
      predictedTool: 'select_service',
      currentStep: 1,
      activeField: 'flightPurpose',
      correctedIntent: 'CONTEXT_STATEMENT',
      correctedTool: 'get_form_state',
    })
    expect(accepted).not.toBeNull()
    expect(accepted?.transcript).toContain('[REDACTED_PHONE]')
    expect(accepted?.transcript).toContain('[REDACTED_EMAIL]')
  })
})

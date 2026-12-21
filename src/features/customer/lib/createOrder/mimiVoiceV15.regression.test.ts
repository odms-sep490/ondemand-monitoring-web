import { describe, expect, it } from 'vitest'
import { createDefaultForm } from './draftStorage'
import {
  buildWorkflowSlots,
  createProactiveMemory,
  processProactiveTurn,
  type ProactiveSessionMemory,
  type WorkflowRuntimeContext,
} from './proactiveWorkflowEngine'
import type { FormState, Step } from './types'
import { classifyElevenLabsError, MiMiVoiceStateMachine } from '../../../../shared/lib/mimiVoiceV14'

const REAL_SERVICES = [
  { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', isActive: true, defaultPrice: 2700000 },
  { id: 'svc-area', name: 'Giám sát khu vực', isActive: true, defaultPrice: 2500000 },
  { id: 'svc-forest', name: 'Giám sát rừng', isActive: true, defaultPrice: 4000000 },
  { id: 'svc-build', name: 'Giám sát công trình', isActive: true, defaultPrice: 3500000 },
]

const REAL_TIMES = [
  { id: 't-am', name: 'Buổi sáng', startTime: '07:00', endTime: '11:30' },
  { id: 't-pm', name: 'Buổi chiều', startTime: '13:00', endTime: '17:30' },
]

function makeCtx(
  formOverrides: Partial<FormState> = {},
  step: Step = 1,
  memory: ProactiveSessionMemory = createProactiveMemory(true),
  stepValidity: Record<number, boolean> = { 1: false, 2: false, 3: false, 4: false, 5: false, 6: false },
  checklistValid = false,
): WorkflowRuntimeContext {
  const base = createDefaultForm()
  // Start with empty flightPurpose by default when testing Step 1 slot filling
  const form: FormState = {
    ...base,
    flightPurpose: '',
    ...formOverrides,
  }
  return {
    form,
    step,
    services: REAL_SERVICES,
    preferredTimes: REAL_TIMES,
    stepValidity,
    checklistValid,
    memory,
  }
}

describe('MIMI AI V15 — 310 Proactive Conversational Workflow Regression Tests', () => {
  // ── Group 1: 30 cases chào hỏi & bắt đầu workflow ──────────────────────────
  describe('Group 1 (30 cases): Greetings & proactive workflow start', () => {
    const utterances = [
      'Xin chào',
      'Xin chào.',
      'Xin chào MiMi',
      'Chào MiMi nha',
      'Chào bạn',
      'Chào em',
      'Hello',
      'Hello!',
      'Hello MiMi',
      'Hi',
      'Hi MiMi',
      'Hey',
      'Alo',
      'Alo MiMi ơi',
      'MiMi ơi',
      'Mi Mi ơi',
      'Ơi MiMi',
      'Bắt đầu',
      'Giúp tôi tạo đơn',
      'Hỗ trợ tạo đơn',
      'Xin chào bạn',
      'Chào',
      'Chào nha',
      'Chào nhé',
      'Alo nha',
      'Hi bạn',
      'Hello bạn',
      'Chào em ơi',
      'MiMi ơi!',
      'Xin chào!',
    ]
    it.each(utterances)('greets & proactively asks first missing field for "%s"', (u) => {
      const res = processProactiveTurn(u, makeCtx())
      expect(res.intent).toBe('GREETING')
      expect(res.conversationState).toBe('ASKING_FIELD')
      expect(res.nextQuestionFieldId).toBe('serviceId')
      expect(res.nextForm.serviceId).toBe('')
      expect(res.validationPassed).toBe(true)
      expect(res.needsLlmFallback).toBeFalsy()
      expect(res.reply).not.toContain('đang bận')
    })
  })

  // ── Group 2: 40 cases lựa chọn dịch vụ ─────────────────────────────────────
  describe('Group 2 (40 cases): Service selection (exact, semantic, positional, price)', () => {
    const cases: Array<[string, string]> = [
      ['Chọn Kiểm tra nhà xưởng', 'svc-factory'],
      ['Tôi muốn kiểm tra nhà xưởng', 'svc-factory'],
      ['Kiểm tra mái tôn nhà xưởng', 'svc-factory'],
      ['Kiểm tra kho bãi nhà máy', 'svc-factory'],
      ['Chon kiem tra nha xuong', 'svc-factory'],
      ['Kiểm tra nhà sưởng giúp mình', 'svc-factory'],
      ['Chọn gói đầu tiên', 'svc-factory'],
      ['Cái đầu tiên đi', 'svc-factory'],
      ['Chọn số 1', 'svc-factory'],
      ['Chọn bên trái trên', 'svc-factory'],
      ['Chọn Giám sát khu vực', 'svc-area'],
      ['Tôi muốn giám sát khu vực', 'svc-area'],
      ['Quan sát tổng thể khu đất', 'svc-area'],
      ['Theo dõi toàn khu mặt bằng', 'svc-area'],
      ['Giam sat khu vuc', 'svc-area'],
      ['Chọn cái thứ hai', 'svc-area'],
      ['Gói thứ hai nha', 'svc-area'],
      ['Chọn số 2 đi', 'svc-area'],
      ['Lấy gói tiết kiệm nhất', 'svc-area'],
      ['Chọn Giám sát rừng', 'svc-forest'],
      ['Tôi muốn giám sát rừng', 'svc-forest'],
      ['Theo dõi thảm thực vật lâm nghiệp', 'svc-forest'],
      ['Kiểm tra nguy cơ cháy rừng', 'svc-forest'],
      ['Giam sat rung', 'svc-forest'],
      ['Chọn cái thứ ba', 'svc-forest'],
      ['Gói thứ 3 nha', 'svc-forest'],
      ['Chọn số 3', 'svc-forest'],
      ['Quan sát cây rừng giúp mình', 'svc-forest'],
      ['Dịch vụ giám sát rừng đi em', 'svc-forest'],
      ['Chọn Giám sát công trình', 'svc-build'],
      ['Tôi muốn kiểm tra tiến độ xây dựng', 'svc-build'],
      ['Theo dõi tiến độ thi công dự án', 'svc-build'],
      ['Giám sát công trình xây dựng', 'svc-build'],
      ['Giam sat cong trinh', 'svc-build'],
      ['Chọn cái thứ tư', 'svc-build'],
      ['Gói thứ 4 nha', 'svc-build'],
      ['Chọn cái cuối đi', 'svc-build'],
      ['Chọn số 4 nha', 'svc-build'],
      ['Mình cần bay giám sát dự án xây dựng', 'svc-build'],
    ]
    it.each(cases)('selects %s -> %s and asks flightPurpose next', (u, expectedId) => {
      const res = processProactiveTurn(u, makeCtx())
      expect(res.nextForm.serviceId).toBe(expectedId)
      expect(res.extractedSlots.serviceId).toBe(expectedId)
      expect(res.uiActions.some((a) => a.fieldId === 'serviceId' && a.verified)).toBe(true)
      expect(res.nextQuestionFieldId).toBe('flightPurpose')
      expect(res.validationPassed).toBe(true)
    })
  })

  // ── Group 3: 30 cases mục đích chuyến bay ──────────────────────────────────
  describe('Group 3 (30 cases): Flight purpose selection & invalid option guard', () => {
    const validPurposes: Array<[string, string]> = [
      ['Theo dõi tiến độ thi công', 'CONSTRUCTION_MONITORING'],
      ['Giám sát thi công xây dựng', 'CONSTRUCTION_MONITORING'],
      ['Mục đích giám sát công trình', 'CONSTRUCTION_MONITORING'],
      ['Kiểm tra tiến độ xây dựng', 'CONSTRUCTION_MONITORING'],
      ['Phục vụ theo dõi thi công', 'CONSTRUCTION_MONITORING'],
      ['Kiểm tra nhà xưởng', 'INDUSTRIAL_INSPECTION'],
      ['Kiểm tra mái tôn cơ sở sản xuất', 'INDUSTRIAL_INSPECTION'],
      ['Kiểm tra công nghiệp', 'INDUSTRIAL_INSPECTION'],
      ['Kiểm tra nhà máy', 'INDUSTRIAL_INSPECTION'],
      ['Phục vụ kiểm tra xưởng', 'INDUSTRIAL_INSPECTION'],
      ['Khảo sát và đo đạc', 'SURVEY_MONITORING'],
      ['Đo đạc bản đồ địa hình', 'SURVEY_MONITORING'],
      ['Mục đích khảo sát', 'SURVEY_MONITORING'],
      ['Khảo sát hiện trạng đo đạc', 'SURVEY_MONITORING'],
      ['Do dac khao sat', 'SURVEY_MONITORING'],
      ['Giám sát khu vực', 'AREA_MONITORING'],
      ['Quan sát tổng thể toàn khu', 'AREA_MONITORING'],
      ['Kiểm tra hiện trạng khu vực', 'AREA_MONITORING'],
      ['Mục đích giám sát khu vực', 'AREA_MONITORING'],
      ['Giam sat khu vuc', 'AREA_MONITORING'],
      ['Giám sát rừng', 'FOREST_MONITORING'],
      ['Bảo vệ rừng và thảm thực vật', 'FOREST_MONITORING'],
      ['Lâm nghiệp theo dõi rừng', 'FOREST_MONITORING'],
      ['Nông nghiệp', 'AGRICULTURE'],
      ['Khảo sát vườn cây trồng nông nghiệp', 'AGRICULTURE'],
      ['Mục đích khác', 'OTHER'],
    ]
    it.each(validPurposes)('sets flightPurpose for "%s" -> %s', (u, expected) => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'flightPurpose'
      const res = processProactiveTurn(u, makeCtx({ serviceId: 'svc-build', flightPurpose: '' }, 1, mem))
      expect(res.nextForm.flightPurpose).toBe(expected)
      expect(res.uiActions.some((a) => a.fieldId === 'flightPurpose' && a.verified)).toBe(true)
      expect(res.validationPassed).toBe(true)
    })

    const invalidPurposes = [
      'Đi quay đám cưới',
      'Chụp ảnh sinh nhật bạn bè',
      'Quay MV ca nhạc ngoài trời',
      'Giao hàng đồ ăn nhanh',
    ]
    it.each(invalidPurposes)('rejects non-existent option "%s" without inventing fake option', (u) => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'flightPurpose'
      const res = processProactiveTurn(u, makeCtx({ serviceId: 'svc-build', flightPurpose: '' }, 1, mem))
      expect(res.nextForm.flightPurpose).toBe('')
      expect(res.conversationState).toBe('ASKING_CLARIFICATION')
      expect(res.validationPassed).toBe(false)
    })
  })

  // ── Group 4: 30 cases mô tả yêu cầu ────────────────────────────────────────
  describe('Group 4 (30 cases): Description filling (direct, contextual, append)', () => {
    const descriptions = Array.from({ length: 25 }, (_, i) =>
      `Tôi muốn quay toàn bộ công trình khu ${i + 1}, kiểm tra tiến độ xây dựng và chụp ảnh từ trên cao`,
    )
    it.each(descriptions)('fills description directly into form (%#)', (desc) => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'description'
      const res = processProactiveTurn(
        desc,
        makeCtx({ serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING', description: '' }, 1, mem),
      )
      expect(res.nextForm.description.length).toBeGreaterThan(10)
      expect(res.uiActions.some((a) => a.fieldId === 'description' && a.verified)).toBe(true)
      expect(res.nextQuestionFieldId).toBe('areaFiles')
    })

    const appends = [
      'Thêm chụp kỹ góc tây bắc khu mái nhà',
      'Bổ sung quay video toàn cảnh cổng chính',
      'Thêm kiểm tra hệ thống thoát nước mái',
      'Bổ sung chụp chi tiết bãi tập kết vật liệu',
      'Thêm kiểm tra hàng rào xung quanh khu vực',
    ]
    it.each(appends)('appends description cleanly for "%s"', (u) => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'description'
      const res = processProactiveTurn(
        u,
        makeCtx(
          { serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING', description: 'Quay toàn bộ công trình' },
          1,
          mem,
        ),
      )
      expect(res.nextForm.description).toContain('Quay toàn bộ công trình')
      expect(res.nextForm.description.length).toBeGreaterThan('Quay toàn bộ công trình'.length)
    })
  })

  // ── Group 5: 30 cases cung cấp nhiều field cùng lúc ────────────────────────
  describe('Group 5 (30 cases): Multi-field extraction from one utterance', () => {
    const multiCases = Array.from({ length: 30 }, (_, i) => ({
      utterance: `Tôi muốn giám sát công trình để theo dõi tiến độ, quay toàn bộ khu vực ${i + 1} và chụp ảnh mái nhà, không cần đính kèm gì hết`,
    }))
    it.each(multiCases)('extracts service + purpose + description + skip attachments & advances (%#)', ({ utterance }) => {
      const res = processProactiveTurn(utterance, makeCtx())
      expect(res.nextForm.serviceId).toBe('svc-build')
      expect(res.nextForm.flightPurpose).toBe('CONSTRUCTION_MONITORING')
      expect(res.nextForm.description.length).toBeGreaterThan(10)
      expect(res.extractedSlots.areaFiles).toBe('SKIPPED')
      expect(res.nextStep).toBe(2)
      expect(res.conversationState).toBe('ADVANCING_STEP')
      expect(res.nextQuestionFieldId).toBe('location')
    })
  })

  // ── Group 6: 30 cases đổi ý & quay lại ─────────────────────────────────────
  describe('Group 6 (30 cases): Correction & backtracking preserving valid fields', () => {
    const corrections: Array<[string, string]> = [
      ['Thôi, tôi không muốn giám sát công trình nữa, đổi sang kiểm tra nhà xưởng đi', 'svc-factory'],
      ['Đổi sang giám sát khu vực giúp mình', 'svc-area'],
      ['Không chọn công trình nữa, chọn giám sát rừng', 'svc-forest'],
      ['Thôi đổi lại kiểm tra nhà xưởng nha', 'svc-factory'],
      ['Chọn lại cái lúc nãy đi', 'svc-factory'],
      ['Đổi sang gói đầu tiên đi em', 'svc-factory'],
      ['Đổi sang gói thứ hai nha', 'svc-area'],
      ['Đổi sang gói thứ ba đi', 'svc-forest'],
      ['Thôi lấy kiểm tra nhà xưởng đi', 'svc-factory'],
      ['Đổi dịch vụ sang giám sát khu vực', 'svc-area'],
      ['Bỏ công trình, lấy kiểm tra nhà xưởng', 'svc-factory'],
      ['Không lấy công trình nữa, lấy giám sát rừng', 'svc-forest'],
      ['Thôi đổi qua giám sát khu vực', 'svc-area'],
      ['Chuyển sang gói kiểm tra nhà xưởng giúp tôi', 'svc-factory'],
    ]
    it.each(corrections)('changes service without wiping existing description: "%s"', (u, expected) => {
      const mem = createProactiveMemory(true)
      mem.previousServiceId = 'svc-factory'
      const res = processProactiveTurn(
        u,
        makeCtx(
          {
            serviceId: 'svc-build',
            flightPurpose: 'CONSTRUCTION_MONITORING',
            description: 'Giữ nguyên mô tả cũ',
          },
          2,
          mem,
        ),
      )
      expect(res.nextForm.serviceId).toBe(expected)
      expect(res.nextForm.description).toBe('Giữ nguyên mô tả cũ')
      expect(res.nextStep).toBe(1)
    })

    const backCommands = [
      'Quay lại bước trước',
      'Lùi lại một bước',
      'Về bước trước đi',
      'Quay lại đi MiMi',
      'Quay lại giúp mình',
      'Lùi lại bước trước nha',
      'Về bước trước giúp em',
      'Quay lại bước trước nhé',
      'Quay lại',
      'Lùi lại đi',
      'Quay lại bước 1 đi',
      'Về bước trước luôn',
      'Quay lại chút',
      'Lùi lại chút nha',
      'Quay lại bước trước luôn em',
    ]
    it.each(backCommands)('steps back from step 2 -> 1 preserving form for "%s"', (u) => {
      const res = processProactiveTurn(
        u,
        makeCtx({ serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING', description: 'Mô tả đã nhập' }, 2),
      )
      expect(res.nextStep).toBe(1)
      expect(res.nextForm.serviceId).toBe('svc-build')
      expect(res.nextForm.description).toBe('Mô tả đã nhập')
    })
  })

  // ── Group 7: 20 cases bỏ qua field tùy chọn ────────────────────────────────
  describe('Group 7 (20 cases): Skipping optional attachments without blocking workflow', () => {
    const skips = [
      'Không cần đính kèm',
      'Bỏ qua tệp đính kèm',
      'Không có tệp nào hết',
      'Không gửi kèm gì đâu',
      'Khỏi đính kèm nha',
      'Không cần gửi kèm ảnh',
      'Không có ảnh đâu',
      'Không cần gì hết',
      'Không',
      'Không có',
      'Không cần',
      'Bỏ qua',
      'Khỏi',
      'Thôi bỏ qua',
      'Tiếp tục đi không cần đính kèm',
      'Không cần tài liệu kèm theo',
      'Bỏ qua phần đính kèm nha',
      'Khỏi gửi bản vẽ',
      'Không có tệp đính kèm',
      'Bỏ qua tệp này đi',
    ]
    it.each(skips)('skips optional areaFiles & advances Step 1 -> 2 for "%s"', (u) => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'areaFiles'
      const res = processProactiveTurn(
        u,
        makeCtx(
          {
            serviceId: 'svc-factory',
            flightPurpose: 'INDUSTRIAL_INSPECTION',
            description: 'Kiểm tra mái xưởng khu A',
          },
          1,
          mem,
        ),
      )
      expect(mem.skippedFields.has('areaFiles')).toBe(true)
      expect(res.nextStep).toBe(2)
      expect(res.validationPassed).toBe(true)
    })
  })

  // ── Group 8: 20 cases câu nói mơ hồ ────────────────────────────────────────
  describe('Group 8 (20 cases): Ambiguous utterances ask clarification without guessing', () => {
    const ambiguous = [
      'Đổi sang cái khác đi',
      'Chọn cái khác giúp mình',
      'Tôi không biết chọn dịch vụ nào',
      'Nên chọn dịch vụ nào bây giờ',
      'Tư vấn giúp mình đi',
      'Gói nào phù hợp nhất vậy',
      'Bạn chọn giúp tôi đi',
      'Đề xuất dịch vụ giúp mình nha',
      'Hmm sao ta',
      'Ờ để xem đã',
      'Cái kia kìa',
      'Lấy cái kia đi',
      'Chọn sao cho hợp lý',
      'Mình phân vân quá',
      'Chưa biết chọn cái nào',
      'Gợi ý giúp mình với',
      'Để mình suy nghĩ chút',
      'Cái nào cũng được hay sao',
      'Nên làm sao đây',
      'Mình chưa rõ lắm',
    ]
    it.each(ambiguous)('asks clarification without mutating serviceId for "%s"', (u) => {
      const res = processProactiveTurn(u, makeCtx())
      expect(res.nextForm.serviceId).toBe('')
      expect(res.conversationState).toBe('ASKING_CLARIFICATION')
      expect(res.reply.length).toBeGreaterThan(15)
    })
  })

  // ── Group 9: 20 cases hỏi ngoài luồng ──────────────────────────────────────
  describe('Group 9 (20 cases): Off-topic questions answered & resume pending field', () => {
    it.each([
      ['Chọn gói rẻ nhất', '', 1],
      ['Đổi sang cái rẻ nhất đi', 'svc-build', 2],
    ] as const)('requests confirmation before changing service for "%s"', (command, serviceId, step) => {
      const ctx = makeCtx({ serviceId, description: 'Giữ nguyên mô tả cũ' }, step)
      const proposal = processProactiveTurn(command, ctx)
      expect(proposal.intent).toBe('CONSULTATION')
      expect(proposal.nextForm.serviceId).toBe(serviceId)
      expect(ctx.memory.recommendedServiceId).toBe('svc-area')
      const confirmed = processProactiveTurn('Ok chọn luôn', { ...ctx, form: proposal.nextForm })
      expect(confirmed.nextForm.serviceId).toBe('svc-area')
      expect(confirmed.nextForm.description).toBe('Giữ nguyên mô tả cũ')
    })

    it('keeps an existing selection when the user only acknowledges a price', () => {
      const ctx = makeCtx({ serviceId: 'svc-build' }, 2)
      processProactiveTurn('Gói nào rẻ nhất?', ctx)
      expect(processProactiveTurn('Ok', ctx).nextForm.serviceId).toBe('svc-build')
      expect(processProactiveTurn('Ok chọn luôn', ctx).nextForm.serviceId).toBe('svc-build')
    })

    it('does not recommend an unpriced service as the cheapest', () => {
      const ctx = makeCtx()
      ctx.memory.recommendedServiceId = 'svc-factory'
      const result = processProactiveTurn('Gói nào rẻ nhất?', {
        ...ctx, services: REAL_SERVICES.map(s => ({ ...s, defaultPrice: 0 })),
      })
      expect(result.nextForm.serviceId).toBe('')
      expect(ctx.memory.recommendedServiceId).toBeNull()
      expect(result.reply).toContain('chưa có giá')
    })

    it.each([
      'Hai dịch vụ khác nhau chỗ nào?',
      'So sánh các dịch vụ giúp mình',
      'Khác nhau chỗ nào giữa nhà xưởng và công trình?',
    ])('compares services without modifying the current selection for "%s"', (question) => {
      const result = processProactiveTurn(question, makeCtx({ serviceId: 'svc-factory' }))
      expect(result.intent).toBe('CONSULTATION')
      expect(result.nextForm.serviceId).toBe('svc-factory')
      expect(result.nextQuestionFieldId).toBe('flightPurpose')
      expect(result.reply).toContain('Kiểm tra nhà xưởng')
      expect(result.reply).toContain('Giám sát công trình')
    })

    const offTopics = [
      'Giá bao nhiêu?',
      'Chi phí gói nhà xưởng bao nhiêu?',
      'Gói giám sát công trình giá bao nhiêu?',
      'Gói giám sát rừng chi phí sao?',
      'Gói giám sát khu vực giá bao nhiêu?',
      'Có quay video không?',
      'Dịch vụ này có quay video không?',
      'Tôi có thể sửa yêu cầu không?',
      'Sau này có thể sửa yêu cầu không?',
      'Drone hoạt động như thế nào?',
      'Quy trình drone hoạt động như thế nào?',
      'Dịch vụ này gồm những gì?',
      'Gói kiểm tra nhà xưởng gồm những gì?',
      'Chi phí dự kiến là bao nhiêu?',
      'Giá các gói hiện tại bao nhiêu?',
      'Có hỗ trợ quay video không em?',
      'Mình có thể sửa yêu cầu sau khi nhập không?',
    ]
    it.each(offTopics)('answers "%s" from real data and keeps pending field active', (u) => {
      const res = processProactiveTurn(u, makeCtx({ serviceId: 'svc-factory', flightPurpose: '' }, 1))
      expect(res.intent).toBe('OFF_TOPIC_QA')
      expect(res.nextForm.serviceId).toBe('svc-factory')
      expect(res.nextQuestionFieldId).toBe('flightPurpose')
      expect(res.reply).toContain('Quay lại')
    })
  })

  // ── Group 10: 20 cases chuyển bước tự động & chặn khi thiếu ────────────────
  describe('Group 10 (20 cases): Automatic step progression & validation gating', () => {
    const advancePhrases = [
      'Tiếp tục đi',
      'Qua bước tiếp theo',
      'Bước tiếp theo',
      'Sang bước sau',
      'Next',
      'Đi tiếp nha',
      'Tiếp tục',
      'Qua bước sau đi',
      'Sang bước tiếp theo',
      'Đi tiếp đi em',
    ]
    it.each(advancePhrases)('advances Step 1 -> 2 when required fields valid: "%s"', (u) => {
      const res = processProactiveTurn(
        u,
        makeCtx({ serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING' }, 1),
      )
      expect(res.nextStep).toBe(2)
      expect(res.validationPassed).toBe(true)
    })

    it.each(advancePhrases)('blocks Step 1 -> 2 when flightPurpose is missing: "%s"', (u) => {
      const res = processProactiveTurn(u, makeCtx({ serviceId: 'svc-build', flightPurpose: '' }, 1))
      expect(res.nextStep).toBe(1)
      expect(res.validationPassed).toBe(false)
      expect(res.nextQuestionFieldId).toBe('flightPurpose')
    })
  })

  // ── Group 11: 20 cases lỗi LLM, STT, TTS & network ─────────────────────────
  describe('Group 11 (20 cases): LLM/STT/TTS/network errors & state recovery', () => {
    const errors: Array<[string, string, boolean]> = [
      ['ElevenLabs (401 detected_unusual_activity)', 'UNUSUAL_ACTIVITY', false],
      ['401 Unauthorized', 'INVALID_API_KEY', false],
      ['403 Forbidden', 'PERMISSION_DENIED', false],
      ['404 voice_not_found', 'INVALID_VOICE_ID', false],
      ['402 quota_exceeded', 'QUOTA_EXCEEDED', false],
      ['429 rate_limit', 'RATE_LIMITED', false],
      ['timeout 20s', 'TIMEOUT', true],
      ['Failed to fetch', 'NETWORK_DISCONNECTED', true],
      ['ElevenLabs trả về dữ liệu âm thanh rỗng', 'EMPTY_AUDIO', true],
      ['audio decode failed', 'AUDIO_DECODE_ERROR', false],
    ]
    it.each(errors)('classifies error "%s" -> %s (retryable=%s)', (msg, code, retryable) => {
      const info = classifyElevenLabsError(new Error(msg))
      expect(info.code).toBe(code)
      expect(info.retryable).toBe(retryable)
    })

    it.each(Array.from({ length: 10 }, (_, i) => i + 1))(
      'state machine recovers cleanly from ERROR #%i without getting stuck',
      () => {
        const sm = new MiMiVoiceStateMachine()
        sm.transition('ERROR', 'TTS error')
        expect(sm.getState()).toBe('ERROR')
        sm.recoverToListening()
        expect(sm.getState()).toBe('LISTENING')
        sm.resetToIdle()
        expect(sm.getState()).toBe('IDLE')
      },
    )
  })

  // ── Group 12: 10 cases xác nhận & gửi yêu cầu cuối cùng ────────────────────
  describe('Group 12 (10 cases): Final review & explicit confirmation gating', () => {
    const confirmCmds = [
      'Xác nhận gửi đơn',
      'Gửi yêu cầu ngay',
      'Chốt đơn',
      'Đặt đơn ngay',
      'Đồng ý gửi đơn',
    ]
    it.each(confirmCmds)('opens final confirmation modal ONLY when all steps valid: "%s"', (u) => {
      const res = processProactiveTurn(
        u,
        makeCtx(
          { serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING', termsAccepted: true },
          6,
          createProactiveMemory(true),
          { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true },
          true,
        ),
      )
      expect(res.openFinalConfirmModal).toBe(true)
      expect(res.conversationState).toBe('WAITING_FINAL_CONFIRMATION')
      expect(res.validationPassed).toBe(true)
    })

    it.each(confirmCmds)('blocks premature submit when steps incomplete: "%s"', (u) => {
      const res = processProactiveTurn(
        u,
        makeCtx(
          { serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING' },
          6,
          createProactiveMemory(true),
          { 1: true, 2: false, 3: false, 4: false, 5: false, 6: false },
          false,
        ),
      )
      expect(res.openFinalConfirmModal).toBeFalsy()
      expect(res.nextStep).toBe(2)
      expect(res.validationPassed).toBe(false)
    })
  })

  // ── Group 13: 10 full multi-turn E2E workflow & Step 4/5/6 slot tests ──────
  describe('Group 13 (10 cases): End-to-end multi-turn workflow & Step 4/5/6 slots', () => {
    it('completes Step 1 conversationally across 4 proactive turns and auto-advances to Step 2', () => {
      const mem = createProactiveMemory(true)
      let form: FormState = { ...createDefaultForm(), flightPurpose: '' }
      let step: Step = 1

      const t1 = processProactiveTurn('Xin chào MiMi', makeCtx(form, step, mem))
      expect(t1.nextQuestionFieldId).toBe('serviceId')

      const t2 = processProactiveTurn('Tôi muốn kiểm tra tiến độ xây dựng', makeCtx(form, step, mem))
      form = t2.nextForm
      step = t2.nextStep
      expect(form.serviceId).toBe('svc-build')
      expect(t2.nextQuestionFieldId).toBe('flightPurpose')

      const t3 = processProactiveTurn('Theo dõi tiến độ thi công', makeCtx(form, step, mem))
      form = t3.nextForm
      step = t3.nextStep
      expect(form.flightPurpose).toBe('CONSTRUCTION_MONITORING')
      expect(t3.nextQuestionFieldId).toBe('description')

      const t4 = processProactiveTurn('Quay toàn bộ công trình và chụp ảnh từ trên cao', makeCtx(form, step, mem))
      form = t4.nextForm
      step = t4.nextStep
      expect(form.description).toContain('Quay toàn bộ công trình')
      expect(t4.nextQuestionFieldId).toBe('areaFiles')

      const t5 = processProactiveTurn('Không cần đính kèm đâu', makeCtx(form, step, mem))
      expect(t5.nextStep).toBe(2)
      expect(t5.nextQuestionFieldId).toBe('location')
    })

    it('synchronizes immediately with manual user edits on UI without re-asking filled fields', () => {
      const slots = buildWorkflowSlots(
        makeCtx({ serviceId: 'svc-factory', flightPurpose: 'INDUSTRIAL_INSPECTION', description: 'User typed manually' }),
      )
      expect(slots.find((s) => s.fieldId === 'serviceId')?.completionStatus).toBe('completed')
      expect(slots.find((s) => s.fieldId === 'flightPurpose')?.completionStatus).toBe('completed')
      expect(slots.find((s) => s.fieldId === 'description')?.completionStatus).toBe('completed')
    })

    it('extracts Step 4 contact name + phone + relationship in a single utterance', () => {
      const res = processProactiveTurn(
        'Tên liên hệ Nguyễn Văn An số điện thoại 0912345678 tôi là chủ sở hữu',
        makeCtx({ serviceId: 'svc-build', flightPurpose: 'CONSTRUCTION_MONITORING' }, 4),
      )
      expect(res.nextForm.siteContactName).toContain('Nguyễn Văn An')
      expect(res.nextForm.siteContactPhone).toBe('0912345678')
      expect(res.nextForm.monitoringRelationship).toBe('OWNER')
    })

    it('confirms Step 4 monitoring authorization checkbox when asked', () => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'monitoringAuthorizationConfirmed'
      const res = processProactiveTurn('Đồng ý xác nhận', makeCtx({}, 4, mem))
      expect(res.nextForm.monitoringAuthorizationConfirmed).toBe(true)
    })

    it('selects Step 5 preferred time from backend catalog', () => {
      const res = processProactiveTurn('Chọn khung giờ buổi sáng nha', makeCtx({}, 5))
      expect(res.nextForm.preferredTimeId).toBe('t-am')
    })

    it('accepts Step 6 terms checkbox when asked', () => {
      const mem = createProactiveMemory(true)
      mem.lastAskedFieldId = 'termsAccepted'
      const res = processProactiveTurn('Đồng ý điều khoản', makeCtx({}, 6, mem))
      expect(res.nextForm.termsAccepted).toBe(true)
    })

    it('triggers upload dialog when user wants to attach a file', () => {
      const res = processProactiveTurn('Mình muốn tải tệp bản vẽ lên', makeCtx({ serviceId: 'svc-build' }, 1))
      expect(res.openUploadDialog).toBe(true)
      expect(res.intent).toBe('OPEN_UPLOAD')
    })

    it('pauses cleanly when user asks MiMi to stop', () => {
      const res = processProactiveTurn('Tạm dừng', makeCtx())
      expect(res.conversationState).toBe('PAUSED')
      expect(res.intent).toBe('PAUSE')
    })

    it('varies question phrasing on repeat asks to prevent robotic loops', () => {
      const mem = createProactiveMemory(true)
      const r1 = processProactiveTurn('Xin chào', makeCtx({}, 1, mem))
      const r2 = processProactiveTurn('Chào bạn', makeCtx({}, 1, mem))
      expect(r1.reply).not.toBe(r2.reply)
    })

    it('computes accurate live form progress percentage', () => {
      const rEmpty = processProactiveTurn('Xin chào', makeCtx())
      const rFilled = processProactiveTurn(
        'Xin chào',
        makeCtx({
          serviceId: 'svc-build',
          flightPurpose: 'CONSTRUCTION_MONITORING',
          siteContactName: 'An',
          siteContactPhone: '0912345678',
          accessNotes: 'Gọi bảo vệ cổng 1',
          monitoringRelationship: 'OWNER',
          monitoringAuthorizationConfirmed: true,
        }),
      )
      expect(rFilled.progressPercent).toBeGreaterThan(rEmpty.progressPercent)
    })

    it('advances from Step 2 to Step 4 (step 3 was merged into step 2) on "Xong rồi." after manual map selection and never offers final submit early', () => {
      const mem = createProactiveMemory(true)
      const ctx = {
        ...makeCtx(
          {
            serviceId: 'svc-build',
            flightPurpose: 'CONSTRUCTION_MONITORING',
            description: 'Giám sát 4 hướng đi.',
            locationStatus: 'confirmed',
            address: 'Đường Nguyễn Đôn Tiết, Bình Trưng Đông, Hồ Chí Minh',
            coverageAreaShape: 'RECTANGLE',
            coverageArea: { type: 'Polygon', coordinates: [[[106.7, 10.7], [106.8, 10.7], [106.8, 10.8], [106.7, 10.8], [106.7, 10.7]]] },
          },
          2,
          mem,
        ),
        checklistValid: true,
      }
      const res = processProactiveTurn('Xong rồi.', ctx)
      expect(res.nextStep).toBe(4)
      expect(res.uiActions.some((a) => a.actionType === 'ADVANCE_STEP' && a.newValue === 4)).toBe(true)
      expect(res.reply).not.toMatch(/mở bảng chốt đơn|xác nhận gửi đơn|tổng hợp lại yêu cầu/i)
      expect(res.reply).toMatch(/bước 4/i)
    })
  })
})

/**
 * Confidence-Aware Hybrid Fast-Path Router for MiMi AI.
 *
 * Handles ONLY simple, unambiguous, single-intent deterministic commands in < 1 ms
 * (open map, select circle/polygon, go back, undo, uniquely identifiable time slot,
 * review order, clear clearly identified field, submit negation guard).
 *
 * Returns `null` for ANY ambiguous, multi-intent, contextual, consultation, date-parsing,
 * or submit-confirmation utterance so DeepSeek handles it with full intelligence.
 */
import type { FormState, Step } from '../types'
import { preferredTimeLabel, type PreferredTimeCatalogItem } from '../orderActionAgent'
import { previousStep as previousWizardStep } from '../steps'

export type FastPathAction =
  | { kind: 'OPEN_MAP'; reply: string; targetStep: Step }
  | { kind: 'DRAW_SHAPE'; shape: 'CIRCLE' | 'POLYGON' | 'RECTANGLE'; radiusM?: number; reply: string }
  | { kind: 'GO_BACK'; targetStep: Step; reply: string }
  | { kind: 'UNDO'; reply: string }
  | { kind: 'SELECT_TIME_SLOT'; preferredTimeId: string; label: string; reply: string }
  | { kind: 'REVIEW_ORDER'; reply: string }
  | { kind: 'CLEAR_FIELD'; field: keyof FormState; labelVi: string; reply: string }
  | { kind: 'NEGATE_SUBMIT'; reply: string }

export interface FastPathContext {
  form: FormState
  step: Step
  preferredTimes: PreferredTimeCatalogItem[]
  services: Array<{ id: string; name: string }>
}

function normVi(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Strip polite filler prefixes/suffixes without altering semantic content
function stripFillers(n: string): string {
  return n
    .replace(/^(da |mimi oi |ban oi |em oi |cho minh |giup minh |thoi |a |u )+/g, '')
    .replace(/( nha| nhe| ne| a| di| giup minh| voi| luon| ngay| cho minh nghe| cho minh)+$/g, '')
    .trim()
}

// Reject multi-intent, contextual references, questions, or negations (except explicit submit negation)
const COMPLEX_OR_AMBIGUOUS_RE =
  /\b(va |roi |nhung |them |hoac |neu |bao nhieu|tu van|luc nay|cai kia|gan do|con thieu|gui don|xac nhan|tao don)\b/

const GENERAL_NEGATION_RE = /\b(khong|dung|chua|khoan|bo qua)\b/

export function tryHybridFastPath(utterance: string, ctx: FastPathContext): FastPathAction | null {
  const rawNorm = normVi(utterance)
  if (!rawNorm || rawNorm.length > 90) return null

  // 0. Deterministic safety fast-path: explicit submit negation (zero unauthorized submissions, < 1ms)
  if (
    /\b(chua gui don|chua tao don|khoan chua gui|khoan chua tao|dung gui don|khong gui don|chua chot don)\b/.test(
      rawNorm,
    )
  ) {
    return {
      kind: 'NEGATE_SUBMIT',
      reply: 'Dạ, MiMi chưa gửi đơn đâu nha. Bạn cứ kiểm tra hoặc nói phần muốn chỉnh sửa nhé!',
    }
  }

  // Never fast-path general negations, questions, contextual refs, or multi-clause commands
  if (COMPLEX_OR_AMBIGUOUS_RE.test(rawNorm) || GENERAL_NEGATION_RE.test(rawNorm)) {
    return null
  }

  const core = stripFillers(rawNorm)
  if (!core) return null

  // 1. Open map
  if (/^(mo ban do|mo ban do len|xem ban do|hien ban do)$/.test(core)) {
    return {
      kind: 'OPEN_MAP',
      targetStep: 2,
      reply: 'Dạ, MiMi mở bản đồ lên cho bạn rồi nè.',
    }
  }

  // 2. Select Circle (with optional radius)
  const circleMatch = core.match(/^(?:chon|ve|doi sang|chuyen sang) hinh tron(?: ban kinh(?: khoang)? (\d{2,4})(?: m| met)?)?$/)
  if (circleMatch) {
    const radiusM = circleMatch[1] ? Number(circleMatch[1]) : undefined
    return {
      kind: 'DRAW_SHAPE',
      shape: 'CIRCLE',
      radiusM,
      reply: radiusM
        ? `Dạ, MiMi chọn hình tròn bán kính ${radiusM} mét cho bạn rồi nè.`
        : 'Dạ, MiMi chọn hình tròn cho bạn rồi nè.',
    }
  }

  // 3. Select Polygon (with optional "giu nguyen dia diem")
  if (/^(?:chon|ve|doi sang|chuyen sang) (?:hinh )?(?:da giac|polygon)(?: giu nguyen dia diem)?$/.test(core)) {
    return {
      kind: 'DRAW_SHAPE',
      shape: 'POLYGON',
      reply: 'Dạ, MiMi đổi sang hình đa giác cho bạn rồi nè.',
    }
  }

  // 4. Go back one step (only if step > 1)
  if (/^(quay lai|quay ve|quay lai buoc truoc|quay ve buoc truoc|lui lai buoc truoc)$/.test(core)) {
    if (ctx.step <= 1) return null
    const prev = previousWizardStep(ctx.step)
    return {
      kind: 'GO_BACK',
      targetStep: prev,
      reply: `Dạ, MiMi quay lại bước ${prev} cho bạn rồi nè.`,
    }
  }

  // 5. Undo last action
  if (/^(hoan tac|hoan tac thao tac vua roi|quay lai thao tac truoc|khoi phuc thao tac vua roi)$/.test(core)) {
    return {
      kind: 'UNDO',
      reply: 'Dạ, MiMi đã hoàn tác thao tác vừa rồi cho bạn nha.',
    }
  }

  // 6. Uniquely identifiable Morning / Afternoon time slot
  const wantsMorning = /^(?:chon |minh muon giam sat vao |bay vao )?buoi sang$/.test(core)
  const wantsAfternoon = /^(?:chon |minh muon giam sat vao |bay vao )?buoi chieu$/.test(core)
  if (wantsMorning || wantsAfternoon) {
    const keyword = wantsMorning ? 'sang' : 'chieu'
    const matches = ctx.preferredTimes.filter((t) => normVi(preferredTimeLabel(t)).includes(keyword))
    if (matches.length === 1) {
      const slot = matches[0]
      const label = preferredTimeLabel(slot)
      return {
        kind: 'SELECT_TIME_SLOT',
        preferredTimeId: slot.id,
        label,
        reply: `Dạ, MiMi chọn khung giờ ${label} cho bạn rồi nè.`,
      }
    }
    return null
  }

  // 7. Review order (summarizes real current FormState)
  if (/^(doc lai toan bo don|doc lai toan bo thong tin|doc lai don|xem lai thong tin don|tom tat don)$/.test(core)) {
    const svcName = ctx.services.find((s) => s.id === ctx.form.serviceId)?.name
    const timeSlot = ctx.preferredTimes.find((t) => t.id === ctx.form.preferredTimeId)
    const parts: string[] = []
    if (svcName) parts.push(`dịch vụ ${svcName}`)
    if (ctx.form.address) parts.push(`tại ${ctx.form.address}`)
    if (ctx.form.coverageAreaShape) parts.push(`vùng ${ctx.form.coverageAreaShape}`)
    if (ctx.form.preferredDateFrom) parts.push(`ngày ${ctx.form.preferredDateFrom}`)
    if (timeSlot) parts.push(preferredTimeLabel(timeSlot))
    if (ctx.form.description.trim()) parts.push(`mô tả "${ctx.form.description.trim().slice(0, 60)}"`)
    const summary = parts.length
      ? `Dạ, đơn hiện có: ${parts.join(', ')}. Bạn muốn sửa thêm hay xác nhận tạo đơn ạ?`
      : 'Dạ, hiện đơn chưa có thông tin nào được điền. Bạn muốn MiMi hỗ trợ chọn dịch vụ trước nha?'
    return { kind: 'REVIEW_ORDER', reply: summary }
  }

  // 8. Clear a single clearly identified field
  const clearMap: Array<[RegExp, keyof FormState, string]> = [
    [/^xoa (?:phan )?mo ta$/, 'description', 'mô tả'],
    [/^xoa dia chi$/, 'address', 'địa chỉ'],
    [/^xoa so dien thoai$/, 'siteContactPhone', 'số điện thoại'],
    [/^xoa ghi chu$/, 'accessNotes', 'ghi chú'],
  ]
  for (const [re, field, labelVi] of clearMap) {
    if (re.test(core)) {
      return {
        kind: 'CLEAR_FIELD',
        field,
        labelVi,
        reply: `Dạ, MiMi đã xóa phần ${labelVi} cho bạn rồi nha.`,
      }
    }
  }

  return null
}

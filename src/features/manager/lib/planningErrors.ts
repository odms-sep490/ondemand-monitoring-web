import { ApiError } from '../../../shared/api/httpClient'
import { getLanguage } from '../../../shared/i18n'
import { expandedAreaText, isExpandedAreaError } from '../../../shared/lib/expandedArea'
import { managerLibMessages } from './lib.messages'

export function planningBlocker(code: string): string {
  const t = managerLibMessages[getLanguage()].planning
  // The original ApiError and plan.blockers retain codes/IDs for diagnostics.
  // Unknown server text is not copied into the product UI.
  return (
    t.blockers[code.split(':', 1)[0]] ?? t.fallback
  )
}

const backendMessageTranslations: Record<string, string> = {
  'The rework Mission must be scheduled in the future':
    'Giờ cất cánh của nhiệm vụ thực hiện lại phải sau thời điểm hiện tại. Vui lòng chọn lại lịch bay.',
  'Mission schedule is required for availability':
    'Vui lòng cập nhật lịch bay (giờ bắt đầu và kết thúc) trước khi phân công nhân sự hoặc thiết bị.',
  'Mission schedule is required':
    'Vui lòng cập nhật lịch bay cho nhiệm vụ trước khi thực hiện thao tác này.',
  'Order must contain a valid fixed time window':
    'Đơn hàng chưa có khung giờ bay hợp lệ để hệ thống gợi ý lịch và nguồn lực.',
  'Recommendations require a PLANNING mission':
    'Chỉ tạo được gợi ý lịch và nguồn lực khi nhiệm vụ đang ở trạng thái Đang lập kế hoạch.',
  'This correction requires dossier adjustments, not a new flight':
    'Yêu cầu này cần điều chỉnh hồ sơ từ dữ liệu hiện có, không tạo chuyến bay mới.',
  'A Mission must have at least one checklist item':
    'Mỗi nhiệm vụ (Mission) phải được gán ít nhất một hạng mục checklist.',
  'Scheduled start time and scheduled end time must be specified':
    'Vui lòng chọn thời gian bắt đầu và kết thúc dự kiến.',
  'Scheduled start time must be before scheduled end time':
    'Giờ cất cánh phải trước giờ kết thúc dự kiến.',
  'Scheduled start time and scheduled end time must be on the same day':
    'Giờ cất cánh và giờ kết thúc phải trong cùng một ngày.',
  'An accepted quote and invoice are required before mission creation':
    'Cần có báo giá được khách chấp nhận và hóa đơn hợp lệ trước khi tạo Mission.',
  'The required deposit must be paid before mission planning can begin':
    'Khách hàng cần thanh toán tiền đặt cọc trước khi lập kế hoạch Mission.',
  'Execution plan is not draft':
    'Kế hoạch đã chốt, không thể điều chỉnh hoặc thêm Mission mới.',
  'Order not found':
    'Không tìm thấy thông tin đơn hàng.',
  'Mission not found':
    'Không tìm thấy thông tin nhiệm vụ.',
  'Mission replacement cross order':
    'Không thể thay thế Mission giữa các đơn hàng khác nhau.',
  'Mission result already approved':
    'Kết quả nhiệm vụ đã được duyệt, không thể thay thế.',
  'Original mission is not cancelled':
    'Nhiệm vụ gốc chưa ở trạng thái bị hủy.',
  'Replacement mission already exists':
    'Đã tồn tại nhiệm vụ thay thế cho Mission này.',
  'Upload exceeds the configured size limit':
    'Tệp tải lên vượt quá dung lượng cho phép.',
  'Invalid order checklist snapshot':
    'Dữ liệu checklist của đơn hàng không hợp lệ.',
}

const backendEnglishOverrides: Record<string, string> = {
  'The rework Mission must be scheduled in the future':
    'The rework Mission must be scheduled in the future',
  'Mission schedule is required for availability':
    'Please set the mission flight schedule (start and end time) before assigning staff or devices.',
}

function translateRawPlanningMessage(raw: string): string | null {
  if (!raw) return null

  // 1. Time slot pattern
  if (/within customer preferred time slot/i.test(raw)) {
    const slot = raw.replace(/.*within customer preferred time slot:\s*/i, '').trim()
    return `Thời gian bay phải nằm trong khung giờ khách yêu cầu: ${slot}.`
  }

  // 2. Date ranges pattern
  if (/within customer preferred dates/i.test(raw)) {
    if (/from\s+/i.test(raw)) {
      const fromDate = raw
        .replace(/.*from\s+/i, '')
        .trim()
        .replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1')
      return `Ngày bay phải nằm trong khoảng thời gian khách yêu cầu (từ ngày ${fromDate}).`
    }
    if (/to\s+/i.test(raw)) {
      const toDate = raw
        .replace(/.*to\s+/i, '')
        .trim()
        .replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1')
      return `Ngày bay phải nằm trong khoảng thời gian khách yêu cầu (đến ngày ${toDate}).`
    }
    return 'Ngày bay phải nằm trong khoảng thời gian khách yêu cầu.'
  }

  // 3. Preferred window pattern
  if (/within customer preferred window/i.test(raw)) {
    const win = raw.replace(/.*within customer preferred window:\s*/i, '').trim()
    return `Giờ bay phải nằm trong khung giờ khách yêu cầu: ${win}.`
  }

  // 4. Direct or partial match with dictionary
  if (getLanguage() === 'en') {
    for (const [key, msg] of Object.entries(backendEnglishOverrides)) {
      if (raw.toLowerCase().includes(key.toLowerCase())) {
        return msg
      }
    }
  } else {
    for (const [en, vi] of Object.entries(backendMessageTranslations)) {
      if (raw.toLowerCase().includes(en.toLowerCase())) {
        return vi
      }
    }
  }

  return null
}

export function translateBackendError(error: unknown): string {
  if (isExpandedAreaError(error)) return expandedAreaText(error)
  if (resourceAssignmentConflict(error))
    return planningBlocker(
      error instanceof ApiError && error.code === 'STAFF_BUSY_IN_SLOT'
        ? 'STAFF_BUSY_IN_SLOT'
        : 'RESOURCE_TIME_CONFLICT',
    )
  if (!(error instanceof ApiError)) {
    if (error instanceof Error) {
      const raw = error.message?.trim() || ''
      return translateRawPlanningMessage(raw) ?? error.message
    }
    return 'Không thể kết nối. Giữ nguyên dữ liệu và thử lại sau.'
  }

  const raw = error.message?.trim() || ''
  const translated = translateRawPlanningMessage(raw)
  if (translated) return translated

  // 5. Fallback to code if message is empty or generic
  if (error.code) {
    const codeAdvice = planningBlocker(error.code)
    if (
      codeAdvice &&
      codeAdvice !== 'Thông tin chưa hợp lệ. Vui lòng kiểm tra và thử lại.'
    ) {
      return codeAdvice
    }
  }

  return raw || 'Thông tin chưa hợp lệ. Vui lòng kiểm tra và thử lại.'
}

const ROLE_VI: Record<string, string> = {
  PILOT: 'phi công',
  OPERATOR: 'điều phối viên',
  MAINTAINER: 'kỹ thuật viên bảo trì',
  INSPECTOR: 'giám sát viên',
}

function localizeFinalizeDetail(raw: string, error: ApiError): string {
  if (getLanguage() !== 'vi') return raw
  const short = (id: string) => id.slice(0, 8)
  const roles = raw.match(/^Mission (\S+) requires ((?:PILOT|OPERATOR|MAINTAINER|INSPECTOR)(?:, | and )?)+$/)
  if (roles) {
    const list = raw
      .replace(/^Mission \S+ requires /, '')
      .split(/, | and /)
      .map((r) => ROLE_VI[r] ?? r)
      .join(', ')
    return `Nhiệm vụ ${short(roles[1])} cần phân công đủ nhân sự: ${list}.`
  }
  const device = raw.match(/^Mission (\S+) requires at least one current MAIN device$/)
  if (device)
    return `Nhiệm vụ ${short(device[1])} cần ít nhất một thiết bị chính (MAIN).`
  if (/^Order requires at least one Mission$/.test(raw))
    return 'Đơn hàng cần ít nhất một nhiệm vụ.'
  if (/^Every Mission requires checklist items$/.test(raw))
    return 'Mỗi nhiệm vụ cần có hạng mục checklist.'
  return translateBackendError(error)
}

export function finalizeError(error: unknown): string {
  if (isExpandedAreaError(error)) return expandedAreaText(error)
  if (error instanceof ApiError) {
    const raw = error.message?.trim()
    const genericMessages = new Set([
      'Invalid request',
      'Yêu cầu không hợp lệ',
      'Every Order checklist item must be assigned to an effective Mission',
      'Execution plan must be DRAFT',
      'Mission status is invalid for this operation',
    ])

    // Finalize validation often returns INVALID_REQUEST with a useful detail
    // (for example, which required staff role or MAIN device is missing).
    // Keep that detail instead of collapsing every failure into one blocker.
    if (raw && raw !== error.code && !genericMessages.has(raw))
      return localizeFinalizeDetail(raw, error)
    if (error.code) return planningBlocker(error.code)
    if (raw) return translateBackendError(error)
  }
  return 'Không thể chốt kế hoạch. Vui lòng thử lại.'
}

export function planningError(error: unknown): string {
  return translateBackendError(error)
}

export function resourceAssignmentConflict(error: unknown): boolean {
  return (
    (error instanceof ApiError &&
      [
        'RESOURCE_TIME_CONFLICT',
        'STAFF_BUSY_IN_SLOT',
        'RESOURCE_ALREADY_RESERVED',
        'SCHEDULE_CONFLICT',
      ].includes(error.code ?? '')) ||
    (error instanceof Error &&
      error.message === 'Resource is reserved during the requested interval')
  )
}

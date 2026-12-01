/**
 * MiMi AI V16 — Contextual Vietnamese Hotwords Builder
 *
 * Loads `knowledge/vietnamese-hotwords.txt` and builds a small, high-precision
 * contextual hotword list (<= 24 terms) tailored to:
 *   - current page & step
 *   - active field being asked
 *   - open dropdown / allowed options
 *   - recent conversation turns
 *
 * Never stuffs the entire dictionary into every STT request (prevents false bias).
 */
import hotwordsRaw from './knowledge/vietnamese-hotwords.txt?raw'
import serviceCatalog from './knowledge/service-catalog.json'

export const ALL_VIETNAMESE_HOTWORDS: readonly string[] = hotwordsRaw
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)

export interface ContextualHotwordsInput {
  currentPage?: string
  currentStep: number
  activeField: string
  dropdownOpen?: boolean
  allowedOptions?: string[]
  recentUtterances?: string[]
  maxTerms?: number
}

const CORE_COMMANDS = ['MiMi', 'Quay lại', 'Tiếp tục', 'Xác nhận', 'Chọn lại']

const ORDINAL_HOTWORDS = ['Cái đầu tiên', 'Cái thứ hai', 'Cái thứ ba', 'Cái thứ tư']

export function buildContextualHotwords(input: ContextualHotwordsInput): string[] {
  const limit = Math.min(Math.max(input.maxTerms ?? 20, 6), 24)
  const chosen: string[] = []
  const seen = new Set<string>()
  const push = (term: string) => {
    const clean = term.trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (seen.has(key) || chosen.length >= limit) return
    seen.add(key)
    chosen.push(clean)
  }

  // On free-form description step, keep hotwords minimal so customer text isn't hijacked
  if (input.activeField === 'description') {
    for (const t of ['Mô tả yêu cầu', 'Ghi thêm', 'Xóa mô tả', 'Tiếp tục', 'Quay lại', 'Drone', 'Flycam']) {
      push(t)
    }
    return chosen
  }

  // Active dropdown / allowed options always get top priority
  if (input.allowedOptions && input.allowedOptions.length > 0) {
    for (const opt of input.allowedOptions.slice(0, 10)) push(opt)
    if (input.dropdownOpen || input.allowedOptions.length >= 2) {
      for (const ord of ORDINAL_HOTWORDS) push(ord)
    }
  }

  // Step & activeField scoped hotwords
  if (input.activeField === 'flightPurpose') {
    push('Mục đích chuyến bay')
    push('Mục đích bay')
    for (const fp of serviceCatalog.flightPurposes) push(fp.labelVi)
  } else if (input.activeField === 'serviceId') {
    push('Dịch vụ giám sát')
    for (const svc of serviceCatalog.services) push(svc.name)
    push('Chi phí dự kiến')
  } else if (input.currentStep === 2 || input.activeField === 'address') {
    for (const t of ['Vị trí giám sát', 'Bản đồ khu vực', 'Tệp khu vực']) push(t)
  } else if (input.currentStep === 3 || input.activeField === 'checklist') {
    for (const t of ['Nội dung giám sát', 'Checklist', 'Chụp ảnh', 'Quay video', 'Báo cáo PDF']) push(t)
  } else if (input.currentStep === 4 || input.activeField.startsWith('siteContact')) {
    for (const t of ['Người liên hệ hiện trường', 'Chủ sở hữu', 'Nhà thầu', 'Giấy phép bay']) push(t)
  } else if (input.currentStep === 5 || input.activeField.startsWith('preferred')) {
    for (const t of ['Khung giờ bay', 'Buổi sáng', 'Buổi chiều']) push(t)
  } else if (input.currentStep === 6 || input.activeField === 'reviewConfirm') {
    for (const t of ['Xác nhận', 'Gửi yêu cầu', 'Chi phí dự kiến', 'Chỉnh sửa']) push(t)
  }

  // Carry over domain terms mentioned in recent conversation turns
  if (input.recentUtterances && input.recentUtterances.length > 0) {
    const recentJoined = input.recentUtterances.slice(-2).join(' ').toLowerCase()
    for (const hw of ALL_VIETNAMESE_HOTWORDS) {
      if (recentJoined.includes(hw.toLowerCase())) push(hw)
    }
  }

  for (const cmd of CORE_COMMANDS) push(cmd)
  return chosen
}

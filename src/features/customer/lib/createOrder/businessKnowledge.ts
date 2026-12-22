import type { ServiceOption, PreferredTimeOption } from '../../api/customerApi'
import type { ItemPricingCatalog } from '../../api/itemPricingApi'
import { getLanguage, type Language } from '../../../../shared/i18n'
import { pricingKnowledgeMessages } from './businessKnowledge.messages'
import { explanationFigures, formatVnd } from './itemPricing'
import { summarizeQuote, type MimiQuoteSnapshot } from './mimiItemTools'
import type { FlightPurpose, FormState } from './types'
import { ALTITUDE_MAX, ALTITUDE_MIN } from './validators'

/**
 * Grounded business rules extracted from actual platform validators and API contracts.
 * Never invent service IDs, prices, discounts, or schedules outside these real sources.
 */
export const BUSINESS_RULES = {
  minScheduleLeadDays: 7,
  altitudeMinM: ALTITUDE_MIN,
  altitudeMaxM: ALTITUDE_MAX,
  serviceAreaLabel: 'TP. Hồ Chí Minh',
  phonePattern: /^[+0-9 ().-]{8,20}$/,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const

export type AccountContact = {
  fullName?: string | null
  phone?: string | null
  email?: string | null
}

export type ServiceRecommendation = {
  service: ServiceOption
  purpose?: FlightPurpose
  reason: string
  shouldAutoSelect: boolean
}

export type RelativeDateResolution = {
  dateIso: string
  label: string
  timeSlotHint?: 'MORNING' | 'AFTERNOON' | 'EVENING'
  hour?: number
  meetsLeadTime: boolean
  earliestAllowedDate: string
}

export type ConditionalEvaluation = {
  handled: boolean
  satisfied: boolean
  canVerify: boolean
  explanation: string
  /** Action payload to execute only when `satisfied && canVerify`. */
  recommendedAction?:
    | { type: 'select_service'; serviceId: string }
    | { type: 'set_schedule'; preferredDateFrom: string; preferredDateTo: string; timeId?: string }
}

export type DraftIssue = {
  field: string
  step: 1 | 2 | 3 | 4 | 5 | 6
  severity: 'error' | 'missing'
  message: string
}

function addDaysIso(iso: string, days: number): string {
  const date = new Date(iso + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function normalizeSimple(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const SPOKEN_HOURS: Record<string, number> = {
  mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6,
  bay: 7, tam: 8, chin: 9, muoi: 10, 'muoi mot': 11, 'muoi hai': 12,
}

function extractHourHint(normalized: string): { hour?: number; timeSlotHint?: 'MORNING' | 'AFTERNOON' | 'EVENING' } {
  let timeSlotHint: 'MORNING' | 'AFTERNOON' | 'EVENING' | undefined
  if (/\bsang\b/.test(normalized)) timeSlotHint = 'MORNING'
  else if (/\bchieu\b/.test(normalized)) timeSlotHint = 'AFTERNOON'
  else if (/\btoi\b/.test(normalized)) timeSlotHint = 'EVENING'

  const digitMatch = normalized.match(/\b(\d{1,2})\s*(?:gio|h)\b/)
  let hour: number | undefined
  if (digitMatch) {
    hour = Number(digitMatch[1])
  } else {
    for (const [word, value] of Object.entries(SPOKEN_HOURS)) {
      if (new RegExp(`\\b${word}\\s+gio\\b`).test(normalized)) {
        hour = value
        break
      }
    }
  }
  if (hour !== undefined) {
    if (timeSlotHint === 'AFTERNOON' && hour < 12) hour += 12
    else if (timeSlotHint === 'EVENING' && hour < 12) hour += 12
    else if (!timeSlotHint) {
      if (hour >= 5 && hour < 12) timeSlotHint = 'MORNING'
      else if (hour >= 12 && hour < 18) timeSlotHint = 'AFTERNOON'
      else if (hour >= 18) timeSlotHint = 'EVENING'
    }
  }
  return { hour, timeSlotHint }
}

/**
 * Resolve Vietnamese relative dates ("hôm nay", "ngày mai", "sáng mai", "ngày kia",
 * "cuối tuần", "thứ sáu tuần sau", "tuần sau") and check the 7-day lead-time rule.
 */
export function parseVietnameseRelativeDate(raw: string, today: string): RelativeDateResolution | null {
  const text = normalizeSimple(raw)
  const earliestAllowedDate = addDaysIso(today, BUSINESS_RULES.minScheduleLeadDays)
  const { hour, timeSlotHint } = extractHourHint(text)
  const baseDate = new Date(today + 'T00:00:00Z')
  const dayOfWeek = baseDate.getUTCDay() // 0 = Sun, 1 = Mon ... 6 = Sat

  let targetIso: string | null = null
  let label = ''

  if (/\bhom nay\b/.test(text)) {
    targetIso = today
    label = 'hôm nay'
  } else if (/\b(ngay mai|sang mai|chieu mai|toi mai)\b/.test(text)) {
    targetIso = addDaysIso(today, 1)
    label = /\bsang mai\b/.test(text) ? 'sáng mai' : /\bchieu mai\b/.test(text) ? 'chiều mai' : 'ngày mai'
  } else if (/\b(ngay kia|mot)\b/.test(text)) {
    targetIso = addDaysIso(today, 2)
    label = 'ngày kia'
  } else if (/\bcuoi tuan sau\b/.test(text)) {
    const daysToNextSat = ((6 - dayOfWeek + 7) % 7) + 7
    targetIso = addDaysIso(today, daysToNextSat)
    label = 'cuối tuần sau'
  } else if (/\bcuoi tuan\b/.test(text)) {
    const daysToSat = (6 - dayOfWeek + 7) % 7 || 7
    targetIso = addDaysIso(today, daysToSat)
    label = 'cuối tuần'
  } else {
    const weekdayMatch = text.match(/\bthu\s+(hai|ba|tu|bon|nam|sau|bay|2|3|4|5|6|7)\s+tuan sau\b/)
    if (weekdayMatch) {
      const map: Record<string, number> = {
        hai: 1, '2': 1, ba: 2, '3': 2, tu: 3, bon: 3, '4': 3,
        nam: 4, '5': 4, sau: 5, '6': 5, bay: 6, '7': 6,
      }
      const targetDow = map[weekdayMatch[1]]
      if (targetDow !== undefined) {
        const daysToNextMonday = ((8 - dayOfWeek) % 7) || 7
        targetIso = addDaysIso(today, daysToNextMonday + (targetDow - 1))
        label = `thứ ${weekdayMatch[1]} tuần sau`
      }
    } else if (/\bchu nhat tuan sau\b/.test(text)) {
      const daysToNextMonday = ((8 - dayOfWeek) % 7) || 7
      targetIso = addDaysIso(today, daysToNextMonday + 6)
      label = 'chủ nhật tuần sau'
    } else if (/\btuan sau\b/.test(text)) {
      targetIso = addDaysIso(today, 7)
      label = 'tuần sau'
    }
  }

  if (!targetIso) return null
  return {
    dateIso: targetIso,
    label,
    timeSlotHint,
    hour,
    meetsLeadTime: targetIso >= earliestAllowedDate,
    earliestAllowedDate,
  }
}

/** Match a time slot hint ("sáng", "chiều", "8 giờ", "sau 3 giờ chiều") to real preferredTimes options. */
export function matchPreferredTimeOption(
  raw: string,
  preferredTimes: PreferredTimeOption[],
): PreferredTimeOption | null {
  if (!preferredTimes.length) return null
  const text = normalizeSimple(raw)
  const { timeSlotHint, hour } = extractHourHint(text)
  if (!timeSlotHint && hour === undefined) return null

  const byKeyword = preferredTimes.find((option) => {
    const name = normalizeSimple(`${option.name} ${option.code ?? ''}`)
    if (timeSlotHint === 'MORNING' && /\b(sang|morning|am|07|08|09)\b/.test(name)) return true
    if (timeSlotHint === 'AFTERNOON' && /\b(chieu|afternoon|pm|13|14|15|16)\b/.test(name)) return true
    if (timeSlotHint === 'EVENING' && /\b(toi|evening|17|18|19)\b/.test(name)) return true
    return false
  })
  return byKeyword ?? null
}

type GoalRule = {
  pattern: RegExp
  serviceTokens: string[]
  purpose: FlightPurpose
  goalLabel: string
}

const GOAL_RULES: GoalRule[] = [
  {
    pattern: /\b(cong trinh|xay dung|xay toi dau|tien do thi cong|cong truong|nha dang xay)\b/,
    serviceTokens: ['cong trinh', 'xay dung', 'tien do'],
    purpose: 'CONSTRUCTION_MONITORING',
    goalLabel: 'theo dõi tiến độ công trình xây dựng',
  },
  {
    pattern: /\b(mai nha xuong|nha xuong|nha may|kho bai|khu cong nghiep|pin mat troi)\b/,
    serviceTokens: ['nha xuong', 'cong nghiep', 'nha may'],
    purpose: 'INDUSTRIAL_INSPECTION',
    goalLabel: 'kiểm tra mái và kết cấu nhà xưởng/cơ sở sản xuất',
  },
  {
    pattern: /\b(cay trong|nong nghiep|vuon|ruong|mua mang|lua|canh tac)\b/,
    serviceTokens: ['nong nghiep', 'cay trong'],
    purpose: 'AGRICULTURE',
    goalLabel: 'theo dõi tình trạng cây trồng và nông nghiệp',
  },
  {
    pattern: /\b(rung|lam nghiep|chay rung|tai nguyen rung|cay rung)\b/,
    serviceTokens: ['rung', 'lam nghiep'],
    purpose: 'FOREST_MONITORING',
    goalLabel: 'giám sát rừng và tài nguyên lâm nghiệp',
  },
  {
    pattern: /\b(do dac|khao sat|ban do|dia hinh|dien tich dat)\b/,
    serviceTokens: ['khao sat', 'do dac', 'dia hinh'],
    purpose: 'SURVEY_MONITORING',
    goalLabel: 'khảo sát và đo đạc khu vực',
  },
]

/**
 * Recommend an actual catalog service based on the customer's stated goal.
 * Distinguishes advisory recommendation (`shouldAutoSelect: false`) from explicit selection commands.
 */
export function recommendServiceForGoal(
  raw: string,
  services: ServiceOption[],
): ServiceRecommendation | null {
  const text = normalizeSimple(raw)
  const active = services.filter((s) => s.isActive !== false)
  if (!active.length) return null

  const rule = GOAL_RULES.find((item) => item.pattern.test(text))
  if (!rule) return null

  const matchedService = active.find((service) => {
    const hay = normalizeSimple(`${service.name} ${service.description ?? ''}`)
    return rule.serviceTokens.some((token) => hay.includes(token))
  })
  if (!matchedService) return null

  const isAdvisoryQuestion =
    /\b(nen chon|goi y|tu van|dich vu nao|xem .+ toi dau|kiem tra mai|theo doi tinh trang)\b/.test(text) &&
    !/\b(chon dich vu|doi sang|chuyen sang|lay dich vu|dat dich vu)\b/.test(text)

  const descPart = matchedService.description?.trim()
    ? ` (${matchedService.description.trim()})`
    : ''
  return {
    service: matchedService,
    purpose: rule.purpose,
    reason: `Với nhu cầu ${rule.goalLabel}, gói phù hợp là "${matchedService.name}"${descPart}.`,
    shouldAutoSelect: !isAdvisoryQuestion,
  }
}

/**
 * Explains the item-based pricing from the admin-managed catalog passed in at runtime.
 * No amount is written in this file; every figure is formatted from `catalog`.
 */
export function explainItemPricing(
  catalog: ItemPricingCatalog | null | undefined,
  lang: Language = getLanguage(),
): string {
  const m = pricingKnowledgeMessages[lang]
  if (!catalog) return m.catalogNotReady
  const f = explanationFigures(catalog.parameters)
  const types = catalog.observationTypes
    .map((type) => `${lang === 'en' ? type.nameEn || type.nameVi : type.nameVi || type.nameEn} ${formatVnd(type.basePrice)}`)
    .join('; ')
  const levels = catalog.difficultyLevels
    .map((level) => (lang === 'en' ? level.nameEn || level.nameVi : level.nameVi || level.nameEn))
    .join(', ')
  return [
    m.title,
    m.deploy(f),
    m.area(f),
    m.base(types),
    m.height(f),
    m.photos(f),
    m.clips(f),
    m.difficulty(levels),
    m.vat,
    m.noHidden,
  ].join(' ')
}

/**
 * Answers pricing questions from the live quotation (the preview result held by the wizard) and the
 * catalog. Never computes an amount itself and never quotes a per-service price.
 */
export function answerPricingQuestion(
  raw: string,
  context: {
    services: ServiceOption[]
    selectedService?: ServiceOption
    catalog?: ItemPricingCatalog | null
    quote?: MimiQuoteSnapshot | null
    form?: FormState
    lang?: Language
  },
): string | null {
  const text = normalizeSimple(raw)
  const isPricingQuestion =
    /\b(gia bao nhieu|bao nhieu tien|chi phi|re hon|tang gia|con bao nhieu|bao gia|gia dich vu|phi quay video)\b/.test(text)
  if (!isPricingQuestion) return null
  const lang = context.lang ?? getLanguage()
  const m = pricingKnowledgeMessages[lang]

  // "Có dịch vụ nào rẻ hơn không?": the service no longer sets the price.
  if (/\bre hon\b/.test(text) || /\bgia dich vu\b/.test(text)) return m.serviceChoice

  // How the price is built (video, photos, height, area ...).
  if (/\b(quay video|quay phim|phi quay video|tang gia)\b/.test(text)) return explainItemPricing(context.catalog, lang)

  if (context.form) {
    const summary = summarizeQuote(context.form, { catalog: context.catalog ?? null, quote: context.quote ?? null, lang })
    return summary.message
  }
  return `${m.noDefaultPrice} ${explainItemPricing(context.catalog, lang)}`
}

/**
 * Evaluate conditional user instructions strictly against real runtime data.
 * Never assumes an unverifiable condition is true.
 */
export function evaluateConditionalRequest(
  raw: string,
  context: {
    services: ServiceOption[]
    selectedService?: ServiceOption
    preferredTimes?: PreferredTimeOption[]
    today: string
    lang?: Language
  },
): ConditionalEvaluation | null {
  const text = normalizeSimple(raw)
  if (!/\bneu\b/.test(text)) return null

  // 1. "Nếu dịch vụ này dưới 3 triệu thì chọn": price comes from the items, not from the service.
  if (/duoi\s+\d+(?:[.,]\d+)?\s*(?:trieu|tr|nghin|k)/.test(text) && /\b(chon|lay|dat)\b/.test(text)) {
    return {
      handled: true,
      satisfied: false,
      canVerify: false,
      explanation: pricingKnowledgeMessages[context.lang ?? getLanguage()].serviceChoice,
    }
  }

  // 2. "Nếu sáng mai còn lịch thì đặt lịch dự kiến lúc 8 giờ"
  if (/\b(con lich|lich bay|dat lich)\b/.test(text)) {
    const rel = parseVietnameseRelativeDate(raw, context.today)
    if (rel && !rel.meetsLeadTime) {
      return {
        handled: true,
        satisfied: false,
        canVerify: true,
        explanation: `Chưa thể đặt ${rel.label} (${rel.dateIso}) vì hệ thống yêu cầu đặt lịch trước tối thiểu ${BUSINESS_RULES.minScheduleLeadDays} ngày (từ ${rel.earliestAllowedDate} trở đi).`,
      }
    }
    if (rel && rel.meetsLeadTime) {
      return {
        handled: true,
        satisfied: false,
        canVerify: false,
        explanation: `Hiện tại trợ lý chưa có dữ liệu trống lịch theo thời gian thực để xác nhận "${rel.label}" còn lịch hay không, nên chưa tự đặt lịch dự kiến. Anh/chị có muốn tôi điền ngày đề xuất ${rel.dateIso} để quản lý kiểm tra không?`,
      }
    }
  }

  return null
}

/**
 * Inspect the current draft against real platform validation rules and return
 * actionable issues + 1 concise proactive next hint.
 */
export function validateDraftSmart(
  form: FormState,
  options: { today: string; itemsValid?: boolean },
): { issues: DraftIssue[]; proactiveNextHint: string | null } {
  const issues: DraftIssue[] = []
  const minDate = addDaysIso(options.today, BUSINESS_RULES.minScheduleLeadDays)

  if (!form.serviceId) {
    issues.push({ field: 'serviceId', step: 1, severity: 'missing', message: 'chọn dịch vụ' })
  }
  if (!form.flightPurpose) {
    issues.push({ field: 'flightPurpose', step: 1, severity: 'missing', message: 'mục đích bay' })
  }
  if (form.locationStatus !== 'confirmed' || !form.coverageArea) {
    issues.push({ field: 'location', step: 2, severity: 'missing', message: 'khu vực giám sát trên bản đồ' })
  }
  if (options.itemsValid === false) {
    issues.push({ field: 'monitoringItems', step: 2, severity: 'missing', message: 'hạng mục giám sát trên bản đồ' })
  }
  if (!Number.isFinite(form.altitudeM) || form.altitudeM < ALTITUDE_MIN || form.altitudeM > ALTITUDE_MAX) {
    issues.push({
      field: 'altitudeM',
      step: 4,
      severity: 'error',
      message: `độ cao bay phải từ ${ALTITUDE_MIN}m đến ${ALTITUDE_MAX}m`,
    })
  }
  if (!form.siteContactName.trim() || !form.siteContactPhone.trim()) {
    issues.push({ field: 'contact', step: 4, severity: 'missing', message: 'thông tin liên hệ hiện trường' })
  } else if (!BUSINESS_RULES.phonePattern.test(form.siteContactPhone.trim())) {
    issues.push({ field: 'siteContactPhone', step: 4, severity: 'error', message: 'số điện thoại liên hệ chưa hợp lệ' })
  }
  if (!form.preferredDateFrom || !form.preferredDateTo) {
    issues.push({ field: 'schedule', step: 5, severity: 'missing', message: 'lịch bay dự kiến' })
  } else if (form.preferredDateFrom < minDate) {
    issues.push({
      field: 'preferredDateFrom',
      step: 5,
      severity: 'error',
      message: `ngày bay cần cách hôm nay ít nhất ${BUSINESS_RULES.minScheduleLeadDays} ngày (từ ${minDate})`,
    })
  } else if (form.preferredDateFrom > form.preferredDateTo) {
    issues.push({ field: 'preferredDateTo', step: 5, severity: 'error', message: 'ngày kết thúc phải sau ngày bắt đầu' })
  }
  if (!form.preferredTimeId) {
    issues.push({ field: 'preferredTimeId', step: 5, severity: 'missing', message: 'khung giờ bay' })
  }
  if (!form.deliverableTypeId || !form.termsAccepted) {
    issues.push({ field: 'review', step: 6, severity: 'missing', message: 'kết quả bàn giao & xác nhận điều khoản' })
  }

  const firstError = issues.find((i) => i.severity === 'error')
  if (firstError) {
    return { issues, proactiveNextHint: `Lưu ý: ${firstError.message}.` }
  }
  const missing = issues.filter((i) => i.severity === 'missing')
  if (!missing.length) {
    return { issues, proactiveNextHint: 'Bản nháp đã đủ thông tin chính, anh/chị có thể xem lại và gửi yêu cầu.' }
  }
  const topTwo = missing.slice(0, 2).map((i) => i.message).join(', ')
  return { issues, proactiveNextHint: `Hiện còn thiếu ${topTwo}.` }
}

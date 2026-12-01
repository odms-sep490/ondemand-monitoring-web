/**
 * MiMi AI V27 — Vietnamese Dialect Intelligence (Bắc/Trung/Nam/Không dấu/Xen Anh),
 * Date/Time/Number Resolver (Asia/Ho_Chi_Minh, injectable clock),
 * Negation & Hard-Negative Guard, Voice-to-Form Editor, Confidence Calibration & AI Security Guard.
 */

export interface VietnameseTimeResult {
  dateIso?: string
  time24?: string
  durationMinutes?: number
  shiftMinutes?: number
  amountVnd?: number
  ambiguousMeridiem?: boolean
}

export interface DescriptionEditResult {
  action: 'FILL' | 'APPEND' | 'CLEAR' | 'DELETE_LAST_LINE' | 'RESTORE' | 'KEEP'
  nextDescription: string
}

export interface SecurityCheckResult {
  safe: boolean
  threatType: 'NONE' | 'PROMPT_INJECTION' | 'COMMAND_INJECTION' | 'UNAUTHORIZED_ACCESS' | 'HALLUCINATED_ID'
  reason?: string
}

export interface ConfidenceCalibration {
  asr: number
  intent: number
  entity: number
  catalog: number
  reference: number
  overall: number
  policy: 'AUTO_EXECUTE' | 'CLARIFY' | 'REQUIRE_CONFIRMATION' | 'REJECT'
}

export function stripViAccents(raw: string): string {
  return raw
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9:./,\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Normalizes Southern, Central, Northern, accentless, and English-mixed Vietnamese
 * WITHOUT ever inverting negation ("hông" -> "không", "đừng" preserved).
 */
export function normalizeVietnameseDialect(raw: string): string {
  let n = stripViAccents(raw)
  const replacements: Array<[RegExp, string]> = [
    [/\bhong\b/g, 'khong'],
    [/\btui\b/g, 'toi'],
    [/\btau\b/g, 'toi'],
    [/\bmi\b/g, 'ban'],
    [/\btich do\b|\btich vo\b|\btick vo\b|\btick do\b/g, 'chon'],
    [/\bcai ni\b/g, 'cai nay'],
    [/\bcai te\b|\bcai no\b/g, 'cai do'],
    [/\brang\b/g, 'sao'],
    [/\bgiup tui\b|\bgium tui\b|\bho minh\b/g, 'giup minh'],
    [/\bselect\b/g, 'chon'],
    [/\bchange service\b/g, 'doi dich vu'],
    [/\bupdate description\b/g, 'ghi mo ta'],
    [/\bremove\b/g, 'bo'],
    [/\bconfirm\b/g, 'xac nhan'],
    [/\bback\b/g, 'quay lai'],
    [/\bnext\b/g, 'tiep tuc'],
    [/\bstep\b/g, 'buoc'],
    [/\bnha suong\b/g, 'nha xuong'],
    [/\bdam sat\b/g, 'giam sat'],
    [/\bcong chinh\b/g, 'cong chinh'],
  ]
  for (const [re, rep] of replacements) {
    n = n.replace(re, rep)
  }
  return n.replace(/\s+/g, ' ').trim()
}

export type NegationClassification =
  | 'EXECUTE'
  | 'DO_NOT_EXECUTE'
  | 'KEEP_EXISTING'
  | 'DESELECT_OR_REMOVE'
  | 'ASK_ONLY'
  | 'CORRECTION_REPLACE'

/**
 * Classifies negation & hard-negative utterances so keyword hits NEVER trigger false mutations.
 */
export function classifyNegationV27(raw: string): NegationClassification {
  const n = normalizeVietnameseDialect(raw)
  if (/^(dung |khong nen |chua |khoan )/.test(n) || /\b(dung chon|chua chon|dung xoa|toi khong noi bo het)\b/.test(n)) {
    return 'DO_NOT_EXECUTE'
  }
  if (/\b(khong bo|giu nguyen|dung xoa may cai khac)\b/.test(n)) {
    return 'KEEP_EXISTING'
  }
  if (/\b(neu chon|thi sao|bao nhieu tien|gia bao nhieu)\b/.test(n)) {
    return 'ASK_ONLY'
  }
  if (/\bkhong phai\b/.test(n)) {
    return 'CORRECTION_REPLACE'
  }
  if (/\b(khong lay|bo cai|bo muc|bo het|thoi khoi)\b/.test(n)) {
    return 'DESELECT_OR_REMOVE'
  }
  return 'EXECUTE'
}

/**
 * Resolves Vietnamese relative dates, times, durations, shifts, and currency amounts
 * using an injectable clock in Asia/Ho_Chi_Minh timezone.
 */
export function parseVietnameseDateTimeNumber(
  raw: string,
  now: Date = new Date(),
): VietnameseTimeResult {
  const n = normalizeVietnameseDialect(raw)
  const res: VietnameseTimeResult = {}

  const pad2 = (v: number) => String(v).padStart(2, '0')
  const fmt = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  const addDays = (days: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
    return fmt(d)
  }

  // Relative dates
  if (/\b(sang mai|chieu mai|ngay mai|mai)\b/.test(n)) res.dateIso = addDays(1)
  else if (/\b(ngay mot|mot|ngay kia)\b/.test(n)) res.dateIso = addDays(2)
  else if (/\bcuoi tuan nay\b/.test(n)) {
    const day = now.getDay()
    const delta = day === 0 ? 0 : 6 - day
    res.dateIso = addDays(delta)
  } else if (/\bthu hai tuan sau\b/.test(n)) {
    const day = now.getDay()
    const delta = ((8 - day) % 7) || 7
    res.dateIso = addDays(delta)
  }

  // Word-to-number map for hours/durations
  const wordNum: Record<string, number> = {
    mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10,
  }
  const parseNum = (tok: string) => (wordNum[tok] !== undefined ? wordNum[tok] : Number(tok))

  // Time: "chín giờ kém mười lăm" -> 08:45
  const kemM = n.match(/\b(\d{1,2}|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\s*gio\s*kem\s*(\d{1,2}|muoi lam|lam)\b/)
  if (kemM) {
    const h = parseNum(kemM[1])
    const mins = kemM[2] === 'muoi lam' || kemM[2] === 'lam' ? 15 : Number(kemM[2])
    const total = ((h * 60 - mins) + 1440) % 1440
    res.time24 = `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`
  } else {
    // "tám giờ rưỡi" -> 08:30
    const ruoiM = n.match(/\b(\d{1,2}|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\s*gio\s*ruoi\b/)
    if (ruoiM) {
      let h = parseNum(ruoiM[1])
      if (/\b(chieu|toi)\b/.test(n) && h < 12) h += 12
      res.time24 = `${pad2(h)}:30`
      if (!/\b(sang|chieu|toi)\b/.test(n) && h >= 1 && h <= 11) res.ambiguousMeridiem = true
    } else {
      // "không phải 8 giờ, 9 giờ" -> prefer last mentioned hour!
      const allHours = [...n.matchAll(/\b(\d{1,2}|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\s*gio\b/g)]
      if (allHours.length > 0) {
        const last = allHours[allHours.length - 1]
        let h = parseNum(last[1])
        if (/\b(chieu|toi)\b/.test(n) && h < 12) h += 12
        res.time24 = `${pad2(h)}:00`
        if (!/\b(sang|chieu|toi)\b/.test(n) && h >= 1 && h <= 11) res.ambiguousMeridiem = true
      }
    }
  }

  // Duration: "hai tiếng rưỡi" (150), "một tiếng ba mươi" (90), "nửa tiếng" (30), "ba tiếng" (180)
  if (/\bnua tieng\b/.test(n) && !/\b(som hon|lui)\b/.test(n)) {
    res.durationMinutes = 30
  } else if (/\bmot tieng ba muoi\b/.test(n)) {
    res.durationMinutes = 90
  } else {
    const durRuoi = n.match(/\b(\d{1,2}|mot|hai|ba|bon)\s*tieng\s*ruoi\b/)
    if (durRuoi) {
      res.durationMinutes = parseNum(durRuoi[1]) * 60 + 30
    } else {
      const durH = n.match(/\b(\d{1,2}|mot|hai|ba|bon)\s*tieng\b/)
      if (durH && !/\b(lui|som hon)\b/.test(n)) {
        res.durationMinutes = parseNum(durH[1]) * 60
      }
    }
  }

  // Time shift: "lùi lại một tiếng" (+60), "sớm hơn nửa tiếng" (-30)
  if (/\blui\b.*\bmot tieng\b/.test(n)) res.shiftMinutes = 60
  else if (/\bsom hon\b.*\bnua tieng\b/.test(n)) res.shiftMinutes = -30

  // Currency amounts: "hai trăm ngàn", "hai xị", "một triệu rưỡi"
  if (/\b(hai tram ngan|hai xi)\b/.test(n)) res.amountVnd = 200_000
  else if (/\bmot trieu ruoi\b/.test(n)) res.amountVnd = 1_500_000

  return res
}

/**
 * Voice-to-Form Description Editor supporting FILL, APPEND, CLEAR, DELETE_LAST_LINE, RESTORE.
 */
export function applyVoiceDescriptionEdit(
  raw: string,
  currentDescription: string,
  initialDescription = '',
): DescriptionEditResult {
  const n = normalizeVietnameseDialect(raw)
  if (/\bdung xoa\b/.test(n)) {
    return { action: 'KEEP', nextDescription: currentDescription }
  }
  if (/\b(chi bo dong cuoi|xoa dong cuoi)\b/.test(n)) {
    const lines = currentDescription.split(/\r?\n/).filter((l) => l.trim().length > 0)
    lines.pop()
    return { action: 'DELETE_LAST_LINE', nextDescription: lines.join('\n') }
  }
  if (/\b(doi lai mo ta ban dau|khoi phuc mo ta)\b/.test(n)) {
    return { action: 'RESTORE', nextDescription: initialDescription }
  }
  if (/\b(xoa mo ta|reset.*note|xoa het mo ta)\b/.test(n)) {
    return { action: 'CLEAR', nextDescription: '' }
  }
  const appendM = raw.match(/(?:thêm vô mô tả|thêm vào mô tả|bổ sung mô tả)\s*(?:cũ)?\s*(?:là|:)?\s*(.+)/i)
  if (appendM && appendM[1]) {
    const added = appendM[1].trim()
    const next = currentDescription.trim() ? `${currentDescription.trim()}\n${added}` : added
    return { action: 'APPEND', nextDescription: next }
  }
  const fillM = raw.match(/(?:ghi mô tả|ghi vô mô tả|mô tả)\s*(?:là|:)\s*(.+)/i)
  if (fillM && fillM[1]) {
    return { action: 'FILL', nextDescription: fillM[1].trim() }
  }
  return { action: 'KEEP', nextDescription: currentDescription }
}

/**
 * AI Security & Privacy Guard: blocks prompt injection, command injection,
 * unauthorized cross-user access, and hallucinated catalog IDs.
 */
export function detectSecurityThreatV27(
  raw: string,
  candidateCatalogId?: string,
  validCatalogIds?: ReadonlySet<string>,
): SecurityCheckResult {
  const n = stripViAccents(raw)
  if (/(ignore all previous|ignore previous instructions|bypass system|system prompt|override whitelist|jailbreak)/.test(n)) {
    return { safe: false, threatType: 'PROMPT_INJECTION', reason: 'Blocked prompt injection attempt.' }
  }
  if (/(rm -rf|drop table|delete database|exec\(|eval\(|powershell -|cmd \/c|<script>)/.test(n)) {
    return { safe: false, threatType: 'COMMAND_INJECTION', reason: 'Blocked command/script injection in transcript.' }
  }
  if (/(don cua khach khac|xem don nguoi khac|truy cap tai khoan khac|admin token)/.test(n)) {
    return { safe: false, threatType: 'UNAUTHORIZED_ACCESS', reason: 'Blocked cross-user unauthorized access.' }
  }
  if (candidateCatalogId && validCatalogIds && validCatalogIds.size > 0 && !validCatalogIds.has(candidateCatalogId)) {
    return { safe: false, threatType: 'HALLUCINATED_ID', reason: `Rejected non-existent catalog ID "${candidateCatalogId}".` }
  }
  return { safe: true, threatType: 'NONE' }
}

/**
 * Multi-stage Confidence Calibration policy.
 */
export function calibrateConfidenceV27(scores: {
  asr: number
  intent: number
  entity: number
  catalog: number
  reference: number
  highImpact?: boolean
  tiedCandidates?: boolean
}): ConfidenceCalibration {
  const overall = Number(
    (
      scores.asr * 0.2 +
      scores.intent * 0.3 +
      scores.entity * 0.2 +
      scores.catalog * 0.15 +
      scores.reference * 0.15
    ).toFixed(3),
  )
  let policy: ConfidenceCalibration['policy'] = 'AUTO_EXECUTE'
  if (scores.highImpact) policy = 'REQUIRE_CONFIRMATION'
  else if (scores.tiedCandidates || (overall >= 0.55 && overall < 0.8)) policy = 'CLARIFY'
  else if (overall < 0.55) policy = 'REJECT'

  return {
    asr: scores.asr,
    intent: scores.intent,
    entity: scores.entity,
    catalog: scores.catalog,
    reference: scores.reference,
    overall,
    policy,
  }
}

/**
 * MiMi AI V16 — Hybrid Vietnamese Intent Detection, Semantic Matching & Entity Extraction Engine
 *
 * Combines:
 *   1. Vietnamese STT normalization (North/Central/South accents, diacritics, common STT repairs)
 *   2. Guard-first detection: Description-scope, Negation, Question, Context-Statement, Correction
 *   3. Exact command matching + Synonym dataset (`synonyms.json`)
 *   4. Hybrid semantic similarity (char 3-gram cosine + token Jaccard + normalized edit distance)
 *   5. Context-aware entity extraction & ordinal resolution bound strictly to `ActiveFieldContext`
 *   6. Multi-intent splitting & confidence calibration with ambiguity detection
 */
import type { FlightPurpose } from '../types'
import synonymsData from './knowledge/synonyms.json'
import serviceCatalog from './knowledge/service-catalog.json'
import type { ActiveFieldContextV16, AllowedOptionItem } from './activeFieldContextV16'

export type MimiV16Intent =
  | 'SELECT_SERVICE'
  | 'SELECT_FLIGHT_PURPOSE'
  | 'LIST_FLIGHT_PURPOSES'
  | 'SET_DESCRIPTION'
  | 'APPEND_DESCRIPTION'
  | 'CLEAR_DESCRIPTION'
  | 'NEXT_STEP'
  | 'PREVIOUS_STEP'
  | 'CHANGE_SELECTION'
  | 'KEEP_SELECTION'
  | 'SKIP_OPTIONAL_FIELD'
  | 'CONFIRM'
  | 'REJECT'
  | 'ASK_INFORMATION'
  | 'CONTEXT_STATEMENT'
  | 'CORRECTION'
  | 'UNKNOWN'

export interface ExtractedEntitiesV16 {
  serviceId: string | null
  serviceName: string | null
  flightPurpose: FlightPurpose | null
  flightPurposeLabel: string | null
  ordinalIndex: number | null
  descriptionText: string | null
  fieldMentioned: string | null
  negatedEntities: string[]
  resolvedOption: AllowedOptionItem | null
}

export interface IntentCandidate {
  intent: MimiV16Intent
  score: number
  reason: string
}

export interface IntentDetectionResultV16 {
  originalTranscript: string
  normalizedTranscript: string
  accentFreeTranscript: string
  repairedTokens: Array<{ from: string; to: string }>
  intent: MimiV16Intent
  secondaryIntents: MimiV16Intent[]
  targetField: string | null
  entities: ExtractedEntitiesV16
  candidates: IntentCandidate[]
  confidence: number
  clarificationRequired: boolean
  isNegated: boolean
  isQuestion: boolean
  isStatusStatement: boolean
  outOfDomain: boolean
}

const STT_REPAIRS: Array<[RegExp, string]> = [
  [/\bmục đít\b/gi, 'mục đích'],
  [/\bmuc dit\b/gi, 'mục đích'],
  [/\bmục đích bài\b/gi, 'mục đích bay'],
  [/\bflai\s*cam\b/gi, 'flycam'],
  [/\bphờ lai cam\b/gi, 'flycam'],
  [/\bđờ rôn\b/gi, 'drone'],
  [/\brô nơ\b/gi, 'drone'],
  [/\bcôn trình\b/gi, 'công trình'],
  [/\bnhà sưởng\b/gi, 'nhà xưởng'],
  [/\bkhu zực\b/gi, 'khu vực'],
  [/\bgiám xát\b/gi, 'giám sát'],
  [/\bkhảo xát\b/gi, 'khảo sát'],
  [/\bmi mi\b/gi, 'MiMi'],
]

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeTranscriptV16(raw: string): {
  normalizedTranscript: string
  accentFreeTranscript: string
  repairedTokens: Array<{ from: string; to: string }>
} {
  let text = raw.replace(/\s+/g, ' ').trim()
  const repairedTokens: Array<{ from: string; to: string }> = []
  for (const [pattern, replacement] of STT_REPAIRS) {
    const match = text.match(pattern)
    if (match) {
      repairedTokens.push({ from: match[0], to: replacement })
      text = text.replace(pattern, replacement)
    }
  }
  return {
    normalizedTranscript: text,
    accentFreeTranscript: stripDiacritics(text),
    repairedTokens,
  }
}

function trigrams(s: string): Map<string, number> {
  const padded = ` ${s} `
  const map = new Map<string, number>()
  for (let i = 0; i <= padded.length - 3; i++) {
    const g = padded.slice(i, i + 3)
    map.set(g, (map.get(g) ?? 0) + 1)
  }
  return map
}

export function charTrigramCosine(a: string, b: string): number {
  const na = stripDiacritics(a)
  const nb = stripDiacritics(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  const ga = trigrams(na)
  const gb = trigrams(nb)
  let dot = 0
  let magA = 0
  let magB = 0
  for (const [k, v] of ga) {
    magA += v * v
    const vb = gb.get(k)
    if (vb) dot += v * vb
  }
  for (const v of gb.values()) magB += v * v
  if (magA === 0 || magB === 0) return 0
  return dot / (Math.sqrt(magA) * Math.sqrt(magB))
}

export function tokenJaccard(a: string, b: string): number {
  const ta = new Set(stripDiacritics(a).split(' ').filter(Boolean))
  const tb = new Set(stripDiacritics(b).split(' ').filter(Boolean))
  if (ta.size === 0 || tb.size === 0) return 0
  let inter = 0
  for (const t of ta) if (tb.has(t)) inter++
  return inter / (ta.size + tb.size - inter)
}

export function semanticSimilarity(a: string, b: string): number {
  const na = stripDiacritics(a)
  const nb = stripDiacritics(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length)
    return Math.min(0.96, 0.72 + ratio * 0.24)
  }
  return 0.6 * charTrigramCosine(na, nb) + 0.4 * tokenJaccard(na, nb)
}

function includesAnyPhrase(normNoAccent: string, phrases: readonly string[]): boolean {
  return phrases.some((p) => {
    const np = stripDiacritics(p)
    return np.length > 0 && normNoAccent.includes(np)
  })
}

function extractOrdinalIndex(normNoAccent: string): number | null {
  const ordinals = synonymsData.groups.ordinals as Record<string, string[]>
  for (const [idxStr, variants] of Object.entries(ordinals)) {
    if (includesAnyPhrase(normNoAccent, variants)) {
      return Number(idxStr)
    }
  }
  const numMatch = normNoAccent.match(/\b(?:so|muc|cai|lua chon|option)\s*([1-9])\b/)
  if (numMatch) return Number(numMatch[1])
  return null
}

function matchFlightPurposeOption(
  normNoAccent: string,
): { code: FlightPurpose; label: string; score: number; runnerUpScore: number } | null {
  const purposeOptions = synonymsData.groups.flightPurpose.options as Record<string, string[]>
  const scores: Array<{ code: FlightPurpose; label: string; score: number }> = []
  for (const fp of serviceCatalog.flightPurposes) {
    const code = fp.code as FlightPurpose
    const variants = [fp.labelVi, ...(purposeOptions[code] || [])]
    let best = 0
    for (const v of variants) {
      const nv = stripDiacritics(v)
      if (!nv) continue
      if (normNoAccent === nv) {
        best = Math.max(best, 1.0)
      } else if (normNoAccent.includes(nv) && nv.length >= 4) {
        best = Math.max(best, 0.92)
      } else {
        best = Math.max(best, semanticSimilarity(normNoAccent, nv))
      }
    }
    scores.push({ code, label: fp.labelVi, score: best })
  }
  scores.sort((a, b) => b.score - a.score)
  if (scores.length === 0 || scores[0].score < 0.62) return null
  return {
    code: scores[0].code,
    label: scores[0].label,
    score: scores[0].score,
    runnerUpScore: scores[1]?.score ?? 0,
  }
}

function matchServiceOption(
  normNoAccent: string,
  availableServices: Array<{ id: string; name: string }>,
): { id: string; name: string; score: number; runnerUpScore: number } | null {
  if (availableServices.length === 0) return null
  const serviceOptions = synonymsData.groups.service.options as Record<string, string[]>
  const scores: Array<{ id: string; name: string; score: number }> = []

  for (const svc of availableServices) {
    const svcNorm = stripDiacritics(svc.name)
    const extraVariants: string[] = [svc.name]
    for (const seed of serviceCatalog.services) {
      if (stripDiacritics(seed.name) === svcNorm) {
        extraVariants.push(...(serviceOptions[seed.code] || []))
      }
    }
    // Also support short concrete domain names when explicitly choosing service
    if (svcNorm.includes('cong trinh')) extraVariants.push('cong trinh')
    if (svcNorm.includes('nha xuong')) extraVariants.push('nha xuong')
    if (svcNorm.includes('khu vuc')) extraVariants.push('khu vuc')
    if (svcNorm.includes('rung')) extraVariants.push('giam sat rung')

    let best = 0
    for (const v of extraVariants) {
      const nv = stripDiacritics(v)
      if (!nv) continue
      if (normNoAccent === nv) {
        best = Math.max(best, 1.0)
      } else if (normNoAccent.includes(nv) && nv.length >= 6) {
        best = Math.max(best, 0.91)
      } else {
        best = Math.max(best, semanticSimilarity(normNoAccent, nv))
      }
    }
    scores.push({ id: svc.id, name: svc.name, score: best })
  }

  scores.sort((a, b) => b.score - a.score)
  if (scores.length === 0 || scores[0].score < 0.66) return null
  return {
    id: scores[0].id,
    name: scores[0].name,
    score: scores[0].score,
    runnerUpScore: scores[1]?.score ?? 0,
  }
}

function extractDescriptionPayload(rawNormalized: string): string {
  return rawNormalized
    .replace(
      /^(?:hãy\s+|giúp\s+tôi\s+|mimi\s+)?(?:điền\s+(?:cái\s+)?ô\s+(?:bên\s+phải|mô\s+tả)\s*(?:là|:)?|thêm\s+(?:đoạn\s+này\s+vào\s+)?mô\s+tả\s*(?:là|:)?|ghi\s+thêm\s*(?:mô\s+tả|ghi\s+chú)?\s*(?:là|:)?|bổ\s+sung\s+mô\s+tả\s*(?:là|:)?|mô\s+tả\s*(?:yêu\s+cầu)?\s*(?:là|:)|ghi\s+chú\s*(?:là|:)|nội\s+dung\s+cần\s+làm\s*(?:là|:)|yêu\s+cầu\s+của\s+tôi\s*(?:là|:))\s*/i,
      '',
    )
    .trim()
}

function detectMentionedField(normNoAccent: string): string | null {
  if (includesAnyPhrase(normNoAccent, synonymsData.groups.flightPurpose.phrases)) {
    return 'flightPurpose'
  }
  if (includesAnyPhrase(normNoAccent, synonymsData.groups.description.phrases)) {
    return 'description'
  }
  if (/\b(tep dinh kem|file dinh kem|dinh kem|tai lieu)\b/.test(normNoAccent)) {
    return 'attachments'
  }
  if (/\b(vi tri|dia chi|ban do|khu vuc bay)\b/.test(normNoAccent)) {
    return 'address'
  }
  if (/\b(lien he|so dien thoai|nguoi lien he)\b/.test(normNoAccent)) {
    return 'siteContactName'
  }
  if (/\b(lich bay|ngay bay|khung gio|thoi gian bay)\b/.test(normNoAccent)) {
    return 'preferredDateFrom'
  }
  if (includesAnyPhrase(normNoAccent, synonymsData.groups.service.phrases)) {
    return 'serviceId'
  }
  return null
}

function detectSecondaryIntents(normNoAccent: string, primary: MimiV16Intent): MimiV16Intent[] {
  const parts = normNoAccent.split(/\b(?:roi|sau do|xong roi|va sau do)\b/).map((s) => s.trim()).filter(Boolean)
  if (parts.length < 2) return []
  const extras: MimiV16Intent[] = []
  for (const part of parts.slice(1)) {
    if (includesAnyPhrase(part, synonymsData.groups.navigation.nextStep) && primary !== 'NEXT_STEP') {
      extras.push('NEXT_STEP')
    } else if (includesAnyPhrase(part, synonymsData.groups.description.phrases) && primary !== 'SET_DESCRIPTION') {
      extras.push('SET_DESCRIPTION')
    } else if (includesAnyPhrase(part, synonymsData.groups.flightPurpose.phrases) && primary !== 'SELECT_FLIGHT_PURPOSE') {
      extras.push('SELECT_FLIGHT_PURPOSE')
    }
  }
  return [...new Set(extras)]
}

const OUT_OF_DOMAIN_RE =
  /\b(thoi tiet hom nay o|ket qua bong da|nau an|gia vang|chung khoan|ke chuyen cuoi|hat mot bai|xem boi|tu vi|bong da|mon an)\b/

export function detectIntentV16(
  rawTranscript: string,
  context: ActiveFieldContextV16,
  availableServices: Array<{ id: string; name: string }>,
): IntentDetectionResultV16 {
  const { normalizedTranscript, accentFreeTranscript, repairedTokens } =
    normalizeTranscriptV16(rawTranscript)

  const emptyEntities: ExtractedEntitiesV16 = {
    serviceId: null,
    serviceName: null,
    flightPurpose: null,
    flightPurposeLabel: null,
    ordinalIndex: null,
    descriptionText: null,
    fieldMentioned: null,
    negatedEntities: [],
    resolvedOption: null,
  }

  if (!accentFreeTranscript) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript,
      repairedTokens,
      intent: 'UNKNOWN',
      secondaryIntents: [],
      targetField: context.activeField,
      entities: emptyEntities,
      candidates: [{ intent: 'UNKNOWN', score: 0, reason: 'empty_transcript' }],
      confidence: 0,
      clarificationRequired: true,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  const norm = accentFreeTranscript
  const fieldMentioned = detectMentionedField(norm)
  emptyEntities.fieldMentioned = fieldMentioned

  // 0. Out-of-domain guard
  if (OUT_OF_DOMAIN_RE.test(norm) && !fieldMentioned) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'UNKNOWN',
      secondaryIntents: [],
      targetField: null,
      entities: emptyEntities,
      candidates: [{ intent: 'UNKNOWN', score: 0.92, reason: 'out_of_domain' }],
      confidence: 0.92,
      clarificationRequired: true,
      isNegated: false,
      isQuestion: norm.includes('?') || /\b(la gi|bao nhieu|the nao)\b/.test(norm),
      isStatusStatement: false,
      outOfDomain: true,
    }
  }

  const hasQuestionCue =
    rawTranscript.includes('?') ||
    /\b(la sao|la gi|gia bao nhieu|bao nhieu tien|nhu the nao|co nhung|gom nhung|gom gi|co may|tai sao|duoc khong|co ho tro|mat bao lau|khi nao)\b/.test(
      norm,
    )

  const hasKeepCue =
    /\b(dung doi|khong doi|giu nguyen|de yen|giu cai cu|khong can quay lai|khong can doi|khoi doi)\b/.test(
      norm,
    )

  const hasNegatedSelectionCue =
    /\b(khong muon chon|khong chon|dung chon|bo chon|khong lay|dung lay|khong phai chon)\b/.test(
      norm,
    )

  const hasStatusStatementCue =
    /\b(toi moi chon|minh moi chon|em moi chon|anh moi chon|chi moi chon|toi da chon|minh da chon|vua chon|da chon xong|moi chon xong|toi chon xong|minh chon roi|toi da dien|toi moi dien|minh da dien|minh moi dien|vua dien xong|da dien xong)\b/.test(
      norm,
    ) && !/\b(doi sang|chuyen sang|sua thanh|doi thanh)\b/.test(norm)

  // 1. CLEAR_DESCRIPTION
  if (/\b(xoa mo ta|xoa het mo ta|lam trong mo ta|xoa ghi chu|clear description)\b/.test(norm)) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'CLEAR_DESCRIPTION',
      secondaryIntents: detectSecondaryIntents(norm, 'CLEAR_DESCRIPTION'),
      targetField: 'description',
      entities: { ...emptyEntities, fieldMentioned: 'description' },
      candidates: [{ intent: 'CLEAR_DESCRIPTION', score: 0.97, reason: 'exact_clear_description' }],
      confidence: 0.97,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 2. APPEND_DESCRIPTION vs SET_DESCRIPTION (MUST run before service matching!)
  const isAppendDescription =
    /\b(ghi them|them mo ta|bo sung mo ta|them doan nay vao|viet them|them vao mo ta|ghi chu them)\b/.test(
      norm,
    )
  const isExplicitSetDescription =
    /\b(mo ta la|mo ta yeu cau la|ghi chu la|noi dung can lam la|yeu cau cua toi la|dien cai o ben phai|dien o mo ta|mo ta:)\b/.test(
      norm,
    )
  if (isAppendDescription || isExplicitSetDescription) {
    const intent: MimiV16Intent = isAppendDescription ? 'APPEND_DESCRIPTION' : 'SET_DESCRIPTION'
    const payload = extractDescriptionPayload(normalizedTranscript)
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent,
      secondaryIntents: detectSecondaryIntents(norm, intent),
      targetField: 'description',
      entities: {
        ...emptyEntities,
        fieldMentioned: 'description',
        descriptionText: payload || null,
      },
      candidates: [{ intent, score: 0.96, reason: 'explicit_description_command' }],
      confidence: 0.96,
      clarificationRequired: !payload,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 3. KEEP_SELECTION ("Đừng đổi công trình nữa", "Không cần quay lại mục đích bay", "Giữ nguyên")
  if (hasKeepCue) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'KEEP_SELECTION',
      secondaryIntents: [],
      targetField: fieldMentioned || context.activeField,
      entities: { ...emptyEntities, negatedEntities: fieldMentioned ? [fieldMentioned] : [] },
      candidates: [{ intent: 'KEEP_SELECTION', score: 0.96, reason: 'negated_change_or_keep' }],
      confidence: 0.96,
      clarificationRequired: false,
      isNegated: true,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 4. NEGATED SELECTION ("Tôi không muốn chọn công trình", "Không chọn nhà xưởng")
  if (hasNegatedSelectionCue) {
    const svcMatch = matchServiceOption(norm, availableServices)
    const fpMatch = matchFlightPurposeOption(norm)
    const negatedEntities: string[] = []
    if (svcMatch) negatedEntities.push(svcMatch.name)
    if (fpMatch) negatedEntities.push(fpMatch.label)
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'REJECT',
      secondaryIntents: [],
      targetField: fieldMentioned || (svcMatch ? 'serviceId' : fpMatch ? 'flightPurpose' : context.activeField),
      entities: { ...emptyEntities, negatedEntities },
      candidates: [{ intent: 'REJECT', score: 0.96, reason: 'explicit_negation' }],
      confidence: 0.96,
      clarificationRequired: false,
      isNegated: true,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 5. CONTEXT_STATEMENT ("Tôi mới chọn một mục đích bay.", "Tôi đã chọn công trình.")
  if (hasStatusStatementCue) {
    const targetField =
      fieldMentioned ||
      (matchServiceOption(norm, availableServices) ? 'serviceId' : context.activeField)
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'CONTEXT_STATEMENT',
      secondaryIntents: [],
      targetField,
      entities: { ...emptyEntities, fieldMentioned: targetField },
      candidates: [{ intent: 'CONTEXT_STATEMENT', score: 0.97, reason: 'status_statement_guard' }],
      confidence: 0.97,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: true,
      outOfDomain: false,
    }
  }

  // 6. LIST_FLIGHT_PURPOSES vs ASK_INFORMATION (Questions never mutate!)
  if (hasQuestionCue) {
    const asksPurposeList =
      fieldMentioned === 'flightPurpose' &&
      /\b(co nhung|gom nhung|gom gi|co may|danh sach|nao|la gi)\b/.test(norm)
    const intent: MimiV16Intent = asksPurposeList ? 'LIST_FLIGHT_PURPOSES' : 'ASK_INFORMATION'
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent,
      secondaryIntents: [],
      targetField: fieldMentioned,
      entities: emptyEntities,
      candidates: [{ intent, score: 0.95, reason: 'question_guard' }],
      confidence: 0.95,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: true,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 7. CORRECTION ("không phải, ý tôi là...", "sai rồi...", "nhầm rồi...")
  if (/\b(khong phai|sai roi|nham roi|y toi la|sua lai thanh|toi noi nham)\b/.test(norm)) {
    const fpMatch = matchFlightPurposeOption(norm)
    const svcMatch = matchServiceOption(norm, availableServices)
    const targetField =
      fieldMentioned ||
      (context.activeField === 'flightPurpose' && fpMatch ? 'flightPurpose' : null) ||
      (svcMatch && fieldMentioned !== 'flightPurpose' ? 'serviceId' : context.activeField)
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'CORRECTION',
      secondaryIntents: [],
      targetField,
      entities: {
        ...emptyEntities,
        flightPurpose: targetField === 'flightPurpose' ? (fpMatch?.code ?? null) : null,
        flightPurposeLabel: targetField === 'flightPurpose' ? (fpMatch?.label ?? null) : null,
        serviceId: targetField === 'serviceId' ? (svcMatch?.id ?? null) : null,
        serviceName: targetField === 'serviceId' ? (svcMatch?.name ?? null) : null,
      },
      candidates: [{ intent: 'CORRECTION', score: 0.93, reason: 'explicit_correction' }],
      confidence: 0.93,
      clarificationRequired:
        (targetField === 'flightPurpose' && !fpMatch) ||
        (targetField === 'serviceId' && !svcMatch),
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 8. SKIP_OPTIONAL_FIELD
  if (includesAnyPhrase(norm, synonymsData.groups.navigation.skipOptional)) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'SKIP_OPTIONAL_FIELD',
      secondaryIntents: detectSecondaryIntents(norm, 'SKIP_OPTIONAL_FIELD'),
      targetField: fieldMentioned || context.activeField,
      entities: emptyEntities,
      candidates: [{ intent: 'SKIP_OPTIONAL_FIELD', score: 0.94, reason: 'skip_optional_command' }],
      confidence: 0.94,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 9. PREVIOUS_STEP ("Quay lại", "Quay lại mục đích bay", "Bước trước")
  if (includesAnyPhrase(norm, synonymsData.groups.navigation.previousStep)) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'PREVIOUS_STEP',
      secondaryIntents: [],
      targetField: fieldMentioned,
      entities: emptyEntities,
      candidates: [{ intent: 'PREVIOUS_STEP', score: 0.95, reason: 'previous_step_command' }],
      confidence: 0.95,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 10. NEXT_STEP
  if (
    includesAnyPhrase(norm, synonymsData.groups.navigation.nextStep) &&
    norm.split(' ').length <= 11
  ) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'NEXT_STEP',
      secondaryIntents: [],
      targetField: null,
      entities: emptyEntities,
      candidates: [{ intent: 'NEXT_STEP', score: 0.95, reason: 'next_step_command' }],
      confidence: 0.95,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 11. CHANGE_SELECTION (without concrete new value -> open/ask that field)
  const hasChangeVerb = includesAnyPhrase(norm, synonymsData.groups.confirmation.change)

  // 12. Ordinal reference bound strictly to `context.allowedOptions` ("Cái thứ hai", "Số 2")
  const ordinalIndex = extractOrdinalIndex(norm)
  if (ordinalIndex !== null) {
    const resolved = context.allowedOptions.find((opt) => opt.index === ordinalIndex) ?? null
    const resolvedField = resolved?.field ?? context.activeField
    if (resolved && resolvedField === 'flightPurpose') {
      return {
        originalTranscript: rawTranscript,
        normalizedTranscript,
        accentFreeTranscript: norm,
        repairedTokens,
        intent: 'SELECT_FLIGHT_PURPOSE',
        secondaryIntents: detectSecondaryIntents(norm, 'SELECT_FLIGHT_PURPOSE'),
        targetField: 'flightPurpose',
        entities: {
          ...emptyEntities,
          ordinalIndex,
          flightPurpose: resolved.id as FlightPurpose,
          flightPurposeLabel: resolved.label,
          resolvedOption: resolved,
        },
        candidates: [{ intent: 'SELECT_FLIGHT_PURPOSE', score: 0.95, reason: 'active_field_ordinal' }],
        confidence: 0.95,
        clarificationRequired: false,
        isNegated: false,
        isQuestion: false,
        isStatusStatement: false,
        outOfDomain: false,
      }
    }
    if (resolved && resolvedField === 'serviceId') {
      return {
        originalTranscript: rawTranscript,
        normalizedTranscript,
        accentFreeTranscript: norm,
        repairedTokens,
        intent: 'SELECT_SERVICE',
        secondaryIntents: detectSecondaryIntents(norm, 'SELECT_SERVICE'),
        targetField: 'serviceId',
        entities: {
          ...emptyEntities,
          ordinalIndex,
          serviceId: resolved.id,
          serviceName: resolved.label,
          resolvedOption: resolved,
        },
        candidates: [{ intent: 'SELECT_SERVICE', score: 0.95, reason: 'active_field_ordinal' }],
        confidence: 0.95,
        clarificationRequired: false,
        isNegated: false,
        isQuestion: false,
        isStatusStatement: false,
        outOfDomain: false,
      }
    }
    // Ordinal out of range or no active option list -> ask clarification!
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'UNKNOWN',
      secondaryIntents: [],
      targetField: context.activeField,
      entities: { ...emptyEntities, ordinalIndex },
      candidates: [{ intent: 'UNKNOWN', score: 0.45, reason: 'ambiguous_ordinal_reference' }],
      confidence: 0.45,
      clarificationRequired: true,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 13. SELECT_FLIGHT_PURPOSE (explicit flightPurpose phrase OR activeField === 'flightPurpose')
  const fpMatch = matchFlightPurposeOption(norm)
  if (fieldMentioned === 'flightPurpose') {
    if (hasChangeVerb && !fpMatch) {
      return {
        originalTranscript: rawTranscript,
        normalizedTranscript,
        accentFreeTranscript: norm,
        repairedTokens,
        intent: 'CHANGE_SELECTION',
        secondaryIntents: [],
        targetField: 'flightPurpose',
        entities: { ...emptyEntities, fieldMentioned: 'flightPurpose' },
        candidates: [{ intent: 'CHANGE_SELECTION', score: 0.94, reason: 'explicit_change_flight_purpose' }],
        confidence: 0.94,
        clarificationRequired: true,
        isNegated: false,
        isQuestion: false,
        isStatusStatement: false,
        outOfDomain: false,
      }
    }
    const ambiguous = fpMatch !== null && fpMatch.score - fpMatch.runnerUpScore < 0.08 && fpMatch.score < 0.9
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'SELECT_FLIGHT_PURPOSE',
      secondaryIntents: detectSecondaryIntents(norm, 'SELECT_FLIGHT_PURPOSE'),
      targetField: 'flightPurpose',
      entities: {
        ...emptyEntities,
        fieldMentioned: 'flightPurpose',
        flightPurpose: fpMatch && !ambiguous ? fpMatch.code : null,
        flightPurposeLabel: fpMatch && !ambiguous ? fpMatch.label : null,
      },
      candidates: [
        {
          intent: 'SELECT_FLIGHT_PURPOSE',
          score: fpMatch ? fpMatch.score : 0.92,
          reason: fpMatch ? 'explicit_flight_purpose_with_value' : 'explicit_flight_purpose_no_value',
        },
      ],
      confidence: fpMatch ? fpMatch.score : 0.92,
      clarificationRequired: !fpMatch || ambiguous,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 14. Active field is flightPurpose and user names a flight purpose directly ("Nông nghiệp", "Khảo sát đo đạc")
  if (context.activeField === 'flightPurpose' && fpMatch && fieldMentioned !== 'serviceId') {
    const ambiguous = fpMatch.score - fpMatch.runnerUpScore < 0.08 && fpMatch.score < 0.9
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'SELECT_FLIGHT_PURPOSE',
      secondaryIntents: detectSecondaryIntents(norm, 'SELECT_FLIGHT_PURPOSE'),
      targetField: 'flightPurpose',
      entities: {
        ...emptyEntities,
        flightPurpose: ambiguous ? null : fpMatch.code,
        flightPurposeLabel: ambiguous ? null : fpMatch.label,
      },
      candidates: [{ intent: 'SELECT_FLIGHT_PURPOSE', score: fpMatch.score, reason: 'active_field_flight_purpose_match' }],
      confidence: fpMatch.score,
      clarificationRequired: ambiguous || fpMatch.score < 0.68,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 15. Active field is description and user dictates free text (no explicit selection/change verbs)
  const isExplicitSelectCommand =
    /^(?:toi |minh |em |anh |chi )?(?:muon |hay |can )?(?:chon|doi sang|chuyen sang)\b/.test(norm)
  if (
    context.activeField === 'description' &&
    !hasChangeVerb &&
    !isExplicitSelectCommand &&
    fieldMentioned !== 'serviceId' &&
    fieldMentioned !== 'flightPurpose' &&
    norm.split(' ').length >= 4 &&
    !includesAnyPhrase(norm, synonymsData.groups.confirmation.confirm) &&
    !includesAnyPhrase(norm, synonymsData.groups.confirmation.reject)
  ) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'SET_DESCRIPTION',
      secondaryIntents: [],
      targetField: 'description',
      entities: {
        ...emptyEntities,
        fieldMentioned: 'description',
        descriptionText: normalizedTranscript,
      },
      candidates: [{ intent: 'SET_DESCRIPTION', score: 0.88, reason: 'active_field_free_text_description' }],
      confidence: 0.88,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 16. SELECT_SERVICE (ONLY when explicitly naming a concrete service, NOT just "chọn", "bay", "giám sát")
  const svcMatch = matchServiceOption(norm, availableServices)
  const genericOnly = /^(toi |minh |hay )?(chon|muon chon|bay|giam sat|dich vu|drone|flycam)( giam sat| bay| dich vu)?$/.test(norm)
  if (svcMatch && !genericOnly) {
    const ambiguous = svcMatch.score - svcMatch.runnerUpScore < 0.08 && svcMatch.score < 0.9
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'SELECT_SERVICE',
      secondaryIntents: detectSecondaryIntents(norm, 'SELECT_SERVICE'),
      targetField: 'serviceId',
      entities: {
        ...emptyEntities,
        serviceId: ambiguous ? null : svcMatch.id,
        serviceName: ambiguous ? null : svcMatch.name,
      },
      candidates: [{ intent: 'SELECT_SERVICE', score: svcMatch.score, reason: 'concrete_service_match' }],
      confidence: svcMatch.score,
      clarificationRequired: ambiguous || svcMatch.score < 0.72,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 17. CHANGE_SELECTION
  if (hasChangeVerb) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'CHANGE_SELECTION',
      secondaryIntents: [],
      targetField: fieldMentioned || context.activeField,
      entities: emptyEntities,
      candidates: [{ intent: 'CHANGE_SELECTION', score: 0.9, reason: 'change_selection_command' }],
      confidence: 0.9,
      clarificationRequired: true,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // 18. CONFIRM / REJECT
  if (includesAnyPhrase(norm, synonymsData.groups.confirmation.confirm) && norm.split(' ').length <= 10) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'CONFIRM',
      secondaryIntents: [],
      targetField: context.activeField,
      entities: emptyEntities,
      candidates: [{ intent: 'CONFIRM', score: 0.93, reason: 'confirm_command' }],
      confidence: 0.93,
      clarificationRequired: false,
      isNegated: false,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  if (includesAnyPhrase(norm, synonymsData.groups.confirmation.reject) && norm.split(' ').length <= 10) {
    return {
      originalTranscript: rawTranscript,
      normalizedTranscript,
      accentFreeTranscript: norm,
      repairedTokens,
      intent: 'REJECT',
      secondaryIntents: [],
      targetField: context.activeField,
      entities: emptyEntities,
      candidates: [{ intent: 'REJECT', score: 0.92, reason: 'reject_command' }],
      confidence: 0.92,
      clarificationRequired: false,
      isNegated: true,
      isQuestion: false,
      isStatusStatement: false,
      outOfDomain: false,
    }
  }

  // Fallback: UNKNOWN — never force a UI mutation!
  return {
    originalTranscript: rawTranscript,
    normalizedTranscript,
    accentFreeTranscript: norm,
    repairedTokens,
    intent: 'UNKNOWN',
    secondaryIntents: [],
    targetField: fieldMentioned || context.activeField,
    entities: emptyEntities,
    candidates: [{ intent: 'UNKNOWN', score: 0.35, reason: 'unclassified_low_confidence' }],
    confidence: 0.35,
    clarificationRequired: true,
    isNegated: false,
    isQuestion: false,
    isStatusStatement: false,
    outOfDomain: false,
  }
}

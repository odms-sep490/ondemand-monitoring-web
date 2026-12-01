/**
 * MiMi AI V22 — Contextual Vietnamese STT Correction & Phonetic Entity Resolution Engine
 *
 * Pipeline stage:
 *   Raw Transcript -> Contextual STT Correction (using pendingField, step, lastQuestion, phonetic similarity, HCMC lexicon)
 *
 * Rules:
 *   - NEVER runs blind global replace-all across unrelated contexts.
 *   - Preserves `rawTranscript` for full audit/debugging.
 *   - NEVER silently alters dates, phone numbers, coordinates, or areas when ambiguous.
 *   - Marks medium-confidence phonetic entity recoveries with `requiresConfirmation: true`
 *     (e.g. "Nhà Quang nói sinh viên" -> candidate "Nhà Văn hóa Sinh viên", asks short confirmation).
 */
import type { FormState, Step } from '../types'

export interface SttCorrectionCandidateV22 {
  from: string
  to: string
  reason: string
  confidence: number
  requiresConfirmation: boolean
}

export interface SttCorrectionResultV22 {
  rawTranscript: string
  normalizedTranscript: string
  corrections: SttCorrectionCandidateV22[]
  confidence: number
  requiresConfirmation: boolean
  confirmationQuestionVi?: string
  recoveredLocationCandidate?: string
}

export interface SttCorrectionContextV22 {
  currentStep: Step
  pendingField?: keyof FormState | null
  lastAssistantQuestion?: string
  lastMentionedLocation?: string | null
  selectedLocation?: string | null
}

const KNOWN_HCMC_LANDMARKS_V22 = [
  'Nhà Văn hóa Sinh viên',
  'Làng Đại học Quốc gia',
  'Đại học FPT TP.HCM',
  'Đại học Bách khoa TP.HCM',
  'Khu du lịch Suối Tiên',
  'Chợ Bến Thành',
  'Landmark 81',
  'Bến xe Miền Đông',
  'Khu Công nghệ cao TP.HCM',
  'Công viên phần mềm Quang Trung',
  'Khu công nghiệp Tân Bình',
  'Aeon Mall Tân Phú',
  'Thành phố Thủ Đức',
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

/** Vietnamese phonetic skeleton collapsing common regional/STT confusions (ph/kh, tr/ch, s/x, d/r/gi, v/q/h, n/nh). */
function viPhoneticKey(s: string): string {
  return stripAccents(s)
    .replace(/\bph/g, 'kh')
    .replace(/\btr/g, 'ch')
    .replace(/\bx/g, 's')
    .replace(/\bgi/g, 'd')
    .replace(/\br/g, 'd')
    .replace(/nh\b/g, 'n')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenSimilarity(a: string, b: string): number {
  const ta = new Set(a.split(' ').filter(Boolean))
  const tb = new Set(b.split(' ').filter(Boolean))
  if (ta.size === 0 || tb.size === 0) return 0
  let inter = 0
  for (const t of ta) {
    if (tb.has(t)) inter += 1
  }
  return (2 * inter) / (ta.size + tb.size)
}

function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i += 1) dp[i][0] = i
  for (let j = 0; j <= n; j += 1) dp[0][j] = j
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + c)
    }
  }
  return dp[m][n]
}

export function correctVietnameseSttContextuallyV22(
  rawTranscript: string,
  ctx: SttCorrectionContextV22,
): SttCorrectionResultV22 {
  const raw = (rawTranscript ?? '').trim()
  if (!raw) {
    return {
      rawTranscript: raw,
      normalizedTranscript: '',
      corrections: [],
      confidence: 1,
      requiresConfirmation: false,
    }
  }

  let text = raw
  const norm = stripAccents(raw)
  const corrections: SttCorrectionCandidateV22[] = []
  let requiresConfirmation = false
  let confirmationQuestionVi: string | undefined
  let recoveredLocationCandidate: string | undefined

  const qNorm = stripAccents(ctx.lastAssistantQuestion ?? '')
  const askingOptionalOrAttachment =
    ctx.pendingField === 'attachments' ||
    ctx.pendingField === 'areaFiles' ||
    ctx.pendingField === 'accessNotes' ||
    /\b(dinh kem|ban ve|anh khu vuc|khong bat buoc|bo qua)\b/.test(qNorm)

  // ── 1. Phonetic short-answer recovery under pending optional/yes-no question ──
  // Case 01: "Phong cần" -> "Không cần" (ph <-> kh confusion in Vietnamese STT)
  if (askingOptionalOrAttachment && /^(phong can|khong can|ko can|hong can|khong con)\b/.test(norm) && /^phong can/.test(norm)) {
    text = 'Không cần'
    corrections.push({
      from: raw,
      to: 'Không cần',
      reason: 'phonetic_ph_kh_under_optional_question',
      confidence: 0.91,
      requiresConfirmation: false,
    })
  } else if (/^phong can[.!?]*$/.test(norm)) {
    // Without explicit optional question context -> still recognize phonetic candidate, ask short confirmation
    text = 'Không cần'
    requiresConfirmation = true
    confirmationQuestionVi = 'Bạn muốn nói "Không cần" để bỏ qua mục này đúng hông?'
    corrections.push({
      from: raw,
      to: 'Không cần',
      reason: 'phonetic_ph_kh_low_context',
      confidence: 0.72,
      requiresConfirmation: true,
    })
  }

  // ── 2. Step 2 / Map contextual STT repairs ("khoan hình chữ nhật vào khâu đó", "hình chử nhựt", "hai héc") ──
  const mapContext =
    ctx.currentStep === 2 ||
    ctx.pendingField === 'coverageArea' ||
    ctx.pendingField === 'address' ||
    /\b(hinh chu nhat|hinh chu nhut|hinh tron|da giac|vung|ban do|hecta|het ta|hec)\b/.test(norm)

  if (mapContext) {
    const mapRules: Array<{ rx: RegExp; to: string; fromLabel: string; reason: string }> = [
      { rx: /\bkhoan\s+(?=(?:vùng|hình|khu|tròn|chữ\s+nhật|đa\s+giác|\d))/gi, to: 'khoanh ', fromLabel: 'khoan', reason: 'stt_coda_n_nh_map_context' },
      { rx: /\bkhâu\s+đó\b/gi, to: 'khu đó', fromLabel: 'khâu đó', reason: 'stt_vowel_khau_khu_map_context' },
      { rx: /\bhình\s+chử\s+nhựt\b/gi, to: 'hình chữ nhật', fromLabel: 'hình chử nhựt', reason: 'regional_south_rectangle' },
      { rx: /\b(hai|ba|bon|nam|mot|\d+(?:[.,]\d+)?)\s+héc\b(?!\s*ta)/gi, to: '$1 hecta', fromLabel: 'héc', reason: 'short_hecta_unit' },
      { rx: /\bhét\s*ta\b/gi, to: 'hecta', fromLabel: 'hét ta', reason: 'stt_hecta_homophone' },
      { rx: /\bthủ\s+đứt\b/gi, to: 'Thủ Đức', fromLabel: 'Thủ đứt', reason: 'stt_thu_duc_coda' },
    ]
    for (const rule of mapRules) {
      if (rule.rx.test(text)) {
        text = text.replace(rule.rx, rule.to)
        corrections.push({
          from: rule.fromLabel,
          to: rule.to.trim(),
          reason: rule.reason,
          confidence: 0.94,
          requiresConfirmation: false,
        })
      }
    }
  }

  // ── 3. Fuzzy / Phonetic HCMC Landmark Recovery (e.g. "Nhà Quang nói sinh viên" -> "Nhà Văn hóa Sinh viên") ──
  const normAfter = stripAccents(text)
  const isPureLocationStepOrMention =
    ctx.currentStep === 2 ||
    ctx.pendingField === 'address' ||
    Boolean(ctx.lastMentionedLocation) ||
    /\b(nha|sinh vien|dai hoc|cho|cong vien|khu cong|ben xe|landmark|aeon)\b/.test(normAfter)

  if (isPureLocationStepOrMention && normAfter.split(' ').length >= 3 && normAfter.split(' ').length <= 10) {
    const queryPhon = viPhoneticKey(normAfter)
    const candidatePool = [
      ...(ctx.lastMentionedLocation ? [ctx.lastMentionedLocation] : []),
      ...KNOWN_HCMC_LANDMARKS_V22,
    ]
    let bestLandmark = ''
    let bestScore = 0

    for (const lm of candidatePool) {
      const lmNorm = stripAccents(lm)
      if (normAfter.includes(lmNorm)) {
        bestLandmark = ''
        bestScore = 0
        break // Already exact! No noisy repair needed.
      }
      const lmPhon = viPhoneticKey(lmNorm)
      const tokSim = tokenSimilarity(queryPhon, lmPhon)
      const dist = editDistance(queryPhon, lmPhon)
      const charSim = 1 - dist / Math.max(queryPhon.length, lmPhon.length, 1)
      const score = 0.55 * charSim + 0.45 * tokSim + (ctx.lastMentionedLocation === lm ? 0.12 : 0)
      if (score > bestScore) {
        bestScore = score
        bestLandmark = lm
      }
    }

    // Medium-to-high phonetic match on corrupted transcript ("Nhà Quang nói sinh viên" -> "Nhà Văn hóa Sinh viên")
    if (bestLandmark && bestScore >= 0.56) {
      recoveredLocationCandidate = bestLandmark
      requiresConfirmation = true
      confirmationQuestionVi = `Bạn muốn MiMi tìm "${bestLandmark}" đúng hông?`
      corrections.push({
        from: raw,
        to: bestLandmark,
        reason: 'phonetic_fuzzy_landmark_recovery',
        confidence: Math.round(bestScore * 100) / 100,
        requiresConfirmation: true,
      })
    }
  }

  const avgConf =
    corrections.length === 0
      ? 1
      : Math.round((corrections.reduce((s, c) => s + c.confidence, 0) / corrections.length) * 100) / 100

  return {
    rawTranscript: raw,
    normalizedTranscript: text.replace(/\s+/g, ' ').trim(),
    corrections,
    confidence: avgConf,
    requiresConfirmation,
    confirmationQuestionVi,
    recoveredLocationCandidate,
  }
}

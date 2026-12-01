/**
 * MiMi AI V19 — Vietnamese Speech Transcript Normalization Engine
 *
 * Cleans spoken Vietnamese filler words ("ờ", "ừm", "à", "giúp cho tôi là") and repairs
 * high-confidence contextual STT homophones (e.g. "đồng Tây Nam Bắc" -> "Đông, Tây, Nam và Bắc"),
 * while STRICTLY preserving proper nouns, addresses, phone numbers, coordinates, areas, and dates.
 */

export interface SpeechNormalizationResultV19 {
  raw: string
  normalized: string
  removedFillers: string[]
  appliedRepairs: Array<{ from: string; to: string }>
  containsProtectedEntity: boolean
}

const PROTECTED_PATTERNS = [
  /\b(0|\+84)\d{8,10}\b/, // VN phone numbers
  /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/, // Dates
  /\b\d+(?:[.,]\d+)?\s*(?:ha|hecta|héc ta|m²|m2|km²|km2|m|mét|km)\b/i, // Areas & distances
  /\b10\.\d{3,}\b/, // HCMC latitudes
  /\b106\.\d{3,}\b/, // HCMC longitudes
]

const FILLER_PREFIX_PATTERNS: Array<{ rx: RegExp; label: string }> = [
  { rx: /^\s*(?:ờ+|ừm+|à+|ủa|nè|dạ|thưa|alo)\s*[,.:]?\s*/gi, label: 'filler_interjection' },
  { rx: /^\s*(?:giúp\s+(?:cho\s+)?(?:tôi|mình|em)\s+là|ghi\s+giúp\s+(?:tôi|mình)\s+là|điền\s+giúp\s+(?:tôi|mình)\s+là)\s*/i, label: 'filler_helper_prefix' },
  { rx: /\b(?:ờ+|ừm+|à\s+ờ)\b\s*/gi, label: 'inline_hesitation' },
]

const SAFE_CONTEXT_REPAIRS: Array<{ rx: RegExp; replacement: string; from: string; to: string }> = [
  {
    rx: /\b4\s+hướng\s+đồng\s+tây\s+nam\s+bắc\b/gi,
    replacement: 'bốn hướng Đông, Tây, Nam và Bắc',
    from: '4 hướng đồng Tây Nam Bắc',
    to: 'bốn hướng Đông, Tây, Nam và Bắc',
  },
  {
    rx: /\bhướng\s+đồng\s+và\s+tây\b/gi,
    replacement: 'hướng Đông và Tây',
    from: 'hướng đồng và Tây',
    to: 'hướng Đông và Tây',
  },
  {
    rx: /\bđồng\s+tây\s+nam\s+bắc\b/gi,
    replacement: 'Đông, Tây, Nam và Bắc',
    from: 'đồng Tây Nam Bắc',
    to: 'Đông, Tây, Nam và Bắc',
  },
  {
    rx: /\bgiám\s+sát\s+công\s+chình\b/gi,
    replacement: 'giám sát công trình',
    from: 'giám sát công chình',
    to: 'giám sát công trình',
  },
  {
    rx: /\bkiểm\s+tra\s+nhà\s+sưởng\b/gi,
    replacement: 'kiểm tra nhà xưởng',
    from: 'kiểm tra nhà sưởng',
    to: 'kiểm tra nhà xưởng',
  },
  {
    rx: /\bgiám\s+sát\s+dừng\b/gi,
    replacement: 'giám sát rừng',
    from: 'giám sát dừng',
    to: 'giám sát rừng',
  },
  {
    rx: /\bmục\s+đích\s+bây\b/gi,
    replacement: 'mục đích bay',
    from: 'mục đích bây',
    to: 'mục đích bay',
  },
  {
    rx: /\bhét\s*ta\b/gi,
    replacement: 'hecta',
    from: 'hét ta',
    to: 'hecta',
  },
]

export function normalizeVietnameseSpeechV19(raw: string): SpeechNormalizationResultV19 {
  const original = (raw ?? '').trim()
  if (!original) {
    return { raw: '', normalized: '', removedFillers: [], appliedRepairs: [], containsProtectedEntity: false }
  }

  const containsProtectedEntity = PROTECTED_PATTERNS.some((p) => p.test(original))
  let text = original
  const removedFillers: string[] = []
  const appliedRepairs: Array<{ from: string; to: string }> = []

  // Strip fillers safely
  for (const { rx, label } of FILLER_PREFIX_PATTERNS) {
    const next = text.replace(rx, ' ').replace(/\s+/g, ' ').trim()
    if (next !== text && next.length > 0) {
      removedFillers.push(label)
      text = next
    }
  }

  // Apply only high-confidence contextual STT repairs (never touch phone numbers/dates/coords/proper street names)
  for (const rule of SAFE_CONTEXT_REPAIRS) {
    if (rule.rx.test(text)) {
      text = text.replace(rule.rx, rule.replacement)
      appliedRepairs.push({ from: rule.from, to: rule.to })
    }
  }

  text = text.replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim()
  return {
    raw: original,
    normalized: text,
    removedFillers,
    appliedRepairs,
    containsProtectedEntity,
  }
}

/** Formats a clean, filler-free description sentence ready for the textarea. */
export function cleanDescriptionTextV19(raw: string): string {
  const { normalized } = normalizeVietnameseSpeechV19(raw)
  if (!normalized) return ''
  const capitalized = normalized.charAt(0).toUpperCase() + normalized.slice(1)
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`
}

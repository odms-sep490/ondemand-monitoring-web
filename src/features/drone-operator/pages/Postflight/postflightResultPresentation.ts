import type { Language } from '../../../../shared/i18n/languageStore'

const criteria: Record<string, { en: string; vi: string }> = {
  a1: { en: 'Airframe condition', vi: 'Tình trạng thân máy' },
  a2: { en: 'Frame and landing gear', vi: 'Khung máy và càng hạ cánh' },
  p1: { en: 'Motors', vi: 'Động cơ' },
  p2: { en: 'Propellers', vi: 'Cánh quạt' },
  e1: { en: 'Landing battery', vi: 'Mức pin khi hạ cánh' },
  e2: { en: 'Camera and payload', vi: 'Camera và thiết bị mang theo' },
  e3: { en: 'GPS positioning', vi: 'Định vị GPS' },
  e4: { en: 'Battery handling safety', vi: 'An toàn xử lý pin' },
  d1: { en: 'Communication logs', vi: 'Nhật ký liên lạc' },
}

/** Translate only recognized defaults; admin-authored criterion names stay intact. */
export function postflightResultLabel(
  item: { checkType?: string | null; checkName?: string | null },
  lang: Language,
): string | undefined {
  const name = item.checkName?.trim()
  const code = item.checkType?.trim().toLowerCase()
  const known = (code ? criteria[code] : undefined) ?? Object.values(criteria).find(
    entry => entry.en.toLowerCase() === name?.toLowerCase() || entry.vi === name,
  )
  if (known && (!name || name.toLowerCase() === known.en.toLowerCase() || name === known.vi)) {
    return known[lang]
  }
  return name || item.checkType || undefined
}

/** Backend-generated messages are translated exactly, without rewriting free-text notes. */
export function postflightResultMessage(message: string | null | undefined, lang: Language): string | undefined {
  if (!message) return undefined
  const messages: Record<string, { en: string; vi: string }> = {
    'Post-flight inspection passed': { en: 'Post-flight inspection passed', vi: 'Kiểm tra sau bay đạt yêu cầu' },
    'Post-flight inspection failed': { en: 'Post-flight inspection failed', vi: 'Kiểm tra sau bay không đạt yêu cầu' },
    'Post-flight inspection warning': { en: 'Post-flight inspection warning', vi: 'Kiểm tra sau bay có cảnh báo' },
  }
  const known = messages[message.trim()]
  if (known) return known[lang]
  const battery = /^Landing battery (\d+(?:\.\d+)?)%$/.exec(message.trim())
  if (battery) return lang === 'vi'
    ? `Mức pin khi hạ cánh: ${battery[1].replace('.', ',')}%`
    : `Landing battery: ${battery[1]}%`
  return message
}

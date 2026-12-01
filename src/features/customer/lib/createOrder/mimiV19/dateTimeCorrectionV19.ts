/**
 * MiMi AI V19 — Natural Vietnamese Date & Time Correction Engine (Asia/Ho_Chi_Minh)
 *
 * Handles:
 *   - "Dời sang ngày mai", "Đổi qua thứ sáu", "Lùi lại một ngày", "Không phải tuần này, tuần sau"
 *   - "Đổi sang buổi sáng", "Đổi sang buổi chiều", "Sớm hơn hai tiếng", "Trễ hơn 30 phút"
 *   - "Giữ ngày, đổi giờ", "Giữ giờ, đổi ngày"
 * Validates against past dates and business lead-time rules without silently picking unapproved slots.
 */

export interface PreferredTimeSlotV19 {
  id: string
  label: string
}

export interface ScheduleCorrectionResultV19 {
  handled: boolean
  nextDateFrom?: string
  nextTimeId?: string
  changedDate: boolean
  changedTime: boolean
  valid: boolean
  errorVi?: string
  summaryVi: string
}

function stripAccents(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Returns today's YYYY-MM-DD in Asia/Ho_Chi_Minh (UTC+7). */
export function todayHcmIso(now: Date = new Date()): string {
  const hcmMs = now.getTime() + 7 * 60 * 60 * 1000
  const d = new Date(hcmMs)
  return d.toISOString().slice(0, 10)
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return dt.toISOString().slice(0, 10)
}

function nextWeekdayIso(baseIso: string, targetDow: number, forceNextWeek: boolean): string {
  const [y, m, d] = baseIso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const curDow = dt.getUTCDay() // 0=Sun..6=Sat
  let diff = (targetDow - curDow + 7) % 7
  if (diff === 0) diff = 7
  if (forceNextWeek && diff < 7) diff += 7
  return addDaysIso(baseIso, diff)
}

export function parseAndApplyScheduleCorrectionV19(
  utterance: string,
  current: {
    preferredDateFrom: string
    preferredTimeId: string
    preferredTimes: PreferredTimeSlotV19[]
    minLeadDays?: number
    now?: Date
  },
): ScheduleCorrectionResultV19 {
  const norm = stripAccents(utterance)
  // CRITICAL GUARD (V22 Case 03): Never parse geometry phrases ("hình chữ nhật", "khoanh ... chữ nhật", "12 hecta") as Sunday / flight date!
  if (/\bhinh\s+chu\s+nh[au]t\b/.test(norm) || (/\b(khoan|khoanh|ve|vung|ban do|hecta|ha|m2|km2|ban kinh|duong kinh)\b/.test(norm) && !/\b(ngay bay|lich bay|doi ngay|doi lich|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|tuan sau|buoi sang|buoi chieu)\b/.test(norm))) {
    return { handled: false, changedDate: false, changedTime: false, valid: true, summaryVi: '' }
  }
  const today = todayHcmIso(current.now)
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(current.preferredDateFrom) ? current.preferredDateFrom : today
  const minLeadDays = current.minLeadDays ?? 7
  const minValidDate = addDaysIso(today, minLeadDays)

  const keepDate = /\b(giu ngay|khong doi ngay|dung doi ngay)\b/.test(norm)
  const keepTime = /\b(giu gio|khong doi gio|dung doi gio)\b/.test(norm)

  let nextDateFrom: string | undefined
  let nextTimeId: string | undefined

  // ── 1. Date parsing (unless explicitly keepDate) ──
  if (!keepDate) {
    // Explicit DD/MM/YYYY or YYYY-MM-DD
    const isoMatch = norm.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/)
    const vnDateMatch = norm.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/)
    if (isoMatch) {
      nextDateFrom = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
    } else if (vnDateMatch) {
      const dd = vnDateMatch[1].padStart(2, '0')
      const mm = vnDateMatch[2].padStart(2, '0')
      const yyyy = vnDateMatch[3] || today.slice(0, 4)
      nextDateFrom = `${yyyy}-${mm}-${dd}`
    } else if (/\bngay mai\b/.test(norm)) {
      nextDateFrom = addDaysIso(today, 1)
    } else if (/\bngay mot\b/.test(norm)) {
      nextDateFrom = addDaysIso(today, 2)
    } else if (/\blui lai\s*(1|mot)\s*ngay\b/.test(norm)) {
      nextDateFrom = addDaysIso(baseDate, -1)
    } else if (/\b(doi them|lui them|tang them|sau)\s*(1|mot)\s*ngay\b/.test(norm)) {
      nextDateFrom = addDaysIso(baseDate, 1)
    } else if (/\btuan sau\b/.test(norm) && !/\bthu\s+(hai|ba|tu|bon|nam|sau|bay|2|3|4|5|6|7)\b/.test(norm)) {
      nextDateFrom = addDaysIso(baseDate, 7)
    } else {
      const dowMap: Array<[RegExp, number]> = [
        [/\bthu\s+(hai|2)\b/, 1],
        [/\bthu\s+(ba|3)\b/, 2],
        [/\bthu\s+(tu|bon|4)\b/, 3],
        [/\bthu\s+(nam|5)\b/, 4],
        [/\bthu\s+(sau|6)\b/, 5],
        [/\bthu\s+(bay|7)\b/, 6],
        [/\bchu nhat\b/, 0],
      ]
      for (const [rx, dow] of dowMap) {
        if (rx.test(norm)) {
          nextDateFrom = nextWeekdayIso(baseDate, dow, /\btuan sau\b/.test(norm))
          break
        }
      }
    }
  }

  // ── 2. Time slot parsing (unless explicitly keepTime) ──
  // NOTE: Never match bare "sang" (which means "to/into" in "đổi sang ..."); require "buoi sang" / "sang som" / "som hon".
  if (!keepTime && current.preferredTimes.length > 0) {
    const pickSlot = (kw: RegExp) => current.preferredTimes.find((t) => kw.test(stripAccents(t.label)))?.id
    if (/\b(buoi sang|sang som|vao sang|som hon)\b/.test(norm)) {
      nextTimeId = pickSlot(/\b(sang|morning|0[6-9]:|1[01]:)\b/) ?? current.preferredTimes[0]?.id
    } else if (/\b(buoi chieu|chieu muon|vao chieu|tre hon)\b/.test(norm)) {
      nextTimeId =
        pickSlot(/\b(chieu|afternoon|1[3-7]:)\b/) ??
        current.preferredTimes[Math.min(1, current.preferredTimes.length - 1)]?.id
    } else if (/\b(buoi trua|giua trua)\b/.test(norm)) {
      nextTimeId = pickSlot(/\b(trua|1[12]:)\b/) ?? current.preferredTimes[0]?.id
    }
  }

  if (!nextDateFrom && !nextTimeId) {
    return { handled: false, changedDate: false, changedTime: false, valid: true, summaryVi: '' }
  }

  // Validate date against past & minimum lead time (never silently pick another unapproved date!)
  if (nextDateFrom) {
    if (nextDateFrom < today) {
      return {
        handled: true,
        changedDate: false,
        changedTime: false,
        valid: false,
        errorVi: `Ngày ${nextDateFrom} đã qua mất rồi ạ. Bạn chọn ngày mới từ ${minValidDate} trở đi giúp MiMi nhé!`,
        summaryVi: `Ngày ${nextDateFrom} đã qua mất rồi ạ. Bạn chọn ngày mới từ ${minValidDate} trở đi giúp MiMi nhé!`,
      }
    }
    if (nextDateFrom < minValidDate) {
      return {
        handled: true,
        changedDate: false,
        changedTime: false,
        valid: false,
        errorVi: `Hệ thống cần đặt lịch trước tối thiểu ${minLeadDays} ngày (sớm nhất là ${minValidDate}) để chuẩn bị phép bay ạ. Bạn có muốn dời sang ${minValidDate} không?`,
        summaryVi: `Hệ thống cần đặt lịch trước tối thiểu ${minLeadDays} ngày (sớm nhất là ${minValidDate}) để chuẩn bị phép bay ạ. Bạn có muốn dời sang ${minValidDate} không?`,
      }
    }
  }

  const parts: string[] = []
  if (nextDateFrom) parts.push(`ngày bay sang ${nextDateFrom}`)
  if (nextTimeId) {
    const label = current.preferredTimes.find((t) => t.id === nextTimeId)?.label ?? nextTimeId
    parts.push(`khung giờ sang ${label}`)
  }

  return {
    handled: true,
    nextDateFrom,
    nextTimeId,
    changedDate: Boolean(nextDateFrom && nextDateFrom !== current.preferredDateFrom),
    changedTime: Boolean(nextTimeId && nextTimeId !== current.preferredTimeId),
    valid: true,
    summaryVi: `MiMi đã cập nhật ${parts.join(' và ')} rồi nè!`,
  }
}

import type { AgentChecklistActions } from './orderActionAgent'
import type { FormState } from './types'

const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim()

const DIGITS: Record<string, string> = {
  khong: '0', mot: '1', hai: '2', ba: '3', bon: '4', tu: '4', nam: '5', lam: '5', sau: '6', bay: '7', tam: '8', chin: '9',
}

/** "không chín không một …" -> "0901…", only for a run long enough to be a phone number. */
function spokenDigits(text: string) {
  const words = text.split(/\s+/)
  const out: string[] = []
  for (let i = 0; i < words.length; ) {
    let run = ''
    let j = i
    while (j < words.length) {
      const word = plain(words[j]).replace(/[.,!?]+$/, '')
      const digit = DIGITS[word] ?? (/^\d+$/.test(word) ? word : undefined)
      if (digit === undefined) break
      run += digit
      j += 1
    }
    if (run.length >= 9 && j - i > 1) {
      out.push(run)
      i = j
    } else {
      out.push(words[i])
      i += 1
    }
  }
  return out.join(' ')
}

const GENERIC = new Set(['giam', 'sat', 'kiem', 'tra', 'dich', 'vu', 'goi'])
// Matched with tone marks: without them "dùng" and "dựng" are indistinguishable from "đừng".
const isNegated = (spoken: string) =>
  /(?:^|\s)(?:không|đừng|chưa|khỏi)(?=[\s.,!?]|$)/.test(spoken.normalize('NFC').toLowerCase())

const isQuestion = (spoken: string) => {
  const raw = spoken.normalize('NFC').toLowerCase().trim()
  return (
    /\?/.test(raw) ||
    /^nếu\s.*\s(?:thì|sao|ai|gì)(?=\s|[.!]|$)/.test(raw) ||
    /(?:^|\s)(?:bao nhiêu|bao lâu|bao giờ|khi nào|là gì|làm sao|thế nào|ra sao|tại sao|vì sao|khác gì)(?=[\s.,!]|$)/.test(raw) ||
    /(?:^|\s)(?:có|được|phải|cần)\s.*(?:^|\s)không[.!]*$/.test(raw) ||
    /(?:\s(?:chưa|hả|sao|hông|gì|vậy ta))[.!]*$/.test(raw)
  )
}

const NOT_A_NAME = /(?:^|\s)(?:bay|drone|dịch vụ|gói|giá|không|chưa|muốn|cần|kết quả|hỏi|vùng|khoanh|mô tả|đổi|sửa|bỏ|xong|được)(?=\s|$)/

/**
 * Last check before a voice turn is written to the form. Layers that wait for free text tend to store
 * whatever is said next, so questions and statements about another field are put back here.
 */
export function rejectFreeTextBleed(spoken: string, before: FormState, after: FormState): FormState {
  const text = plain(spoken)
  const question = isQuestion(spoken)
  let next = after
  const restore = (field: 'description' | 'accessNotes' | 'siteContactName') => {
    next = { ...next, [field]: before[field] }
  }
  // "Mình là nhà thầu thi công" states a role; the word "thi công" is not a request to switch service.
  const role = /^(?:toi|minh|em|ben (?:toi|minh)) (?:la|thuoc) (?:chu|nha thau|don vi|nguoi duoc uy quyen|tu van)/.test(text)
  if (role && after.serviceId !== before.serviceId) next = { ...next, serviceId: before.serviceId }
  if (after.description !== before.description && !/\b(?:mo ta|noi dung)\b/.test(text)) {
    const aboutAnotherField =
      role ||
      /\d{9,}/.test(text.replace(/[ .()-]/g, '')) ||
      /\b(?:nguoi lien he|nguoi phu trach|so dien thoai)\b/.test(text)
    if (question || aboutAnotherField) restore('description')
  }
  if (after.accessNotes !== before.accessNotes && question) restore('accessNotes')
  if (after.siteContactName !== before.siteContactName) {
    const name = after.siteContactName.normalize('NFC').trim().toLowerCase()
    if (question || name.split(/\s+/).length > 6 || NOT_A_NAME.test(name)) restore('siteContactName')
  }
  return next
}

/** Rewrites colloquial sentences that other layers would file under the wrong field. */
export function normalizeSpoken(
  spoken: string,
  services: Array<{ name: string }>,
  visiblePurposes: readonly string[] = [],
): string {
  // A bare weekday remains a date. Only resolve an explicit choice in the open list.
  if (visiblePurposes.length && !isQuestion(spoken)) {
    const choice = /^(?:chon )?(?:cai|muc|lua chon) thu (nhat|hai|ba|tu|nam|sau|bay)[.!]?$/.exec(plain(spoken))
    if (choice) {
      const index = ['nhat', 'hai', 'ba', 'tu', 'nam', 'sau', 'bay'].indexOf(choice[1])
      const label = visiblePurposes[index]
      return label ? `Mục đích chuyến bay là ${label}` : spoken
    }
  }
  let result = spoken
  result = spokenDigits(result)
  const text = plain(result)
  const question = isQuestion(result) || /\bhay la\b/.test(text)
  const negated = isNegated(result)

  if (!question && !negated && /\b(?:lay|chon|dung|xai|quay lai|doi qua|chuyen qua|doi sang|chuyen sang)\b.*\b(?:goi|dich vu)\b/.test(text)) {
    const matches = services.filter((service) => {
      const core = plain(service.name).split(/\s+/).filter((word) => !GENERIC.has(word)).join(' ')
      return core.length > 0 && text.includes(core)
    })
    if (matches.length === 1) return `Đổi sang dịch vụ ${matches[0].name}`
  }

  const purpose = /^(?:(?:tôi|mình|em)\s+)?(?:muốn\s+)?bay\s+để\s+(.+)$/i.exec(result.normalize('NFC').trim())
  if (purpose && !question && !negated) return `Mục đích chuyến bay là ${purpose[1]}`

  const contact = /người liên hệ\s+(?:bị\s+)?(?:sai|nhầm)(?:\s+rồi)?[\s,.]+(?:phải\s+)?là\s+(.+)$/i.exec(result.normalize('NFC').trim())
  if (contact) return `Người liên hệ là ${contact[1]}`

  const manager = /^người\s+(?:phụ\s+trách|đại\s+diện|liên\s+hệ)(?:\s+(?:tại|ở)\s+hiện\s+trường)?\s+(?:tên|tên\s+là)\s+(.+)$/i.exec(result.normalize('NFC').trim())
  if (manager && !question) return `Người liên hệ là ${manager[1]}`

  const call = /^(?:gọi|liên\s+hệ)\s+(?:cho\s+(?:tôi|mình)\s+)?(?:qua\s+)?số\s+(\+?[\d .-]{9,})$/i.exec(result.normalize('NFC').trim())
  if (call && !negated) return `Số điện thoại là ${call[1].trim()}`
  return result
}

/** Requests with one unambiguous answer; null lets the normal pipeline handle the sentence. */
export function answerVoiceGuard(spoken: string, checklist?: AgentChecklistActions): string | null {
  const text = plain(spoken)

  const phone = text.match(/\bso (?:dien thoai|dt)(?: lien he)?(?: la| thanh)? (\+?[\d .()-]{3,20})\s*[.!]?$/)
  if (phone) {
    const digits = phone[1].replace(/[^\d+]/g, '')
    if (!/^(?:0|\+?84)\d{9}$/.test(digits))
      return `Số ${digits} chưa đúng định dạng số điện thoại Việt Nam (10 số, bắt đầu bằng 0). Bạn đọc lại giúp MiMi nha!`
  }

  if (/\b(?:giam gia|chiet khau|khuyen mai|mien phi)\b/.test(text) && !/\b(?:khong can|thoi khoi)\b/.test(text))
    return 'MiMi không có quyền giảm giá hay đổi báo giá ạ. Quản lý sẽ xác nhận báo giá chính thức sau khi bạn gửi yêu cầu nha!'

  if (/\b(?:khong|dung|khoi) (?:can |muon )?(?:ve |khoanh |dung |chon )?(?:hinh (?:tron|chu nhat|vuong)|vung|khoanh vung)\b/.test(text))
    return 'Dạ, MiMi không vẽ thêm và giữ nguyên vùng hiện tại. Bạn muốn làm gì tiếp theo ạ?'

  const all = /^(?:hay |giup (?:toi|minh) )?(bo chon|chon) (?:het|tat ca|toan bo)(?: (?:cac|moi))? ?(?:checklist|hang muc|muc)\s*[.!]?$/.exec(text)
  if (all && checklist) {
    const clearing = all[1] === 'bo chon'
    const count = clearing ? checklist.checklistClearAll?.() : checklist.checklistSelectAll?.()
    if (count === null || count === undefined)
      return 'Danh sách hạng mục chưa sẵn sàng. Bạn chọn dịch vụ rồi chờ danh sách tải xong giúp MiMi nha!'
    if (count === 0)
      return clearing ? 'Hiện không có hạng mục nào đang được chọn để bỏ ạ.' : 'Không còn hạng mục nào trong gói để chọn thêm ạ.'
    return clearing ? `MiMi đã bỏ chọn ${count} hạng mục rồi nè!` : `MiMi đã chọn thêm ${count} hạng mục trong gói rồi nè!`
  }
  return null
}

/** Address from "địa chỉ là …". PhoWhisper often hears "địa chỉ" as "đây chỉ" or "đại chỉ". */
export function spokenAddressQuery(spoken: string): string | undefined {
  return spoken.match(/^\s*(?:(?:địa|đây|đại|đĩa)\s+chỉ|địa điểm|vị trí)\s+(?:là|ở)\s+(.+?)\s*[.!?]?$/iu)?.[1]
}

/** True when a reply asks the customer to check a place on the map. */
export function asksToCheckMapPlace(reply: string): boolean {
  return /xác nhận[^.!?]*(?:địa điểm|địa chỉ|vị trí)/iu.test(reply)
}

/** Metres from "độ cao … ba mươi mét" or "độ cao 30m". */
export function spokenAltitudeM(spoken: string): number | undefined {
  const text = plain(spoken)
  if (isQuestion(spoken) || !/\bdo cao\b/.test(text)) return undefined
  const digits = text.match(/(\d+)\s*(?:m|met)\b/)?.[1]
  if (digits) return Number(digits)
  const words = text.match(/((?:(?:mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|tram|le|linh)\s+)+)met\b/)?.[1]
  if (!words) return undefined
  let total = 0
  let digit = 0
  for (const word of words.trim().split(/\s+/)) {
    if (word === 'tram') {
      total += (digit || 1) * 100
      digit = 0
    } else if (word === 'muoi') {
      total += (digit || 1) * 10
      digit = 0
    } else if (word !== 'le' && word !== 'linh') {
      digit = Number(DIGITS[word])
    }
  }
  return total + digit
}

/** True when the customer or MiMi's reply talks about opening the review step. */
export function mentionsReviewStep(text: string): boolean {
  return /\b(?:ra soat|xem lai don|kiem tra lai don)\b/.test(plain(text))
}

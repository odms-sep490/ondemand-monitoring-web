/**
 * MiMi AI V19 — Description Editing Intelligence
 *
 * Cleanly distinguishes:
 *   - APPEND ("Thêm giám sát mái nhà nữa.") -> keeps existing text and appends
 *   - REMOVE_PART ("Xóa phần giám sát hướng Bắc.") -> removes only matching clause
 *   - PARTIAL_EDIT ("Sửa thành giám sát hai hướng Đông và Tây thôi.") -> updates matching clause, keeps unrelated clauses
 *   - REPLACE ("Xóa hết mô tả cũ rồi ghi lại là kiểm tra tiến độ thi công.") -> replaces entire textarea
 *   - REWRITE_PRO ("Viết lại cho chuyên nghiệp hơn.") -> polishes existing meaning without inventing new requirements
 *   - SHORTEN ("Rút gọn mô tả lại.") -> compacts existing content
 *   - CLEAR ("Xóa hết mô tả.") -> empties description
 *   - RESTORE ("Khôi phục mô tả cũ.") -> restores previous description snapshot
 */
import { cleanDescriptionTextV19, normalizeVietnameseSpeechV19 } from './speechNormalizerV19'

export type DescriptionEditOpV19 =
  | 'APPEND'
  | 'REPLACE'
  | 'REMOVE_PART'
  | 'PARTIAL_EDIT'
  | 'REWRITE_PRO'
  | 'SHORTEN'
  | 'CLEAR'
  | 'RESTORE'

export interface DescriptionEditResultV19 {
  op: DescriptionEditOpV19
  nextDescription: string
  changed: boolean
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

export function detectDescriptionEditOpV19(utterance: string): {
  op: DescriptionEditOpV19
  payload: string
} | null {
  const { normalized } = normalizeVietnameseSpeechV19(utterance)
  const norm = stripAccents(normalized)
  if (!norm) return null

  // 1. RESTORE
  if (/\b(khoi phuc|lay lai|quay lai)\s+(?:noi dung\s+)?mo ta(?:\s+cu)?\b/.test(norm)) {
    return { op: 'RESTORE', payload: '' }
  }

  // 2. REPLACE ENTIRE DESCRIPTION ("Xóa hết mô tả cũ rồi ghi lại là ...")
  const replaceMatch = normalized.match(
    /(?:xóa\s+hết\s+mô\s+tả(?:\s+cũ)?\s*(?:rồi|và)?\s*(?:ghi|viết|điền)\s*(?:lại\s+)?(?:là\s+)?|thay\s+(?:toàn\s+bộ\s+)?mô\s+tả\s+(?:thành|bằng)\s+|đổi\s+toàn\s+bộ\s+mô\s+tả\s+(?:thành|là)\s+)(.+)$/i,
  )
  if (replaceMatch?.[1]?.trim()) {
    return { op: 'REPLACE', payload: replaceMatch[1].trim() }
  }

  // 3. CLEAR ENTIRE DESCRIPTION
  if (/\b(xoa het mo ta|xoa toan bo mo ta|xoa mo ta|lam trong mo ta)\b/.test(norm) && !/\b(phan|doan|y)\b/.test(norm)) {
    return { op: 'CLEAR', payload: '' }
  }

  // 4. REMOVE PART ("Xóa phần giám sát hướng Bắc", "Bỏ đoạn ...")
  const removePartMatch = normalized.match(/(?:xóa|bỏ)\s+(?:phần|đoạn|ý|mục)\s+(.+)$/i)
  if (removePartMatch?.[1]?.trim()) {
    return { op: 'REMOVE_PART', payload: removePartMatch[1].replace(/[.!?]+$/, '').trim() }
  }

  // 5. REWRITE PRO ("Viết lại cho chuyên nghiệp hơn", "Chỉnh câu chữ cho hay hơn")
  if (/\b(viet lai.*chuyen nghiep|bien tap lai|sua chinh ta|chinh cau chu)\b/.test(norm)) {
    return { op: 'REWRITE_PRO', payload: '' }
  }

  // 6. SHORTEN ("Rút gọn mô tả lại")
  if (/\b(rut gon|viet ngan gon|tom tat)\s*(?:mo ta|lai)?\b/.test(norm)) {
    return { op: 'SHORTEN', payload: '' }
  }

  // 7. APPEND ("Thêm giám sát mái nhà nữa", "Bổ sung mô tả ...", "Ghi thêm ...")
  const appendMatch = normalized.match(
    /^(?:thêm|bổ\s+sung|ghi\s+thêm|viết\s+thêm)\s+(?:vào\s+mô\s+tả\s+|mô\s+tả\s+|yêu\s+cầu\s+)?(.+?)(?:\s+nữa|\s+nhé|\s+nha)?[.!?]*$/i,
  )
  if (appendMatch?.[1]?.trim() && !/\b(hecta|ha|m2|km2|ban kinh|ngay|gio|tuan)\b/.test(stripAccents(appendMatch[1]))) {
    return { op: 'APPEND', payload: appendMatch[1].trim() }
  }

  // 8. PARTIAL EDIT ("Sửa thành giám sát hai hướng Đông và Tây thôi")
  const partialEditMatch = normalized.match(
    /(?:sửa|chỉnh)\s+(?:lại\s+)?(?:mô\s+tả\s+)?(?:thành|lại\s+thành)\s+(.+?)(?:\s+thôi|\s+nhé|\s+nha)?[.!?]*$/i,
  )
  if (partialEditMatch?.[1]?.trim()) {
    return { op: 'PARTIAL_EDIT', payload: partialEditMatch[1].trim() }
  }

  return null
}

export function applyDescriptionEditV19(
  currentDescription: string,
  op: DescriptionEditOpV19,
  payload: string,
  previousDescription?: string,
): DescriptionEditResultV19 {
  const cur = (currentDescription ?? '').trim()

  if (op === 'CLEAR') {
    return { op, nextDescription: '', changed: cur.length > 0, summaryVi: 'MiMi đã xóa nội dung mô tả rồi nè.' }
  }

  if (op === 'RESTORE') {
    if (previousDescription === undefined) {
      return { op, nextDescription: cur, changed: false, summaryVi: 'Chưa có phiên bản mô tả trước đó để khôi phục ạ.' }
    }
    return {
      op,
      nextDescription: previousDescription,
      changed: previousDescription !== cur,
      summaryVi: 'MiMi đã khôi phục lại nội dung mô tả trước đó cho bạn rồi nè!',
    }
  }

  if (op === 'REPLACE') {
    const clean = cleanDescriptionTextV19(payload)
    return {
      op,
      nextDescription: clean,
      changed: clean !== cur,
      summaryVi: `MiMi đã thay toàn bộ mô tả thành "${clean}" rồi nè!`,
    }
  }

  if (op === 'APPEND') {
    const addition = cleanDescriptionTextV19(payload)
    if (!cur) {
      return {
        op,
        nextDescription: addition,
        changed: true,
        summaryVi: `MiMi đã ghi mô tả: "${addition}" rồi nè!`,
      }
    }
    const base = cur.replace(/[.!?]+$/, '')
    const next = `${base}. ${addition}`
    return {
      op,
      nextDescription: next,
      changed: true,
      summaryVi: `MiMi đã giữ nguyên mô tả cũ và bổ sung thêm "${addition}" rồi nè!`,
    }
  }

  if (op === 'REMOVE_PART') {
    if (!cur) {
      return { op, nextDescription: '', changed: false, summaryVi: 'Ô mô tả hiện đang trống nên không có phần nào để xóa ạ.' }
    }
    const targetNorm = stripAccents(payload)
    // Remove matching sentence/clause or direction token cleanly
    const sentences = cur.split(/(?<=[.!?])\s+/).filter(Boolean)
    const targetTokens = targetNorm.split(' ').filter((w) => w.length >= 2 && !['giam', 'sat', 'phan', 'doan'].includes(w))

    // Special case: removing a specific direction like "hướng Bắc" from "bốn hướng Đông, Tây, Nam và Bắc"
    const dirMatch = targetNorm.match(/\b(dong|tay|nam|bac)\b/)
    if (dirMatch && /huong/i.test(stripAccents(cur))) {
      const dirMap: Record<string, RegExp> = {
        dong: /\b(?:,?\s*)?đông(?:\s*,|\s+và)?\b/gi,
        tay: /\b(?:,?\s*)?tây(?:\s*,|\s+và)?\b/gi,
        nam: /\b(?:,?\s*)?nam(?:\s*,|\s+và)?\b/gi,
        bac: /\b(?:,?\s*)?(?:và\s+)?bắc(?:\s*,)?\b/gi,
      }
      const next = cur
        .replace(dirMap[dirMatch[1]], '')
        .replace(/\b(?:4|bốn)\s+hướng\b/gi, 'ba hướng')
        .replace(/,\s*\./g, '.')
        .replace(/\s+/g, ' ')
        .trim()
      if (next !== cur) {
        return {
          op,
          nextDescription: next,
          changed: true,
          summaryVi: `MiMi đã xóa phần "${payload}" khỏi mô tả rồi nè!`,
        }
      }
    }

    const kept = sentences.filter((s) => {
      const sNorm = stripAccents(s)
      const hitCount = targetTokens.filter((t) => sNorm.includes(t)).length
      return hitCount < Math.max(1, Math.ceil(targetTokens.length * 0.6))
    })
    const next = kept.join(' ').trim()
    return {
      op,
      nextDescription: next,
      changed: next !== cur,
      summaryVi: next !== cur
        ? `MiMi đã xóa phần "${payload}" và giữ nguyên các nội dung còn lại rồi nè!`
        : `MiMi không thấy đoạn "${payload}" trong mô tả hiện tại ạ.`,
    }
  }

  if (op === 'PARTIAL_EDIT') {
    const cleanNew = cleanDescriptionTextV19(payload)
    if (!cur) {
      return { op, nextDescription: cleanNew, changed: true, summaryVi: `MiMi đã cập nhật mô tả thành "${cleanNew}" rồi nè!` }
    }
    const sentences = cur.split(/(?<=[.!?])\s+/).filter(Boolean)
    const newNorm = stripAccents(cleanNew)
    let replaced = false
    const updated = sentences.map((s) => {
      const sNorm = stripAccents(s)
      if (!replaced && ((newNorm.includes('huong') && sNorm.includes('huong')) || (newNorm.includes('giam sat') && sNorm.includes('giam sat')))) {
        replaced = true
        return cleanNew
      }
      return s
    })
    const next = replaced ? updated.join(' ') : cleanNew
    return {
      op,
      nextDescription: next,
      changed: next !== cur,
      summaryVi: `MiMi đã sửa mô tả thành "${cleanNew}" và giữ nguyên các ý không liên quan rồi nè!`,
    }
  }

  if (op === 'REWRITE_PRO') {
    if (!cur) {
      return { op, nextDescription: '', changed: false, summaryVi: 'Chưa có nội dung mô tả để biên tập ạ.' }
    }
    const polished = cleanDescriptionTextV19(cur)
    const next = /^Yêu cầu giám sát:/i.test(polished) ? polished : `Yêu cầu giám sát: ${polished}`
    return {
      op,
      nextDescription: next,
      changed: next !== cur,
      summaryVi: `MiMi đã biên tập lại mô tả gọn gàng, chuyên nghiệp hơn và giữ nguyên đầy đủ ý của bạn rồi nè!`,
    }
  }

  // SHORTEN
  if (!cur) {
    return { op, nextDescription: '', changed: false, summaryVi: 'Ô mô tả đang trống ạ.' }
  }
  const shortened = cleanDescriptionTextV19(
    cur.replace(/\b(giúp cho tôi là|tôi muốn|mình cần|vui lòng|xin hãy)\b/gi, ''),
  )
  return {
    op,
    nextDescription: shortened,
    changed: shortened !== cur,
    summaryVi: `MiMi đã rút gọn mô tả thành "${shortened}" rồi nè!`,
  }
}

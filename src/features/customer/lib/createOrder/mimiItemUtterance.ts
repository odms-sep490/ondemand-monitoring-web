/**
 * Deterministic understanding of spoken/typed item commands and quotation questions.
 *
 * Only unambiguous sentences are handled (an explicit "hạng mục"/"item" plus a verb); everything
 * else falls through to the rest of MiMi. Item names are never guessed from free text: the words
 * that remain after the numbers are taken out are passed on as the observation-type phrase and
 * matched against the catalog at execution time.
 */
import { getLanguage, type Language } from '../../../../shared/i18n'
import { explainItemPricing } from './businessKnowledge'
import { CLIP_DESCRIPTION_MAX } from './clips'
import {
  executeItemToolAction,
  type ItemToolAction,
  type MimiItemContext,
} from './mimiItemTools'
import type { FormState } from './types'

function plain(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.,\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const ITEM_WORD = '(?:hang muc|item|doi tuong)'
const ORDINAL_WORDS: Record<string, number> = {
  nhat: 1, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10,
}

function looksLikeQuestion(raw: string, text: string): boolean {
  return /\?\s*$/.test(raw.trim()) || /\b(?:co .{0,40}khong|duoc khong|the nao|tai sao|vi sao|how|why)\b/.test(text)
}

function number(value: string): number {
  return Number(value.replace(',', '.'))
}

/** 1-based index from "hạng mục 2", "hạng mục số 2" or "hạng mục thứ hai". */
function itemIndexOf(text: string): number | undefined {
  const digits = text.match(new RegExp(`\\b${ITEM_WORD}\\s+(?:so\\s+)?(\\d{1,3})\\b`))
  if (digits) return Number(digits[1])
  const word = text.match(new RegExp(`\\b${ITEM_WORD}\\s+thu\\s+(${Object.keys(ORDINAL_WORDS).join('|')})\\b`))
  if (word) return ORDINAL_WORDS[word[1]]
  return undefined
}

function stripReference(text: string): string {
  return text
    .replace(new RegExp(`\\b${ITEM_WORD}\\s+(?:so\\s+)?\\d{1,3}\\b`), ' ')
    .replace(new RegExp(`\\b${ITEM_WORD}\\s+thu\\s+(?:${Object.keys(ORDINAL_WORDS).join('|')})\\b`), ' ')
    .replace(new RegExp(`\\b${ITEM_WORD}\\b`), ' ')
}

const SECONDS = '(?:giây|seconds?|sec|s)(?![\\p{L}])'
const CLIP_WORD = '(?:clip|video|phim)'
const CLIP_TAIL = '[\\s,:–-]*((?:quay|ghi hình|filming|showing|of)(?![\\p{L}]).*)$'
const CLIP_DESCRIPTIONS = [
  new RegExp(`${CLIP_WORD}(?:\\s+(?:dài|khoảng))?\\s*\\d+\\s*${SECONDS}${CLIP_TAIL}`, 'iu'),
  new RegExp(`\\d+[\\s-]*${SECONDS}\\s*(?:video\\s+)?${CLIP_WORD}${CLIP_TAIL}`, 'iu'),
]

/** "clip 30 giây quay toàn cảnh mái" → "quay toàn cảnh mái", in the customer's own words. */
function clipDescriptionOf(raw: string): string | undefined {
  const sentence = raw.normalize('NFC')
  const found = CLIP_DESCRIPTIONS.map((pattern) => sentence.match(pattern)).find(Boolean)
  if (!found) return undefined
  const text = found[1]
    .replace(/[\s,]+(?:nhé|nha|please|giúp (?:tôi|mình))[\s.!]*$/iu, '')
    // Whatever follows about photos, height or the target item is not part of the shot.
    .replace(/[,;]\s*(?=\d+\s*(?:ảnh|hình|photos?)|(?:chiều\s+)?cao\s+\d).*$/iu, '')
    .replace(/[\s,]+(?:(?:cho|vào|của|for|to)\s+)?(?:hạng mục|item|đối tượng)(?:\s+(?:số\s+|thứ\s+)?[\p{L}\d]+)?\s*[.!]?\s*$/iu, '')
    .replace(/[\s,.!]+$/, '')
    .trim()
  return text ? text.slice(0, CLIP_DESCRIPTION_MAX) : undefined
}

/** Removes the described shot so its words are not read as quantities or an observation type. */
function withoutDescription(text: string, description: string | undefined): string {
  return description ? text.replace(plain(description), ' ') : text
}

type Quantities = {
  heightM?: number
  photoCount?: number
  clipSeconds?: number[]
  rest: string
}

/** Pulls height / photo count / clip duration out of a normalized sentence and returns what remains. */
function extractQuantities(input: string): Quantities {
  let rest = input
  const out: Quantities = { rest }
  const height =
    rest.match(/\b(?:chieu cao|cao|height|high)\s*(?:la|thanh|den|=)?\s*(\d+(?:[.,]\d+)?)\s*(?:m|met|meters?|metres?)\b/) ??
    rest.match(/\b(\d+(?:[.,]\d+)?)\s*(?:m|met|meters?|metres?)\s*(?:chieu cao|cao|high)\b/)
  if (height) {
    out.heightM = number(height[1])
    rest = rest.replace(height[0], ' ')
  } else {
    const trailing = rest.match(/\bchieu cao\b.*?(\d+(?:[.,]\d+)?)\s*(?:m|met|meters?|metres?)\b/)
    if (trailing) {
      out.heightM = number(trailing[1])
      rest = rest.replace(trailing[0], ' ')
    }
  }
  const clip =
    rest.match(/\b(?:quay|them|dat)?\s*(?:clip|video|phim)\s*(?:dai|khoang)?\s*(\d+)\s*(?:giay|s|sec|seconds?)\b/) ??
    rest.match(/\b(\d+)\s*(?:giay|s|sec|seconds?)\s*(?:clip|video|phim)\b/)
  if (clip) {
    out.clipSeconds = [Number(clip[1])]
    rest = rest.replace(clip[0], ' ')
  }
  const photos =
    rest.match(/\b(?:so anh|so hinh|photos?)\s*(?:la|thanh|=)?\s*(\d+)\b/) ??
    rest.match(/\b(\d+)\s*(?:anh|hinh|photos?|pictures?)\b/)
  if (photos) {
    out.photoCount = Number(photos[1])
    rest = rest.replace(photos[0], ' ')
  }
  out.rest = rest.replace(/\s+/g, ' ').trim()
  return out
}

const FILLER = /\b(?:mot|1|moi|giup|toi|minh|em|mimi|nhe|a|di|nay|loai|la|ten|voi|co|va|gium|please|new|an|a|of|type|called|named)\b/g

function typePhrase(rest: string): string | undefined {
  const cleaned = rest.replace(FILLER, ' ').replace(/\s+/g, ' ').replace(/^[\s,.]+|[\s,.]+$/g, '')
  return cleaned.length >= 2 ? cleaned.slice(0, 200) : undefined
}

/** Parses one add / update / remove / quote sentence; null when the sentence is not clearly one. */
export function parseItemUtterance(raw: string): ItemToolAction | null {
  const text = plain(raw)
  if (!text) return null
  const question = looksLikeQuestion(raw, text)
  const mentionsItem = new RegExp(`\\b${ITEM_WORD}\\b`).test(text)
  const description = clipDescriptionOf(raw)
  const clipsOf = (seconds: number[]) => seconds.map((value) => ({ seconds: value, description: description ?? '' }))

  // "Thêm clip 30 giây quay toàn cảnh mái" appends to an item, named or (when there is only one) implied.
  const addsClip = /\b(?:them|bo sung|add)\s+(?:(?:mot|1|a|an|new|doan)\s+)*(?:\d+\s*(?:giay|s|sec|seconds?)\s+)?(?:video\s+)?(?:clip|video|phim)\b/.test(text)
  const startsWithAdd = /^(?:(?:hay|vui long|mimi|giup toi|please)\s+)*(?:them|bo sung|add)\b/.test(text)
  const addsItem = new RegExp(`\\b(?:them|tao|bo sung|add|create)\\s+(?:mot\\s+|1\\s+|an?\\s+|new\\s+)*${ITEM_WORD}\\b`).test(text)
  if (!question && addsClip && !addsItem && (mentionsItem || startsWithAdd)) {
    const index = itemIndexOf(text)
    const q = extractQuantities(stripReference(withoutDescription(text, description)))
    if (q.clipSeconds)
      return { type: 'update_item', ...(index !== undefined ? { itemIndex: index } : {}), addClips: clipsOf(q.clipSeconds) }
  }

  if (mentionsItem && !question) {
    const remove = text.match(new RegExp(`\\b(?:xoa|bo|go|remove|delete)\\s+(?:di\\s+)?${ITEM_WORD}\\b(.*)$`))
    if (remove) {
      const index = itemIndexOf(text)
      if (index !== undefined) return { type: 'remove_item', itemIndex: index }
      const name = remove[1].replace(/\b(?:di|nay|giup|toi|minh|em|nhe|a|so)\b/g, ' ').replace(/\s+/g, ' ').trim()
      return { type: 'remove_item', ...(name ? { itemName: name.slice(0, 200) } : {}) }
    }

    const add = text.match(new RegExp(`\\b(?:them|tao|bo sung|add|create)\\s+(?:mot\\s+|1\\s+|an?\\s+|new\\s+)*${ITEM_WORD}\\b(.*)$`))
    if (add) {
      const q = extractQuantities(withoutDescription(add[1], description))
      const observationType = typePhrase(q.rest)
      return {
        type: 'add_item',
        ...(observationType ? { observationType } : {}),
        ...(q.heightM !== undefined ? { heightM: q.heightM } : {}),
        ...(q.photoCount !== undefined ? { photoCount: q.photoCount } : {}),
        ...(q.clipSeconds ? { clips: clipsOf(q.clipSeconds) } : {}),
      }
    }

    if (/\b(?:doi|sua|chinh|cap nhat|dat|update|change|set|edit)\b/.test(text)) {
      const index = itemIndexOf(text)
      const body = stripReference(withoutDescription(text, description))
      const ref = index !== undefined ? { itemIndex: index } : {}
      const descriptionMatch = raw.match(/m[ôo]\s*t[ảa](?:[^:.]*?)(?:\s+(?:là|thành)\s+|\s*:\s*)(.+)$/iu)
      const renameMatch = raw.match(/(?:đổi|sửa)\s+tên\s+[^:]*?(?:\s+(?:thành|là)\s+)(.+)$/iu)
      const typeMatch = body.match(/\bloai\b.*?\b(?:thanh|sang|la)\s+(.+)$/)
      const clipOff = /\b(?:bo|khong quay|khong can|xoa)\s+(?:clip|video|phim)\b/.test(body)
      const q = extractQuantities(typeMatch ? body.replace(typeMatch[0], ' ') : body)
      const fields = {
        ...(renameMatch ? { name: renameMatch[1].trim().slice(0, 200) } : {}),
        ...(typeMatch ? { observationType: typeMatch[1].trim().slice(0, 200) } : {}),
        ...(q.heightM !== undefined ? { heightM: q.heightM } : {}),
        ...(q.photoCount !== undefined ? { photoCount: q.photoCount } : {}),
        ...(q.clipSeconds ? { clips: clipsOf(q.clipSeconds) } : clipOff ? { clips: [] } : {}),
        ...(descriptionMatch && !renameMatch ? { description: descriptionMatch[1].trim().slice(0, 2000) } : {}),
      }
      if (Object.keys(fields).length > 0) return { type: 'update_item', ...ref, ...fields }
    }
  }

  if (isQuoteQuestion(text)) return { type: 'read_quote' }
  return null
}

/** "Báo giá hiện tại là bao nhiêu?", "tạm tính", "how much is it?" — asks for the current total. */
export function isQuoteQuestion(plainText: string): boolean {
  if (isPricingExplanationQuestion(plainText)) return false
  return /\b(?:bao gia|tam tinh|tong (?:chi phi|tien|gia|cong)|gia hien tai|chi phi hien tai|bao nhieu tien|het bao nhieu|gia (?:la )?bao nhieu|chi phi (?:la )?bao nhieu|current quote|quotation|estimate|total cost|how much)\b/.test(
    plainText,
  )
}

/** "Chi phí được tính thế nào?" — asks how the price is built, not for the current total. */
export function isPricingExplanationQuestion(plainText: string): boolean {
  return /\b(?:tinh nhu the nao|tinh the nao|duoc tinh|cach tinh|gom nhung gi|co phi an|chi phi an|how is|how are|how do you|explain|hidden)\b/.test(
    plainText,
  )
}

const CONTINUE_TAIL =
  /[\s,;.]*(?:rồi|xong|sau đó|then|and)?\s*(?:tiếp tục|sang bước (?:sau|tiếp theo|4)|qua bước (?:sau|tiếp theo|4)|chuyển (?:sang )?bước (?:sau|tiếp theo|4)|continue|next step)(?:\s+(?:đi|nhé|nha|ạ|giúp (?:tôi|mình)))*\s*[.!?]?\s*$/iu

/**
 * Splits a trailing "…, rồi tiếp tục" off an item command so the command is parsed on its own and the
 * caller can move on to the next step once the change is in the form.
 */
export function splitContinuation(raw: string): { text: string; continues: boolean } {
  const match = raw.match(CONTINUE_TAIL)
  if (!match || match.index === undefined) return { text: raw, continues: false }
  const text = raw.slice(0, match.index).trim()
  // A bare "tiếp tục" is plain navigation, not an item command with a tail.
  return text ? { text, continues: true } : { text: raw, continues: false }
}

export type ItemTurn = {
  nextForm: FormState
  reply: string
  ok: boolean
  /** True when the customer should see step 2 (items or quotation changed or were asked about). */
  openItemsStep: boolean
}

/**
 * One MiMi turn for item commands and pricing questions; null when the sentence is something else.
 * Reads the quotation from the preview result the wizard already holds.
 */
export function runMimiItemTurn(
  raw: string,
  form: FormState,
  ctx: MimiItemContext,
): ItemTurn | null {
  const lang: Language = ctx.lang ?? getLanguage()
  const withLang = { ...ctx, lang }
  const text = plain(raw)
  if (isPricingExplanationQuestion(text) && /\b(?:gia|chi phi|phi|bao gia|tam tinh|cost|price|pricing|quotation)\b/.test(text)) {
    return { nextForm: form, ok: true, reply: explainItemPricing(ctx.catalog, lang), openItemsStep: false }
  }
  const action = parseItemUtterance(raw)
  if (!action) return null
  const result = executeItemToolAction(form, action, withLang)
  return {
    nextForm: result.form,
    ok: result.ok,
    reply: result.message,
    openItemsStep: result.ok && action.type !== 'read_quote',
  }
}

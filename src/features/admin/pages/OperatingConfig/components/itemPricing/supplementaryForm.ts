import type {
  ItemPricingConfigView,
  SupplementaryRates,
} from '../../../../api/itemPricingApi'
import { MAX_MONEY_VND, parseNumber, type FieldErrorCode } from './itemPricingForm'

/** Unit prices that have a supplementary rate, in the order shown. */
export const SUPP_KEYS = [
  'deployFee',
  'areaStepPrice',
  'heightPricePerM',
  'photoPrice',
  'clipPrice',
  'clipBlockPrice',
] as const satisfies ReadonlyArray<keyof SupplementaryRates>

export type SuppKey = (typeof SUPP_KEYS)[number]

/** Text inputs: an empty rate means "same as the base rate" (deployment: no extra fee). */
export type ExtrasForm = Record<SuppKey, string> & { depositPercent: string }
export type ExtrasField = keyof ExtrasForm

export function extrasToForm(view: ItemPricingConfigView | null): ExtrasForm {
  const rates = view?.supplementary ?? null
  const form = { depositPercent: view?.depositPercent == null ? '' : String(view.depositPercent) } as ExtrasForm
  for (const key of SUPP_KEYS) form[key] = rates?.[key] == null ? '' : String(rates[key])
  return form
}

export function validateExtras(form: ExtrasForm): Partial<Record<ExtrasField, FieldErrorCode | 'deposit'>> {
  const errors: Partial<Record<ExtrasField, FieldErrorCode | 'deposit'>> = {}
  for (const key of SUPP_KEYS) {
    const raw = form[key].trim()
    if (raw === '') continue
    const value = parseNumber(raw)
    if (value === null) errors[key] = 'number'
    else if (value < 0) errors[key] = 'negative'
    else if (value > MAX_MONEY_VND) errors[key] = 'tooLarge'
    else if (!Number.isInteger(value)) errors[key] = 'notInteger'
  }
  const deposit = form.depositPercent.trim()
  if (deposit !== '') {
    const value = parseNumber(deposit)
    if (value === null) errors.depositPercent = 'number'
    else if (value < 1 || value > 100 || Math.round(value * 100) !== value * 100) errors.depositPercent = 'deposit'
  }
  return errors
}

export type ExtrasRequest = { supplementary: SupplementaryRates; depositPercent: number | null }

export function extrasToRequest(form: ExtrasForm): ExtrasRequest | null {
  if (Object.values(validateExtras(form)).some(Boolean)) return null
  const supplementary = {} as SupplementaryRates
  for (const key of SUPP_KEYS) supplementary[key] = parseNumber(form[key])
  return { supplementary, depositPercent: parseNumber(form.depositPercent) }
}

export type ExtrasChange = { field: ExtrasField; before: number | null; after: number | null }

/** Supplementary rates and deposit that differ between the active version and the form. */
export function diffExtras(current: ItemPricingConfigView | null, next: ExtrasRequest): ExtrasChange[] {
  const changes: ExtrasChange[] = []
  for (const key of SUPP_KEYS) {
    const before = current?.supplementary?.[key] ?? null
    const after = next.supplementary[key]
    if (before !== after) changes.push({ field: key, before, after })
  }
  const before = current?.depositPercent ?? null
  if (before !== next.depositPercent) changes.push({ field: 'depositPercent', before, after: next.depositPercent })
  return changes
}

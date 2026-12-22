import { ApiError } from '../../shared/api/httpClient'
import { isPricingNotConfigured, pricingConfigMessages } from '../customer/lib/createOrder/pricingConfig'

export const CONFLICT_CODE = 'SUPPLEMENTARY_QUOTE_STATE_CONFLICT'

/** Server messages are Vietnamese, so English users get the local fallback. */
export function supplementaryError(
  cause: unknown,
  lang: string,
  t: { conflict: string; actionError: string },
): string {
  if (isPricingNotConfigured(cause)) return pricingConfigMessages[lang === 'en' ? 'en' : 'vi'].notConfigured
  if (lang === 'vi' && cause instanceof ApiError) return cause.message
  return cause instanceof ApiError && cause.code === CONFLICT_CODE ? t.conflict : t.actionError
}

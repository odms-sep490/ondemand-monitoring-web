import { ApiError } from '../../shared/api/httpClient'

export const CONFLICT_CODE = 'SUPPLEMENTARY_QUOTE_STATE_CONFLICT'

/** Server messages are Vietnamese, so English users get the local fallback. */
export function supplementaryError(
  cause: unknown,
  lang: string,
  t: { conflict: string; actionError: string },
): string {
  if (lang === 'vi' && cause instanceof ApiError) return cause.message
  return cause instanceof ApiError && cause.code === CONFLICT_CODE ? t.conflict : t.actionError
}

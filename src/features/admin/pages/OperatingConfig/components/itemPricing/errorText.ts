import { ApiError } from '../../../../../../shared/api/httpClient'

/** Prefers the backend's validation message, falling back to a localized text. */
export function errorText(cause: unknown, fallback: string): string {
  return cause instanceof ApiError && cause.message ? cause.message : fallback
}

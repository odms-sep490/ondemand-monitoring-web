import { ApiError } from '../../../../../../shared/api/httpClient'

/** Prefers the backend's validation message, falling back to a localized text. */
export function errorText(cause: unknown, fallback: string): string {
  return cause instanceof ApiError && cause.message ? cause.message : fallback
}

/** Input id of a backend field name such as `lineTemplates.DEPLOY.unitVi`. */
export function fieldInputId(field: string): string {
  const [root, code, name] = field.split('.')
  return root === 'lineTemplates' ? `ip-tpl-${code}-${name}` : `ip-${root}`
}

export function fieldErrorsOf(cause: unknown): Record<string, string> {
  return cause instanceof ApiError && cause.status === 400
    ? (cause.errors ?? {})
    : {}
}

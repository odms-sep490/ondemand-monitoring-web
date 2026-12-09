import { env } from '../../config/env'
import {
  authSession,
  authenticatedFetch,
} from '../../features/auth/api/authApi'

import { getLanguage } from '../i18n'
import { matchesRealApiRoute } from './realApiRoutes'

const errorText = {
  vi: {
    unreachable: 'Không thể kết nối tới máy chủ. Vui lòng thử lại.',
    sessionExpired:
      'Phiên đăng nhập đã hết hạn hoặc token không hợp lệ. Vui lòng đăng nhập lại.',
    requestFailed: 'Yêu cầu thất bại. Vui lòng thử lại.',
  },
  en: {
    unreachable: 'Unable to reach the server. Please try again.',
    sessionExpired:
      'Your session has expired or the token is invalid. Please sign in again.',
    requestFailed: 'Request failed. Please try again.',
  },
} as const

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type ApiRequestOptions = {
  method?: HttpMethod
  body?: unknown
  query?: Record<string, string | number | boolean | undefined>
  signal?: AbortSignal
  headers?: Record<string, string>
  responseType?: 'json' | 'blob' | 'stream'
  /** Abort and fail with code `TIMEOUT` when no response arrives in time. */
  timeoutMs?: number
}

// Backend envelope shape, matches `ApiResponse` in
// src/features/auth/types/index.ts.
type ApiEnvelope<T> = {
  success: boolean
  code?: string
  message?: string
  data?: T
  errors?: Record<string, string> | unknown
  timestamp?: string
}

// Thrown by `apiRequest` for every failure (network error, non-2xx status,
// or envelope success === false). `method` / `path` let error screens show
// the design's mono debug line, e.g. `GET /manager/dashboard · 500`.
export class ApiError extends Error {
  readonly status?: number
  readonly code?: string
  readonly errors?: Record<string, string>
  readonly method: string
  readonly path: string

  constructor(
    message: string,
    options: {
      status?: number
      code?: string
      errors?: Record<string, string>
      method: string
      path: string
    },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.errors = options.errors
    this.method = options.method
    this.path = options.path
  }
}

export type HttpTransport = (
  input: string,
  init?: RequestInit,
) => Promise<Response>

let transportOverride: HttpTransport | undefined

// Lets tests (and callers who need a custom transport) swap out how
// `apiRequest` sends requests without touching env flags. `resetHttpTransport`
// restores the default `env.useMockApi` selection.
export function setHttpTransport(transport: HttpTransport) {
  transportOverride = transport
}

export function resetHttpTransport() {
  transportOverride = undefined
}

async function defaultTransport(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  if (env.useMockApi) {
    const method = init?.method ?? 'GET'
    const { pathname } = new URL(input, env.apiBaseUrl)
    const accessToken = authSession.getAccessToken()
    const isMockNotificationSession =
      method === 'GET' &&
      pathname === '/api/notifications' &&
      accessToken?.split('.').length !== 3
    if (isMockNotificationSession) {
      const { mockFetch } = await import('../../mocks')
      return mockFetch(input, init)
    }
    // The Manager dashboard is an operational surface: never serve seed KPIs
    // in interactive hybrid mode. Its aggregate endpoint must remain real.
    if (
      (method === 'GET' && pathname === '/api/manager/dashboard') ||
      (method === 'GET' && pathname.startsWith('/api/order-policies/')) ||
      pathname.startsWith('/api/customer/order-conversations') ||
      matchesRealApiRoute(env.realApiRoutes, method, pathname)
    ) {
      return authenticatedFetch(input, init)
    }
    const { mockFetch } = await import('../../mocks')
    return mockFetch(input, init)
  }
  return authenticatedFetch(input, init)
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
) {
  const url = `${env.apiBaseUrl}${path}`
  if (!query) return url
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue
    params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    query,
    signal,
    headers: customHeaders,
    responseType = 'json',
    timeoutMs,
  } = options
  const url = buildUrl(path, query)
  const headers = new Headers()
  headers.set('Accept', responseType === 'blob' ? '*/*' : 'application/json')
  const multipart = body instanceof FormData
  if (body !== undefined && !multipart)
    headers.set('Content-Type', 'application/json')
  if (customHeaders) {
    for (const [key, value] of Object.entries(customHeaders)) {
      headers.set(key, value)
    }
  }

  const transport = transportOverride ?? defaultTransport

  const timeoutSignal =
    timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs)
  const requestSignal =
    signal && timeoutSignal
      ? AbortSignal.any([signal, timeoutSignal])
      : (signal ?? timeoutSignal)

  let response: Response
  try {
    response = await transport(url, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : multipart
            ? body
            : // Callers that already serialized (JSON.stringify) must not be wrapped in a second string literal.
              typeof body === 'string'
              ? body
              : JSON.stringify(body),
      signal: requestSignal,
    })
  } catch (error) {
    if (timeoutSignal?.aborted && !signal?.aborted) {
      throw new ApiError(errorText[getLanguage()].unreachable, {
        code: 'TIMEOUT',
        method,
        path,
      })
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(errorText[getLanguage()].unreachable, {
      code: 'NETWORK_ERROR',
      method,
      path,
    })
  }

  if (responseType === 'stream' && response.ok) return response as T

  const isBinaryResponse =
    responseType === 'blob' &&
    response.ok &&
    !response.headers.get('Content-Type')?.toLowerCase().includes('json')
  const payload = isBinaryResponse
    ? undefined
    : ((await response.json().catch(() => undefined)) as
        | ApiEnvelope<T>
        | undefined)

  if (!response.ok || payload?.success === false) {
    const errors =
      payload?.errors && typeof payload.errors === 'object'
        ? (payload.errors as Record<string, string>)
        : undefined
    throw new ApiError(
      response.status === 401
        ? errorText[getLanguage()].sessionExpired
        : (payload?.message ?? errorText[getLanguage()].requestFailed),
      {
        status: response.status,
        code: payload?.code,
        errors,
        method,
        path,
      },
    )
  }

  if (payload && typeof payload === 'object' && 'success' in payload) {
    return payload.data as T
  }

  if (responseType === 'blob') return (await response.blob()) as T

  return payload as T
}

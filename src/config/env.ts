import {
  notificationApiRoutes,
  parseRealApiRoutes,
} from '../shared/api/realApiRoutes'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL
const cognitoDomain = import.meta.env.VITE_AWS_COGNITO_DOMAIN
const cognitoClientId = import.meta.env.VITE_AWS_COGNITO_CLIENT_ID
const cognitoRedirectSignIn = import.meta.env.VITE_COGNITO_REDIRECT_SIGN_IN

// VITE_USE_MOCK_API: 'true' forces the mock transport on, 'false' forces it
// off. When an explicit API base URL is configured, default to the real API;
// otherwise dev builds can still use mocks without extra setup.
const useMockApiFlag = import.meta.env.VITE_USE_MOCK_API
const useMockApi =
  useMockApiFlag === 'true'
    ? true
    : useMockApiFlag === 'false'
      ? false
      : !apiBaseUrl && import.meta.env.DEV

// Simulated network latency for the mock API, in milliseconds. Zero during
// tests so vitest runs stay fast and deterministic.
const mockLatencyMs = import.meta.env.MODE === 'test' ? 0 : 250

// VITE_REAL_API_ROUTES: comma-separated "METHOD /path" patterns that are sent
// to the real backend even while the mock API is on (hybrid mode).
const depositRefundApiRoutes = parseRealApiRoutes(
  [
    'POST /api/manager/orders/*/deposit-refunds',
    'GET /api/manager/orders/*/deposit-refund',
    'GET /api/orders/*/deposit-refund',
    'GET /api/admin/deposit-refunds*',
    'POST /api/admin/deposit-refunds/*/processing',
    'POST /api/admin/deposit-refunds/*/reject',
    'POST /api/admin/deposit-refunds/*/cancel',
    'POST /api/admin/deposit-refunds/*/attempts',
    'POST /api/admin/deposit-refunds/*/attempts/*/receipts',
    'POST /api/admin/deposit-refunds/*/confirm',
    'GET /api/deposit-refunds/*/receipts/*/access',
  ].join(','),
)
const busyScheduleApiRoutes = parseRealApiRoutes(
  [
    'GET /api/busy-schedules/me',
    'GET /api/busy-schedules/users/*',
    'GET /api/busy-schedules/*',
    'POST /api/busy-schedules',
    'PUT /api/busy-schedules/*',
    'DELETE /api/busy-schedules/*',
  ].join(','),
)
const realApiRoutes = [
  ...parseRealApiRoutes('GET /api/order-drafts*,POST /api/order-drafts*,DELETE /api/order-drafts*'),
  ...parseRealApiRoutes('GET /api/admin/monitoring-objects*,POST /api/admin/monitoring-objects*,PUT /api/admin/monitoring-objects*,DELETE /api/admin/monitoring-objects*,GET /api/monitoring-objects/catalog'),
  ...parseRealApiRoutes(import.meta.env.VITE_REAL_API_ROUTES),
  ...parseRealApiRoutes('GET /api/manager/missions/*/financial-summary'),
  ...parseRealApiRoutes('GET /api/missions/*/workspace-version'),
  ...parseRealApiRoutes([
    'GET /api/orders/*/scope-revisions*',
    'POST /api/orders/*/scope-revisions/*/checklist-review',
    'POST /api/orders/*/scope-revisions/*/checklist-review/readiness',
    'POST /api/orders/*/scope-revisions/*/checklist-review/suggestions',
    'GET /api/orders/*/checklist-history*',
  ].join(',')),
  ...depositRefundApiRoutes,
  ...busyScheduleApiRoutes,
  ...notificationApiRoutes,
  ...parseRealApiRoutes(
    'GET /api/admin/config/checklist-image-ai,PUT /api/admin/config/checklist-image-ai',
  ),
  ...parseRealApiRoutes('GET /api/admin/ai-ops/traces/*'),
]

/** Order v2 and object-order flags default to enabled in app builds unless explicitly set to 'false'. */
export function orderV2Flag(value: string | undefined): boolean {
  if (value === 'true') return true
  if (value === 'false') return false
  return import.meta.env.MODE !== 'test'
}

export const env = {
  objectsAdminEnabled: orderV2Flag(import.meta.env.VITE_ODMS_OBJECTS_ADMIN_ENABLED),
  objectServicesAdminEnabled: orderV2Flag(import.meta.env.VITE_ODMS_OBJECT_SERVICES_ADMIN_ENABLED),
  objectsWizardEnabled: orderV2Flag(import.meta.env.VITE_ODMS_OBJECTS_WIZARD_ENABLED),
  objectServicesReadEnabled: orderV2Flag(import.meta.env.VITE_ODMS_OBJECT_SERVICES_READ_ENABLED),
  apiBaseUrl: apiBaseUrl ?? 'http://localhost:8080',
  cognitoDomain,
  cognitoClientId,
  cognitoRedirectSignIn,
  useMockApi,
  mockLatencyMs,
  realApiRoutes,
  testPaymentsEnabled:
    (import.meta.env.DEV || import.meta.env.MODE === 'test') &&
    import.meta.env.VITE_ENABLE_TEST_PAYMENT === 'true',
} as const

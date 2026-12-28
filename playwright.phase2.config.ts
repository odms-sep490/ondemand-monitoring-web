import { defineConfig } from '@playwright/test'
import shared from './playwright.config'

const port = Number(process.env.E2E_PORT ?? 5297)
const origin = 'http://localhost:' + port
const enabled = process.env.P2_ROLLBACK !== '1'
export default defineConfig({
  ...shared,
  testMatch: '**/phase2/*.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 120_000,
  use: { ...shared.use, baseURL: origin, serviceWorkers: 'block' },
  webServer: {
    command:
      'node ./node_modules/vite/bin/vite.js --port ' + port + ' --strictPort',
    url: origin,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      VITE_USE_MOCK_API: 'true',
      VITE_API_BASE_URL: origin,
      VITE_ODMS_OBJECTS_WIZARD_ENABLED: String(enabled),
      VITE_REAL_API_ROUTES: 'POST /api/orders/area-validation,POST /api/orders',
    },
  },
})

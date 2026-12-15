import base from './playwright.config'
import { defineConfig } from '@playwright/test'

// Own port and mock backend, so MiMi suites never attach to a dev server wired to the real API.
const PORT = 5190
const ORIGIN = `http://localhost:${PORT}`

export default defineConfig({
  ...base,
  testMatch: ['mimi-v26-workflow.e2e.ts', 'mimi-v21-ui-explorer.e2e.ts', 'mimi-phase2-real-e2e.e2e.ts'],
  workers: 1,
  timeout: 240_000,
  use: { ...base.use, baseURL: ORIGIN },
  webServer: {
    command: `node ./node_modules/vite/bin/vite.js --port ${PORT} --strictPort`,
    url: ORIGIN,
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      VITE_USE_MOCK_API: 'true',
      VITE_API_BASE_URL: ORIGIN,
      VITE_REAL_API_ROUTES:
        'GET /api/weather/forecast,POST /api/orders,GET /api/geocoding/candidates,GET /api/geocoding/search,GET /api/checklists/catalog,POST /api/customer/order-conversations/mimi-route,POST /api/customer/order-conversations/*/speech/stream',
    },
  },
})

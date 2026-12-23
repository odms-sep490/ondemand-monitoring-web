import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e/live',
  testMatch: '**/realtime.e2e.ts',
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:5193',
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH },
  },
  webServer: {
    command:
      'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5193 --strictPort',
    url: 'http://127.0.0.1:5193',
    reuseExistingServer: false,
    env: {
      VITE_REALTIME_PLANNING: process.env.RT07_PLANNING ?? 'false',
      VITE_REALTIME_WORK_EVENTS: process.env.RT04_CLIENT ?? 'false',
      VITE_USE_MOCK_API: 'false',
      VITE_API_BASE_URL: 'http://127.0.0.1:18242',
    },
  },
})

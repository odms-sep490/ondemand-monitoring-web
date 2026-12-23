import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e/live',
  testMatch: '**/account-settings.e2e.ts',
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:5194',
    launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH },
  },
  webServer: {
    command:
      'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5194 --strictPort',
    url: 'http://127.0.0.1:5194',
    reuseExistingServer: false,
    env: {
      VITE_USE_MOCK_API: 'false',
      VITE_API_BASE_URL: 'http://127.0.0.1:18241',
    },
  },
})

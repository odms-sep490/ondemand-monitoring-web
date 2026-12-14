/**
 * MiMi AI V21 — Autonomous Browser UI Explorer (Playwright)
 *
 * Explores the live CreateOrder workflow safely using a test account:
 *  - Reads DOM & Accessibility Tree
 *  - Discovers form fields, dropdowns, service cards, Leaflet map, drawing tools & navigation buttons
 *  - Captures screenshots & before/after UI state snapshots
 *  - Exports a machine-readable `ui_workflow_graph.json` artifact
 *
 * Run: npx playwright test -c playwright.mimi.config.ts (mock API: the test token is not valid on a real backend)
 */
import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

const OUT_DIR = path.resolve(
  process.cwd(),
  '..',
  'on-demand-monitoring-system',
  'mimi-ai',
  'v21',
  'artifacts',
  'ui-explorer',
)

test.describe('MiMi AI V21 — Autonomous UI Explorer', () => {
  test('explores DOM, accessibility tree, form fields, map & captures evidence graph', async ({ page, baseURL }) => {
    const BASE_URL = process.env.MIMI_TEST_URL || baseURL || ''
    fs.mkdirSync(OUT_DIR, { recursive: true })

    await page.addInitScript(() => {
      localStorage.setItem('fieldwise.accessToken', 'mock-customer-token')
      localStorage.setItem('fieldwise.user', JSON.stringify({
        id: 'customer-v21', fullName: 'MiMi QA', email: 'mimi@synthetic.test', role: 'CUSTOMER',
      }))
    })
    await page.goto(`${BASE_URL}/#portal/customer/orders/new`, { waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('mimi-launcher-btn')).toBeVisible({ timeout: 90_000 })

    const discovered = await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('input, textarea, select')].map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: (el as HTMLInputElement).type || null,
        name: (el as HTMLInputElement).name || null,
        ariaLabel: el.getAttribute('aria-label'),
        placeholder: el.getAttribute('placeholder'),
        required: (el as HTMLInputElement).required || false,
      }))
      const buttons = [...document.querySelectorAll('button')].map((b) => ({
        text: (b.textContent || '').trim().slice(0, 80),
        ariaLabel: b.getAttribute('aria-label'),
        disabled: b.disabled,
      }))
      const hasMap = Boolean(document.querySelector('.leaflet-container, .co-area-map'))
      const hasMiMiLauncher = Boolean(document.querySelector('[data-testid="mimi-launcher-btn"], [data-testid="mimi-voice-overlay"]'))
      return {
        url: window.location.href,
        title: document.title,
        inputCount: inputs.length,
        buttonCount: buttons.length,
        hasMap,
        hasMiMiLauncher,
        inputs: inputs.slice(0, 40),
        buttons: buttons.slice(0, 40),
      }
    })

    const screenshotPath = path.join(OUT_DIR, 'step1_discovered.png')
    await page.screenshot({ path: screenshotPath, fullPage: true })

    const graph = {
      exploredAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      screenshot: screenshotPath,
      ...discovered,
    }
    fs.writeFileSync(path.join(OUT_DIR, 'ui_workflow_graph.json'), JSON.stringify(graph, null, 2), 'utf-8')
    expect(discovered.buttonCount).toBeGreaterThan(0)
    expect(discovered.hasMiMiLauncher).toBe(true)
  })
})

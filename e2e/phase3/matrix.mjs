// Offline presentation/interaction matrix. Run acceptance.mjs separately for real Spring APIs.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { tmpdir } from 'node:os'
import { performance } from 'node:perf_hooks'
import { resolve } from 'node:path'

const origin = 'http://127.0.0.1:53213'
process.env.VITE_API_BASE_URL = origin
const server = await createServer({
  configFile: false,
  envDir: false,
  cacheDir: resolve(tmpdir(), 'odms-phase3-matrix-vite'),
  server: { host: '127.0.0.1', port: 53213, strictPort: true },
  optimizeDeps: {
    include: ['react', 'react-dom/client', 'antd', '@ant-design/icons'],
  },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: process.env.P312_BROWSER || 'chrome',
  })
  const entry = { id: 'r', revision: 1, createdAt: '2026-12-01' }
  const shape = {
    type: 'Polygon',
    coordinates: [
      [
        [106, 10],
        [107, 11],
        [107, 10],
        [106, 10],
      ],
    ],
  }
  const snapshot = {
    entry,
    body: {
      schemaVersion: 2,
      area: { address: 'F04', coverageArea: shape },
      objects: [
        {
          id: 'a',
          name: 'Alpha',
          typeCode: 'SPORTS',
          geometry: shape,
          answers: {},
          referenceIds: ['bad'],
        },
      ],
      serviceApplications: [],
      customServiceRequests: [],
      pairReasons: [],
    },
    report: { zones: [] },
    catalog: { types: [], fields: [] },
    assessment: { areaM2: 100, warnings: [] },
  }
  for (const width of [1360, 390])
    for (const lang of ['vi', 'en'])
      for (const enabled of [true, false]) {
        const page = await browser.newPage({ viewport: { width, height: 860 } })
        const calls = []
        await page.route('**/*', (route) => {
          const url = new URL(route.request().url())
          if (url.origin !== origin) return route.abort()
          if (!url.pathname.startsWith('/api/')) return route.continue()
          calls.push(url.pathname)
          if (url.pathname.endsWith('/references/bad'))
            return route.fulfill({
              status: 404,
              json: { message: 'Photo unavailable' },
            })
          const data = url.pathname.endsWith('/review-issues')
            ? { revision: 'r', groups: 0, open: 0, issues: [] }
            : url.pathname.endsWith('/r')
              ? snapshot
              : [entry]
          return route.fulfill({ json: { success: true, data } })
        })
        await page.goto(origin + '/e2e/phase3/live.html?fixture')
        await page.waitForFunction(() => window.p312)
        await page.evaluate(
          ({ enabled, lang }) =>
            window.p312.renderFixture(
              {
                id: 'o',
                code: 'F04',
                scopeRevisionId: 'r',
                managerReview: enabled ? {} : undefined,
              },
              lang,
            ),
          { enabled, lang },
        )
        if (!enabled)
          await page
            .locator('button[aria-expanded=false]')
            .first()
            .press('Enter')
        const retry = page.getByRole('button', { name: /↻/ }).first()
        await retry.waitFor()
        await Promise.all([
          page.waitForResponse((r) => r.url().endsWith('/references/bad')),
          retry.press('Enter'),
        ])
        assert.equal(
          calls.filter((c) => c.endsWith('/references/bad')).length,
          2,
        )
        if (enabled) {
          const path = page.locator('path[aria-label=Alpha]')
          const dialog = page.getByRole('dialog')
          const samples = []
          // Include keyboard dispatch and Playwright visibility checks, exclude closing animation.
          const runs = lang === 'vi' ? 22 : 1
          for (let i = 0; i < runs; i++) {
            const start = performance.now()
            await path.press('Enter')
            await dialog.waitFor()
            if (i >= 2) samples.push(performance.now() - start)
            await page.keyboard.press('Escape')
            await dialog.waitFor({ state: 'hidden' })
          }
          if (samples.length)
            console.log('Drawer p95 ms', width, samples.sort((a, b) => a - b)[18])
          assert.equal(await path.getAttribute('aria-pressed'), 'true')
        }
        assert.equal(
          calls.filter((c) => c.endsWith('/review-issues')).length,
          enabled ? 1 : 0,
        )
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
          0,
        )
        console.log('PASS', width, lang, enabled)
        await page.close()
      }
} finally {
  await browser?.close()
  await server.close()
}

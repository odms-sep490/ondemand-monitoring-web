// Run from the isolated web checkout. Authentication only is provided by the Java test harness.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { checkPicker } from './picker.mjs'
const work = resolve(process.argv[2])
const session = Object.fromEntries(
  readFileSync(resolve(work, 'session.properties'), 'utf8')
    .split(/\r?\n/)
    .map((s) => s.split('=')),
)
assert.match(session.port, /^\d+$/)
const origin = 'http://127.0.0.1:53212'
const backend = 'http://127.0.0.1:' + session.port
const checklists = process.argv.includes('--checklists')
const evidence = resolve('test-results/phase3')
mkdirSync(evidence, { recursive: true })
Object.assign(process.env, {
  VITE_API_BASE_URL: origin,
  VITE_USE_MOCK_API: 'false',
  VITE_ODMS_OBJECT_SERVICES_READ_ENABLED: 'true',
  VITE_ODMS_OBJECTS_WIZARD_ENABLED: 'true',
  VITE_ODMS_OBJECT_SERVICES_ADMIN_ENABLED: 'true',
  VITE_ODMS_OBJECTS_ADMIN_ENABLED: 'true',
})
const server = await createServer({
  configFile: false,
  envDir: false,
  cacheDir: resolve(work, 'vite-cache'),
  server: {
    host: '127.0.0.1',
    port: 53212,
    strictPort: true,
    proxy: {
      '/api': checklists
        ? { target: backend, changeOrigin: true, headers: { Origin: backend } }
        : backend,
    },
  },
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
  const page = await browser.newPage({ viewport: { width: 1360, height: 890 } })
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => console.log(e.message))
  page.on('response', async (r) => {
    if (r.status() >= 400 && r.url().startsWith(origin + '/api/'))
      console.log(
        r.status(),
        new URL(r.url()).pathname,
        (await r.json().catch(() => ({}))).message,
      )
  })
  let role = 'ADMIN'
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== origin) return route.abort()
    if (!u.pathname.startsWith('/api/')) return route.continue()
    return route.continue({
      headers: {
        ...route.request().headers(),
        authorization: 'Bearer ' + session[role],
      },
    })
  })
  const go = async (screen) => {
    await page.goto(origin + '/e2e/phase3/live.html?' + screen)
    await page.waitForFunction(() => window.p312)
  }
  await go('admin')
  if (checklists) {
    const { checkRoles } = await import('../phase4/roles.mjs')
    const receipt = await checkRoles(page, origin, (next) => {
      role = next
    })
    writeFileSync(resolve(work, 'order'), receipt.orderId)
  } else {
    const count = await page.evaluate(() => window.p312.configure())
    assert.equal(count, 6)
    console.log('eligible', count)
    role = 'CUSTOMER'
    await go('customer')
    const id =
      existsSync(resolve(work, 'order')) &&
      existsSync(resolve(work, 'saved-id'))
        ? readFileSync(resolve(work, 'saved-id'), 'utf8')
        : await page.evaluate(() => window.p312.save())
    writeFileSync(resolve(work, 'saved-id'), id)
    console.log('saved F04')
    await page.reload()
    await page.waitForFunction(() => window.p312)
    await page.getByText('FPT HCM ' + id.slice(0, 8), { exact: true }).waitFor()
    await page
      .getByText('FPT HCM ' + id.slice(0, 8), { exact: true })
      .locator('../..')
      .getByRole('button', { name: 'Mở lại' })
      .click()
    await page.getByText(/Alpha/).first().waitFor()
    assert.equal(await page.evaluate((id) => window.p312.reopen(id), id), 3)
    await page.screenshot({
      path: resolve(evidence, 'customer.png'),
      fullPage: true,
    })
    await go('picker')
    const single = await page.evaluate(() => window.p312.save(true))
    await checkPicker(page, single, id, evidence)
    if (!existsSync(resolve(work, 'order')))
      writeFileSync(resolve(work, 'draft'), id)
    for (let n = 0; n < 60 && !existsSync(resolve(work, 'order')); n++)
      await page.waitForTimeout(500)
    const order = readFileSync(resolve(work, 'order'), 'utf8').trim()
    role = 'MANAGER'
    for (const width of [1360, 390])
      for (const lang of ['vi', 'en'])
        for (const enabled of [true, false]) {
          await page.setViewportSize({ width, height: 880 })
          let requests = 0
          const track = (req) => {
            if (req.url().endsWith('/review-issues')) requests++
          }
          page.on('request', track)
          await go('manager')
          await page.evaluate(
            (args) => window.p312.review(...args),
            [order, lang, enabled],
          )
          if (!enabled)
            await page.locator('button[aria-expanded=false]').first().click()
          await page
            .locator('article strong')
            .filter({ hasText: 'Alpha' })
            .first()
            .waitFor()
          if (enabled) {
            await page.locator('path[aria-label=Alpha]').press('Enter')
            await page.getByRole('dialog').waitFor()
            await page.keyboard.press('Escape')
            await page.getByRole('dialog').waitFor({ state: 'hidden' })
          }
          assert.equal(requests, enabled ? 1 : 0)
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          )
          assert.equal(overflow, 0)
          console.log('Manager', width, lang, enabled, requests, overflow)
          await page.screenshot({
            path: resolve(evidence, [width, lang, enabled].join('-') + '.png'),
            fullPage: true,
          })
          page.off('request', track)
        }
  }
  writeFileSync(resolve(work, 'done'), 'ok')
} finally {
  await browser?.close()
  await server.close()
}

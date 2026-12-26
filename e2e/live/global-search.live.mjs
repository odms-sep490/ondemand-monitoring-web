import { chromium, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const origin = 'http://127.0.0.1:' + (process.env.GS_PORT || '5173')
const sessions = readFileSync(process.env.GS_FIXTURES, 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((line) => line.split(' '))
const browser = await chromium.launch({ channel: 'chrome' })
const paths = {
  CUSTOMER: 'customer/orders',
  MANAGER: 'manager/orders',
  STAFF: 'staff/missions',
  ADMIN: 'admin/accounts',
}
const mission = process.env.GS_MISSION
assert(mission)
try {
  for (const [role, path] of Object.entries(paths)) {
    const [, id, token] = sessions.find((s) => s[0] === role)
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    })
    page.setDefaultTimeout(15000)
    await page.addInitScript(
      ({ role, id, token, origin }) => {
        if (globalThis.location.origin !== origin) return
        globalThis.sessionStorage.setItem('fieldwise.accessToken', token)
        globalThis.sessionStorage.setItem(
          'fieldwise.user',
          JSON.stringify({
            role,
            id,
            email: 'fixture@example.test',
            fullName: 'Fixture',
          }),
        )
      },
      { role, id, token, origin },
    )
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    await page.route('https://**/*', (route) => route.abort())
    page.on('response', (r) => {
      if (r.url().includes('/api/search/'))
        console.log(role, r.status(), r.url().split('/').pop())
    })
    await page.goto(origin + '/#portal/' + path)
    const box = page.locator('.gs-root input')
    await expect(box).toBeVisible({ timeout: 40000 })
    if (role === 'STAFF') await expect(page.locator('.gs-local')).toBeVisible()
    if (role === 'CUSTOMER' || role === 'MANAGER') {
      if (process.env.GS_ORDER) {
        await box.fill(process.env.GS_ORDER)
        await page
          .locator('.gs-panel [role=group]')
          .first()
          .locator('[role=option]')
          .first()
          .click()
        await expect(page).toHaveURL(/\/orders\/[^/]+$/)
        await page.goBack()
        await expect(box).toBeVisible()
      }
    }
    await box.fill('giam sat')
    const services = page.locator(
      '.gs-panel [role=group][aria-label="Dịch vụ"]',
    )
    if (role === 'STAFF') {
      await expect(page.locator('.gs-status')).toHaveText(/kết quả/)
      await expect(services).toHaveCount(0)
      await box.press('Escape')
    } else {
      await services
        .getByRole('option')
        .filter({ hasText: 'Giám sát công trình' })
        .click()
      if (role === 'ADMIN') {
        await expect(page).toHaveURL(/\/services\/[^/]+\/checklists$/)
        await expect(
          page.locator('h2').filter({ hasText: 'Giám sát công trình' }).first(),
        ).toBeVisible()
        await expect(page.locator('.gs-service')).toHaveCount(0)
        await page.goBack()
      } else {
        const preview = page.locator('.gs-service')
        await expect(preview.locator('h2')).toHaveText('Giám sát công trình')
        await expect(preview.locator('li')).toHaveCount(2)
        await expect(preview.locator('li').first()).toContainText('4 ảnh')
        await expect(preview.locator('li').last()).toContainText('1 video')
        await expect(preview.locator('.gs-outputs')).toHaveCount(
          role === 'CUSTOMER' ? 1 : 0,
        )
        await expect(preview.locator('img')).toHaveCount(
          role === 'CUSTOMER' ? 1 : 0,
        )
        if (role === 'CUSTOMER') {
          await expect
            .poll(() =>
              preview.locator('img').evaluate((img) => img.naturalWidth),
            )
            .toBeGreaterThan(0)
          await expect(preview.locator('.gs-outputs')).toContainText('4 ảnh')
          await expect(preview.locator('.gs-outputs')).toContainText('1 video')
        }
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 844 })
          await expect
            .poll(() =>
              preview.evaluate(
                (el) =>
                  el.scrollWidth <= el.clientWidth &&
                  el.getBoundingClientRect().left >= 0 &&
                  el.getBoundingClientRect().right <= globalThis.innerWidth,
              ),
            )
            .toBe(true)
          if (process.env.GS_SHOTS)
            await page.screenshot({
              path:
                process.env.GS_SHOTS +
                '/' +
                role +
                '-service-' +
                width +
                '.png',
            })
        }
        await page.keyboard.press('Escape')
        await expect(preview).not.toBeVisible()
        await page.setViewportSize({ width: 1440, height: 900 })
      }
    }
    await box.fill(role === 'ADMIN' ? 'seed.customer' : mission)
    const first = page.locator('.gs-panel [role=option]').first()
    await expect(first).toBeVisible()
    if (role !== 'ADMIN') await expect(first).toContainText(mission)
    if (process.env.GS_SHOTS)
      await page.screenshot({
        path: process.env.GS_SHOTS + '/' + role + '.png',
      })
    await box.press('Escape')
    await expect(page.locator('.gs-panel')).not.toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.gs-trigger').click()
    await box.fill(role === 'ADMIN' ? 'seed.customer' : mission)
    await expect(first).toBeVisible()
    assert(
      await page
        .locator('.gs-panel')
        .evaluate(
          (el) => el.getBoundingClientRect().right <= globalThis.innerWidth,
        ),
    )
    if (process.env.GS_SHOTS)
      await page.screenshot({
        path: process.env.GS_SHOTS + '/' + role + '-mobile.png',
      })
    const detail = page.waitForResponse((r) => {
      const path = new URL(r.url()).pathname
      if (role === 'ADMIN') return /^\/api\/admin\/users\/[^/]+$/.test(path)
      if (role === 'CUSTOMER') return path.endsWith('/report')
      return /^\/api\/missions\/[^/]+$/.test(path) && !path.endsWith('/mine')
    })
    await box.press('Enter')
    await expect(page).toHaveURL(
      role === 'ADMIN'
        ? /\/accounts\/[^/]+$/
        : role === 'CUSTOMER'
          ? /\/missions\/[^/]+\/report$/
          : role === 'MANAGER'
            ? /\/missions\/[^/]+\/detail$/
            : /\/missions\/[^/]+$/,
    )
    assert.equal((await detail).status(), 200)
    assert.deepEqual(errors, [])
    await page.close()
    console.log(role, 'OK')
  }
} finally {
  await browser.close()
}

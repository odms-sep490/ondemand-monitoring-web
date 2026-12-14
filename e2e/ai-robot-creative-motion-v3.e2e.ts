import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'

const SCREENSHOT_DIR = path.resolve('test-results/mimi-motion')

async function setupCustomerSession(page: Page) {
  let revision = 0
  const messages: Array<{ role: 'user' | 'assistant'; content: string; requestId?: string }> = []

  await page.route('**/api/customer/order-conversations**', async (route) => {
    const req = route.request()
    const url = req.url()
    if (req.method() === 'POST' && url.endsWith('/speech')) {
      // Return a tiny valid silent WAV header so speech UI doesn't error in offline E2E.
      const wav = Buffer.alloc(64)
      wav.write('RIFF', 0)
      wav.writeUInt32LE(56, 4)
      wav.write('WAVEfmt ', 8)
      wav.writeUInt32LE(16, 16)
      wav.writeUInt16LE(1, 20)
      wav.writeUInt16LE(1, 22)
      wav.writeUInt32LE(16000, 24)
      wav.writeUInt32LE(32000, 28)
      wav.writeUInt16LE(2, 32)
      wav.writeUInt16LE(16, 34)
      wav.write('data', 36)
      wav.writeUInt32LE(20, 40)
      await route.fulfill({ status: 200, contentType: 'audio/wav', body: wav })
      return
    }
    if (req.method() === 'POST' && url.endsWith('/messages')) {
      const body = req.postDataJSON() as { text?: string; requestId?: string }
      revision += 1
      messages.push({ role: 'user', content: body.text ?? '', requestId: body.requestId })
      messages.push({
        role: 'assistant',
        content: 'Đã ghi nhận lựa chọn của anh/chị. Anh/chị tiếp tục chọn mục đích chuyến bay bên dưới nhé.',
      })
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'e2e-v3-session',
          revision,
          state: { messages, fields: {} },
        }),
      })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'e2e-v3-session',
        revision,
        state: { messages, fields: {} },
      }),
    })
  })

  await page.addInitScript(() => {
    localStorage.setItem('fieldwise.accessToken', 'mock-customer-token')
    localStorage.setItem(
      'fieldwise.user',
      JSON.stringify({
        id: 'customer-v3-visual',
        fullName: 'Visual Audit Customer',
        email: 'visual@example.test',
        role: 'CUSTOMER',
      }),
    )
    localStorage.removeItem('odm.customer.createOrderDraft.v2')
  })

  await page.goto('/#portal/customer/orders/new')
  await expect(page.getByTestId('mimi-launcher-btn')).toBeVisible({ timeout: 15_000 })
}

test('MiMi launcher, avatar and service controls work on desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await setupCustomerSession(page)
  const launcher = page.getByTestId('mimi-launcher-btn')
  await expect(launcher.locator('[data-rig-mode="image"] img')).toBeVisible()
  await launcher.hover()
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'launcher.png') })
  await launcher.click()
  const overlay = page.getByTestId('mimi-voice-overlay')
  await expect(overlay.locator('.mimi-avatar-wrap img')).toBeVisible()
  await page.getByTestId('mimi-mute-btn').click()
  for (const name of ['Giám sát công trình', 'Giám sát rừng', 'Kiểm tra nhà xưởng', 'Giám sát khu vực']) {
    const button = page.getByRole('button', { name: new RegExp(name) }).first()
    await button.scrollIntoViewIfNeeded()
    await expect(button).toBeInViewport()
  }
  const service = page.getByRole('button', { name: /Giám sát công trình/ }).first()
  await service.click()
  await expect(service).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#co-flight-purpose')).toBeVisible()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(overlay).toBeInViewport()
    expect(await overlay.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'overlay-' + width + '.png') })
  }
  await page.getByTestId('mimi-stop-btn').click()
  await expect(overlay).toBeHidden()
  await expect(launcher).toBeVisible()
  await expect(service).toHaveAttribute('aria-pressed', 'true')
})

test('MiMi avatar stays still under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await setupCustomerSession(page)
  await page.getByTestId('mimi-launcher-btn').click()
  const avatar = page.getByTestId('mimi-voice-overlay').locator('[data-rig-mode="image"]')
  await expect(avatar).toBeVisible()
  await expect.poll(() => avatar.evaluate(el =>
    el.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length,
  )).toBe(0)
  const position = await avatar.evaluate(el => getComputedStyle(el).transform)
  await page.waitForTimeout(300)
  expect(await avatar.evaluate(el => getComputedStyle(el).transform)).toBe(position)
})

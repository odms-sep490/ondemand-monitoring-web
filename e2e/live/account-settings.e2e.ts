import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const base = 'http://127.0.0.1:18241/api'
const dir = process.env.AS20_FIXTURES
test.skip(!dir, 'Start AccountSettingsDevHarness first')
for (const role of ['CUSTOMER', 'MANAGER', 'STAFF', 'ADMIN']) {
  test(
    role +
      ' can replace, reload, remove avatar and sign out via Cognito with stateless JWTs',
    async ({ page: mainPage, browser, request }) => {
      let page = await browser.newPage({ baseURL: 'http://127.0.0.1:5194' })
      const sessions = readFileSync(join(dir!, 'fixtures'), 'utf8')
        .trim()
        .split(/\r?\n/)
        .map((line) => line.split(' '))
        .filter((line) => line[0] === role)
      const token = sessions[0][2]
      const get = (value: string) =>
        request.get(base + '/users/me', {
          headers: { Authorization: 'Bearer ' + value },
        })
      for (const [, , value] of sessions)
        expect((await get(value)).status()).toBe(200)
      async function openProfile(token: string) {
        await page.addInitScript(
          ({ token, role, id }) => {
            if (
              location.protocol === 'http:' &&
              !localStorage.getItem('initialized')
            ) {
              sessionStorage.setItem('fieldwise.accessToken', token)
              sessionStorage.setItem(
                'fieldwise.user',
                JSON.stringify({
                  role,
                  id,
                  fullName: 'Fixture',
                  email: 'fixture@example.test',
                }),
              )
              localStorage.setItem('initialized', '1')
            }
          },
          { token, role, id: sessions[0][1] },
        )
        await page.goto(
          '/' +
            (role === 'ADMIN'
              ? '#portal/admin/profile'
              : role === 'STAFF'
                ? '#portal/staff/profile'
                : '#profile'),
        )
      }
      await openProfile(sessions[1][2])
      await page
        .context()
        .addCookies([
          {
            name: 'OMSS_REFRESH_TOKEN',
            value: 'refresh-' + role + '::fixture',
            url: 'http://127.0.0.1:18241',
            httpOnly: true,
          },
        ])
      await page.getByRole('button', { name: 'Bảo mật', exact: true }).click()
      const current = page.waitForResponse(
        (r) =>
          r.url().endsWith('/auth/logout') && r.request().method() === 'POST',
      )
      await page
        .locator('.up-sessions')
        .getByRole('button', { name: 'Đăng xuất', exact: true })
        .click()
      expect((await current).status()).toBe(200)
      await expect(page).toHaveURL(/#auth\/login/)
      expect((await get(sessions[1][2])).status()).toBe(200)
      await page.close()
      page = mainPage
      await openProfile(token)
      const button = (name: string) =>
        page.getByRole('button', { name, exact: true })
      const dialog = page.getByRole('dialog')
      const avatar = page.locator('img.up-avatar')
      for (const color of ['blue', 'green']) {
        await button('Đổi ảnh đại diện').click()
        const url = await page.evaluate((color) => {
          const canvas = document.createElement('canvas')
          canvas.width = 720
          canvas.height = 600
          const g = canvas.getContext('2d')!
          g.fillStyle = color
          g.fillRect(0, 0, 720, 600)
          return canvas.toDataURL()
        }, color)
        await dialog.locator('input[type=file]').setInputFiles({
          name: 'avatar.png',
          mimeType: 'image/png',
          buffer: Buffer.from(url.split(',')[1], 'base64'),
        })
        await expect(button('Lưu ảnh')).toBeEnabled()
        await page.getByRole('slider').press('ArrowRight')
        const response = page.waitForResponse(
          (r) =>
            r.url().endsWith('/me/avatar') && r.request().method() === 'PUT',
        )
        await button('Lưu ảnh').click()
        expect((await response).status()).toBe(204)
        await expect(dialog).toBeHidden()
        await expect
          .poll(async () =>
            avatar.evaluateAll(
              (images) => (images[0] as HTMLImageElement)?.naturalWidth,
            ),
          )
          .toBe(512)
        await page.reload()
        await expect
          .poll(async () =>
            avatar.evaluateAll(
              (images) => (images[0] as HTMLImageElement)?.naturalWidth,
            ),
          )
          .toBe(512)
      }
      await button('Xóa ảnh').click()
      await dialog.getByRole('button', { name: 'Xóa ảnh' }).click()
      await expect(avatar).toHaveCount(0)
      await page.evaluate(
        (token) =>
          new Promise<void>((resolve, reject) => {
            const socket = new WebSocket('ws://127.0.0.1:18241/ws')
            socket.onopen = () =>
              socket.send(
                'CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer ' +
                  token +
                  '\n\n\0',
              )
            socket.onmessage = (event) =>
              event.data.startsWith('CONNECTED')
                ? resolve()
                : reject(new Error('STOMP rejected'))
            socket.onclose = (event) =>
              sessionStorage.setItem('as20.close', String(event.code))
            socket.onerror = () =>
              reject(new Error('Websocket connection failed'))
          }),
        sessions[1][2],
      )
      await button('Bảo mật').click()
      await button('Đăng xuất mọi thiết bị').click()
      await dialog.getByRole('button', { name: 'Hủy' }).click()
      await expect(dialog).toBeHidden()
      expect((await get(token)).status()).toBe(200)
      await button('Đăng xuất mọi thiết bị').click()
      const all = page.waitForResponse(
        (r) =>
          r.url().endsWith('/auth/logout-all') &&
          r.request().method() === 'POST',
      )
      await dialog
        .getByRole('button', { name: 'Đăng xuất mọi thiết bị' })
        .click()
      await expect(page).toHaveURL(/#auth\/login/)
      expect((await all).status()).toBe(200)
      expect(
        await page.evaluate(() => sessionStorage.getItem('as20.close')),
      ).toBeNull()
      // Old JWTs remain usable until expiry even after Cognito rejects refresh.
      for (const [, , value] of sessions)
        expect((await get(value)).status()).toBe(200)
    },
  )
}

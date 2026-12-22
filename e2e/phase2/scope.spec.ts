import { expect, test } from '@playwright/test'

const rollback = process.env.P2_ROLLBACK === '1'
const polygon = (x: number, y: number, size: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [x, y],
      [x + size, y],
      [x + size, y + size],
      [x, y + size],
      [x, y],
    ],
  ],
})
const id = '92ea0aba-6e89-4f38-9c62-c9e3b4089dd4'
const title = 'FPT University · HCM'
const area = {
  coverageArea: polygon(106.808, 10.84, 0.005),
  coverageAreaShape: 'RECTANGLE',
  address: title,
  coverageAreaCenter: null,
  radiusM: 0,
}
const catalog = {
  version: 1,
  settings: {
    objectLimit: 20,
    warnAt: 15,
    osmEnabled: true,
    photoMb: 10,
    totalMb: 100,
    photosPerOrder: 30,
    photosPerObject: 5,
  },
  types: [
    {
      code: 'WHOLE_AREA',
      nameEn: 'Whole area',
      nameVi: 'Toàn khu vực',
      fields: [],
    },
    {
      code: 'BUILDING',
      nameEn: 'Building',
      nameVi: 'Tòa nhà',
      allowManual: true,
      fields: [],
    },
  ],
  fields: [],
}
const objects = Array.from({ length: 20 }, (_, i) => ({
  id: '28845983-70db-42a5-8786-' + String(i).padStart(12, '0'),
  name: 'Campus ' + (i + 1),
  description: '',
  typeCode: 'BUILDING',
  shape: 'RECTANGLE',
  answers: {},
  geometry: polygon(
    106.8082 + (i % 5) * 0.0008,
    10.8402 + Math.floor(i / 5) * 0.001,
    0.00045,
  ),
}))
const suggestion = {
  key: 'way/42',
  geometry: objects[1].geometry,
  typeCode: 'BUILDING',
  name: 'FPT Library',
  areaM2: 2100,
  portion: 1,
  coverage: 0.01,
  status: 'INSIDE',
}

for (const lang of ['vi', 'en']) {
  test(
    (rollback ? 'legacy' : 'objects') + ' · ' + lang,
    async ({ page, baseURL }, info) => {
      const vi = lang === 'vi'
      const mobile = !vi
      await page.setViewportSize(
        mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
      )
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.addInitScript((language) => {
        localStorage.setItem('odm-lang', language)
        localStorage.setItem('fieldwise.accessToken', 'mock-customer-token')
        localStorage.setItem(
          'fieldwise.user',
          JSON.stringify({
            id: 'customer-audit',
            email: 'customer@example.test',
            fullName: 'FPT Customer',
            role: 'CUSTOMER',
          }),
        )
      }, lang)
      let draft = {
        id,
        version: 1,
        updatedAt: '2026-12-18',
        expiresAt: '2027-01-17',
        body: { area, step: 'OBJECTS', catalogVersion: 1, objects },
      }
      let apiCalls = 0,
        submits = 0
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== baseURL) return route.abort()
        const path = url.pathname
        if (!path.startsWith('/api/')) return route.continue()
        const ok = (data: unknown) =>
          route.fulfill({ json: { success: true, data } })
        if (
          path.startsWith('/api/order-drafts') ||
          path.startsWith('/api/monitoring-objects')
        )
          apiCalls++
        if (path.endsWith('/submit') || path === '/api/orders') {
          submits++
          return route.abort()
        }
        if (path.endsWith('/catalog')) return ok(catalog)
        if (path.endsWith('/object-searches') || path.endsWith('/job')) {
          if (path.endsWith('/object-searches'))
            await new Promise((resolve) => setTimeout(resolve, 1600))
          const items = suggestion.name.includes(
            url.searchParams.get('text') ?? '',
          )
            ? [suggestion]
            : []
          return ok({
            jobId: 'job',
            state: 'READY',
            waitSeconds: 0,
            total: items.length,
            items,
            complete: true,
          })
        }
        if (path.endsWith('/objects/validate'))
          return ok({
            zones: objects.map((x) => ({
              id: x.id,
              source: 'MANUAL',
              status: 'INSIDE',
              pieces: [],
              areaM2: 2100,
              objectRatio: 1,
              areaRatio: 0.01,
            })),
            pairs: objects.flatMap((a, i) =>
              objects.slice(i + 1).map((b) => ({
                a: a.id,
                b: b.id,
                relation: 'DISJOINT',
                decision: 'ALLOW',
                iou: 0,
              })),
            ),
            split: [],
          })
        if (path === '/api/order-drafts') {
          if (route.request().method() === 'POST') {
            const update = route.request().postDataJSON()
            if (update.version !== draft.version)
              return route.fulfill({ status: 409, json: { success: false } })
            draft = { ...draft, version: draft.version + 1, body: update.body }
            return ok(draft)
          }
          return ok([
            {
              id,
              version: draft.version,
              count: objects.length,
              address: title,
              expiresAt: draft.expiresAt,
            },
          ])
        }
        if (path.endsWith('/' + id)) return ok(draft)
        return ok([])
      })
      await page.goto('/#portal/customer/orders/new')
      const root = page.locator('.od-wizard')
      if (rollback) {
        await expect(page.locator('.co-page')).toBeVisible({ timeout: 45000 })
        await expect(root).toHaveCount(0)
        await expect(page.locator('.co-action-dock')).toBeVisible()
        expect(apiCalls).toBe(0)
      } else {
        const open = page.getByRole('button', {
          name: vi ? 'Mở lại' : 'Resume',
        })
        await expect(root).toBeVisible({ timeout: 45000 })
        await open.focus()
        await page.keyboard.press('Enter')
        const list = root.locator('.od-list > button')
        await expect(list).toHaveCount(20)
        const search = page.getByPlaceholder(vi ? 'Tìm tên' : 'Search names')
        await expect(search).toBeVisible()
        await expect(
          page.getByRole('button', { name: /FPT Library/ }),
        ).toBeVisible()
        await expect(search).toHaveAccessibleName(
          vi ? 'Tìm tên' : 'Search names',
        )
        await list.nth(2).focus()
        await page.keyboard.press('Space')
        await expect(list.nth(2)).toHaveAttribute('aria-pressed', 'true')
        const filterTimes = await root.evaluate(async (el) => {
          const field = Array.from(
            el.querySelectorAll<HTMLInputElement>('input'),
          ).find(
            (i) =>
              i.placeholder === 'Tìm tên' || i.placeholder === 'Search names',
          )!
          const setValue = Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'value',
          )!.set!
          const timings: number[] = []
          for (let i = 0; i < 20; i++) {
            const start = performance.now()
            setValue.call(field, i % 2 ? '' : 'missing')
            field.dispatchEvent(new Event('input', { bubbles: true }))
            while (
              Boolean(el.textContent?.includes('FPT Library')) !==
              (i % 2 === 1)
            ) {
              if (performance.now() - start > 5000)
                throw Error('Filter timed out')
              await new Promise(requestAnimationFrame)
            }
            timings.push(performance.now() - start)
          }
          return timings.sort((a, b) => a - b)[18]
        })
        console.log('Phase2', lang, 'filter p95 (ms)', filterTimes)
        await search.fill('missing')
        await expect(
          page.getByRole('button', { name: /FPT Library/ }),
        ).toHaveCount(0)
        await search.clear()
        await expect(
          page.getByRole('button', { name: /FPT Library/ }),
        ).toBeVisible()
        const metrics = await root.evaluate(async (el) => {
          const buttons =
            el.querySelectorAll<HTMLButtonElement>('.od-list > button')
          const times: number[] = []
          const selected: number[] = []
          for (let i = 1; i <= 21; i++) {
            const b = buttons[i % 20]
            const start = performance.now()
            b.click()
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => {
                if (i > 1) selected.push(performance.now() - start)
                requestAnimationFrame(() => resolve())
              }),
            )
            if (b.getAttribute('aria-pressed') !== 'true')
              throw Error('Selection lost')
            if (i > 1) times.push(performance.now() - start)
          }
          return {
            selection: selected.sort((a, b) => a - b)[18],
            paint: times.sort((a, b) => a - b)[18],
          }
        })
        console.log('Phase2', lang, 'selection + form p95 (ms)', metrics)
        await expect(
          root.getByRole('group', {
            name: vi ? 'Đối tượng đã chọn' : 'Selected objects',
          }),
        ).toBeVisible()
        await page.screenshot({
          path: info.outputPath(lang + '-editor.png'),
          fullPage: true,
        })
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        ).toBeLessThanOrEqual(1)
        const confirmButton = root.getByRole('button', {
          name: vi ? 'Xác nhận đối tượng' : 'Confirm objects',
        })
        const confirmations: number[] = []
        for (let sample = 0; sample < 20; sample++) {
          await expect(confirmButton).toBeEnabled()
          const start = await page.evaluate(() => performance.now())
          await confirmButton.click()
          await expect(
            root.getByText(vi ? 'Đã xác nhận đối tượng' : 'Objects confirmed'),
          ).toBeVisible()
          await expect.poll(() => draft.body.step).toBe('READY')
          confirmations.push(
            (await page.evaluate(() => performance.now())) - start,
          )
          if (sample < 19)
            await root
              .getByRole('button', {
                name: vi ? 'Chỉnh sửa' : 'Edit',
                exact: true,
              })
              .click()
        }
        console.log(
          'Phase2',
          lang,
          'confirm 20 p95 (ms)',
          confirmations.sort((a, b) => a - b)[18],
        )
        await expect(
          root.getByRole('button', {
            name: vi ? 'Chọn dịch vụ' : 'Choose service',
          }),
        ).toHaveCount(0)
        await page.reload()
        await expect(open).toBeVisible()
        await open.click()
        await expect(
          root.getByText('Campus 20', { exact: false }),
        ).toBeVisible()
        expect(draft.body.step).toBe('READY')
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(1)
      expect(errors).toEqual([])
      expect(submits).toBe(0)
      await page.screenshot({
        path: info.outputPath(lang + '.png'),
        fullPage: true,
      })
    },
  )
}

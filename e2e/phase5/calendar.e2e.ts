import { test, expect } from '@playwright/test'

for (const width of [390, 1366]) {
  test(
    'calendar revision and working minutes ' + width,
    async ({ page, baseURL }) => {
      test.setTimeout(90000)
      await page.setViewportSize({ width, height: 844 })
      let calendar = {
        revision: 0,
        enabled: false,
        opens: 480,
        closes: 1020,
        weekdays: [1, 2, 3, 4, 5],
        holidays: [] as string[],
      }
      let extended = false
      await page.route('**/*', async (route) => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== baseURL) return route.abort()
        if (!url.pathname.startsWith('/api/')) return route.continue()
        const send = (data: unknown) =>
          route.fulfill({ json: { success: true, data } })
        if (url.pathname === '/api/order-deadlines/settings/calendar') {
          if (request.method() === 'POST') {
            expect(request.postDataJSON()).toMatchObject({
              revision: 0,
              enabled: true,
              stageMinutes: { INITIAL_REVIEW: 120 },
              holidays: ['2026-12-21'],
            })
            calendar = { ...request.postDataJSON(), revision: 1 }
          }
          return send(calendar)
        }
        if (url.pathname === '/api/order-deadlines/demo') {
          if (request.method() === 'POST') {
            expect(request.postDataJSON()).toMatchObject({
              workflow: 5,
              revision: 0,
              minutes: 60,
              calendarRevision: 1,
              date: null,
              action: 'EXTEND',
            })
            extended = true
          }
          return send({
            workflow: 5,
            revision: extended ? 1 : 0,
            customer: false,
            responsible: 'MANAGER',
            stage: 'INITIAL_REVIEW',
            scheduledMinutes: 120,
            availableCalendar: calendar,
            calendarRevision: 1,
            due: extended ? '2026-12-22T01:30:00Z' : '2026-12-18T09:30:00Z',
            seconds: extended ? 3600 : 1800,
          })
        }
        return route.abort()
      })
      const path = '/e2e/phase5/review.html?'
      await page.goto(path + 'calendar')
      await page.getByRole('button', { name: 'Lịch làm việc' }).click()
      await page.getByRole('checkbox', { name: /Cho phép gia hạn/ }).check()
      await page.getByText(/Hạn tự động theo giai đoạn/).click()
      await page.getByLabel('Kiểm tra sơ bộ').fill('120')
      await page.getByLabel('Ngày nghỉ', { exact: true }).fill('2026-12-21')
      await page.getByText('Thêm ngày nghỉ').click()
      await page.getByText('Lưu lịch').click()
      await expect(page.getByText('Đã lưu lịch')).toBeVisible()
      await page.goto(path + 'deadline')
      await page.getByText('Thời hạn').click()
      await expect(page.getByText(/Hạn ban đầu 120 phút/)).toBeVisible()
      await page.getByRole('combobox').selectOption('calendar')
      await page.getByRole('spinbutton').fill('60')
      await page
        .getByPlaceholder('Lý do hiển thị cho hai bên')
        .fill('Bổ sung hồ sơ')
      await page.getByText('Cập nhật hạn').click()
      await expect(page.getByText(/60 phút làm việc · V1/)).toBeVisible()
      await expect(page.getByText(/08:30:00/)).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
    },
  )
}

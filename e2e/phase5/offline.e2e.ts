import { test, expect } from '@playwright/test'

for (const width of [390, 1366]) {
  test('signed scope review ' + width, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 })
    let decision: unknown
    const fingerprint = 'b'.repeat(64)
    await page.route('**/*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== baseURL) return route.abort()
      if (!url.pathname.startsWith('/api/')) return route.continue()
      const path = '/api/order-offline/demo'
      if (url.pathname === path)
        return route.fulfill({
          json: {
            success: true,
            data: {
              ref: { offer: 'offer', version: 1, fingerprint },
              number: 2,
              changes: [
                {
                  field: 'name',
                  label: 'Khu vực',
                  original: 'Sân A',
                  proposed: 'Sân B',
                },
              ],
              evidence: {
                round: 'r1',
                file: 'f1',
                signedAt: '2026-12-11T01:00:00Z',
              },
            },
          },
        })
      if (url.pathname === path + '/r1/scan.pdf')
        return route.fulfill({
          contentType: 'application/pdf',
          body: '%PDF-1.4',
        })
      if (url.pathname === path + '/review') {
        decision = request.postDataJSON()
        return route.fulfill({ json: { success: true, data: true } })
      }
      return route.abort()
    })
    await page.goto('/e2e/phase5/review.html?offline')
    await page.getByText('Kiểm tra bản ký trực tiếp').click()
    const approve = page.getByText('Xác minh và chốt phạm vi')
    const box = page.getByRole('checkbox')
    await expect(box).toBeDisabled()
    await expect(approve).toBeDisabled()
    const file = page.waitForEvent('download')
    await page.getByText('Tải bản ký PDF').click()
    expect((await file).suggestedFilename()).toBe('signed-r1.pdf')
    await box.check()
    await expect(approve).toBeDisabled()
    await page.getByLabel('Kết quả đối chiếu').fill('Đúng phiên bản')
    await approve.click()
    await expect(page.getByText('Đã lưu kết quả đối chiếu.')).toBeVisible()
    expect(decision).toEqual({
      round: 'r1',
      fingerprint,
      approved: true,
      reason: 'Đúng phiên bản',
    })
  })
}

import { expect, test } from '@playwright/test'

for (const width of [390, 1366]) {
  test(
    'customer opens an editable revision without final consent ' + width,
    async ({ page, baseURL }) => {
      await page.setViewportSize({ width, height: 844 })
      const writes: string[] = []
      await page.route('**/*', (route) => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== baseURL) return route.abort()
        if (!url.pathname.startsWith('/api/')) return route.continue()
        if (request.method() !== 'GET') writes.push(url.pathname)
        const data =
          request.method() === 'POST'
            ? 'editable'
            : {
                id: 'revision',
                canRework: true,
                version: 4,
                number: 1,
                fingerprint: 'scope-hash',
                status: 'OPEN',
                live: true,
                statement: 'Tạo nháp mới',
                changes: [
                  {
                    field: 'rework',
                    label: 'Thay đổi',
                    original: 'A',
                    proposed: 'B',
                    reason: 'Điều chỉnh',
                  },
                ],
                drafts: [],
                submitted: [{ field: 'rework', decision: 'ACCEPT', note: '' }],
              }
        return route.fulfill({ json: { success: true, data } })
      })
      await page.goto('/e2e/phase5/review.html?customer')
      await page.getByText('Phương án phạm vi', { exact: true }).click()
      await page.getByText('Tạo nháp mới', { exact: true }).click()
      await expect(
        page.getByText('Xác nhận phạm vi', { exact: true }),
      ).toHaveCount(0)
      await page.getByText('Mở bản nháp cập nhật', { exact: true }).click()
      await expect(
        page.getByRole('link', { name: 'Tiếp tục với bản nháp' }),
      ).toHaveAttribute('href', /revision=editable/)
      expect(writes).toEqual(['/api/order-offers/demo/rework'])
    },
  )
}

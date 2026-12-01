import { expect, test } from '@playwright/test'

for (const width of [1440, 1280, 1024]) {
  test(`expanded flight tools do not cover toolbar actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto('/e2e/harness/flight-toolbar.html')
    const more = page.getByRole('button', { name: 'Thêm', exact: true })
    const finish = page.getByRole('button', { name: 'Hoàn thành bay', exact: true })
    await more.click()
    await expect(page.getByRole('button', { name: 'Ảnh', exact: true })).toBeVisible()
    // These normal clicks use browser hit-testing: an overlapping popup fails the test.
    await finish.click()
    await expect(page.getByLabel('QA action')).toHaveText('finish')
    await more.click()
    await expect(page.getByRole('button', { name: 'Ảnh', exact: true })).toHaveCount(0)
    await more.click()
    await page.getByRole('button', { name: 'Ảnh', exact: true }).click()
    await expect(page.getByLabel('QA action')).toHaveText('photo')
    await page.getByRole('button', { name: 'Xem lại ảnh và video đã quay', exact: true }).click()
    await expect(page.getByLabel('QA action')).toHaveText('review')
  })
}

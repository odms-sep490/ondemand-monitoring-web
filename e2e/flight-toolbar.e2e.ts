import { expect, test } from '@playwright/test'

for (const width of [1440, 1280, 1024]) {
  test(`flight toolbar actions remain visible and clickable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    await page.goto('/e2e/harness/flight-toolbar.html')
    // Use normal clicks so an overlap still fails browser hit-testing.
    for (const [name, action] of [
      ['Hoàn thành bay', 'finish'],
      ['Ảnh', 'photo'],
      ['Video', 'video_toggle'],
      ['Không thể tiếp tục', 'failure'],
    ] as const) {
      const button = page.getByRole('button', { name, exact: true })
      await expect(button).toBeEnabled()
      await expect(button).toBeInViewport()
      await button.click()
      await expect(page.getByLabel('QA action')).toHaveText(action)
    }
  })
}

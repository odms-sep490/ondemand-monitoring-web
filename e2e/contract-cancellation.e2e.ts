import { expect, test } from '@playwright/test'

for (const width of [1440, 768, 390]) {
  test(`unpaid cancellation stays separate from review actions at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 })
    const document = { fileName: 'hop-dong.pdf', byteSize: 82000, sha256: 'a'.repeat(64) }
    const contract = {
      required: true, id: 'contract', version: 4, invoiceId: 'invoice', quoteId: 'quote', quoteVersion: 1,
      contractNumber: 'CTR-QA', status: 'PENDING_VERIFICATION', issuedAt: '2026-11-29T10:00:00Z',
      document, submissions: [{ id: 'signed', submissionNumber: 1, status: 'PENDING', document, submittedAt: '2026-11-29T11:00:00Z' }],
    }
    let cancelled = false
    await page.route('**/api/orders/cancel-qa/contract**', async route => {
      const path = new URL(route.request().url()).pathname
      let data: unknown = contract
      if (path.endsWith('/cancellation/context')) data = { depositPaid: 0 }
      else if (path.endsWith('/cancellation')) {
        if (route.request().method() === 'POST') {
          expect(route.request().postDataJSON()).toMatchObject({ responsibility: 'UNRESOLVED', basis: null, customerLiabilityAcknowledged: false })
          cancelled = true
        }
        data = cancelled ? { id: 'case', version: 0, status: 'NO_PAYMENT_DUE', responsibility: 'UNRESOLVED', reason: 'Hai bên không tiếp tục ký kết hợp đồng', depositPaid: 0, requestedAt: '2026-11-30T01:00:00Z' } : null
      }
      if (cancelled) contract.status = 'CANCELLED'
      await route.fulfill({ json: { success: true, data } })
    })
    await page.goto('/e2e/harness/contract-cancellation.html')
    await page.getByRole('button', { name: 'Hủy quy trình hợp đồng', exact: true }).click()
    await expect(page.getByLabel('Nguyên nhân hủy')).toBeVisible()
    await expect(page.getByText('Chưa phát sinh tiền cọc')).toHaveCount(0)
    await expect(page.getByRole('combobox')).toHaveCount(0)
    const form = page.locator('.contract-cancellation__form')
    const review = page.locator('.order-contract-panel__review')
    const formBox = await form.boundingBox()
    const reviewBox = await review.boundingBox()
    expect(formBox!.y).toBeGreaterThanOrEqual(reviewBox!.y + reviewBox!.height)
    expect(formBox!.width).toBeGreaterThan(reviewBox!.width * 0.95)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByLabel('Nguyên nhân hủy').fill('Hai bên không tiếp tục ký kết hợp đồng')
    await page.screenshot({ path: `${process.env.TEMP}/odms-contract-cancel-${width}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Xác nhận hủy quy trình', exact: true }).click()
    await expect(page.getByText('Đã hủy đơn hàng')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Xác nhận hợp đồng', exact: true })).toHaveCount(0)
  })
}

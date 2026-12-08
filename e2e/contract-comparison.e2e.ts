import { expect, test } from '@playwright/test'

test('manager can inspect a changed deposit and an added page before deciding', async ({
  browser,
  page,
}) => {
  const generator = await browser.newPage()
  await generator.setContent('<h1>Service contract</h1><p>Deposit: 30%</p>')
  const original = await generator.pdf()
  await generator.setContent(
    '<h1>Service contract</h1><p>Deposit: 10%</p><p style="break-before: page">Signature</p>',
  )
  const signed = await generator.pdf()
  await generator.close()

  const document = {
    fileName: 'contract.pdf',
    byteSize: original.length,
    sha256: 'original',
  }
  const submitted = {
    id: 'signed',
    status: 'PENDING',
    submissionNumber: 1,
    submittedAt: '2026-12-01T09:00:00Z',
    document,
  }
  const contract = {
    required: true,
    id: 'contract',
    quoteId: 'quote',
    invoiceId: 'invoice',
    status: 'PENDING_VERIFICATION',
    version: 2,
    document,
    submissions: [submitted],
  }
  let signedBytes = signed
  let fetchFailed = true
  await page.route('**/api/orders/cancel-qa/contract**', async (route) => {
    const url = new URL(route.request().url())
    let data: unknown = contract
    if (url.pathname.endsWith('/download')) {
      const submission = url.searchParams.get('submissionId')
      if (submission) expect(url.searchParams.get('quoteId')).toBe('quote')
      data = {
        url: url.origin + (submission ? '/signed.pdf' : '/original.pdf'),
      }
    } else if (url.pathname.endsWith('/cancellation/context'))
      data = { depositPaid: 0 }
    else if (url.pathname.endsWith('/cancellation')) data = null
    else expect(route.request().method()).toBe('GET')
    await route.fulfill({ json: { success: true, data } })
  })
  await page.route('**/original.pdf', (route) =>
    route.fulfill({ body: original, contentType: 'application/pdf' }),
  )
  await page.route('**/signed.pdf', (route) =>
    fetchFailed
      ? route.fulfill({ status: 503 })
      : route.fulfill({ body: signedBytes, contentType: 'application/pdf' }),
  )
  await page.goto('/e2e/harness/contract-cancellation.html')
  await page.getByRole('button', { name: 'Đối chiếu bản ký' }).click()
  await expect(page.getByText(/Không thể hoàn tất đối chiếu/)).toBeVisible()
  fetchFailed = false
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByText('Số trang có thay đổi về nội dung hoặc hình thức', { exact: true })).toBeVisible()
  await expect(page.locator('.contract-comparison__count')).toHaveText('2/2')
  const selection = page.getByRole('combobox', { name: 'Trang', exact: true })
  await expect(selection.locator('option:checked')).toHaveText(
    'Trang 1 · Có thay đổi',
  )
  await expect(
    page.getByRole('img', { name: 'Bản khách hàng nộp' }),
  ).toBeVisible()
  await expect(page.locator('.contract-comparison__pages figcaption + img')).toHaveCount(2)
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const panel = await page.locator('.order-contract-panel__review').boundingBox()
    const comparison = await page.locator('.contract-comparison').boundingBox()
    expect(comparison!.width).toBeGreaterThanOrEqual(panel!.width - 2)
    expect(Math.abs(comparison!.x - panel!.x)).toBeLessThan(2)
    const [original, signed] = await page.locator('.contract-comparison__pages figure').all()
    const a = (await original.boundingBox())!
    const b = (await signed.boundingBox())!
    if (width === 390) {
      expect(b.y).toBeGreaterThanOrEqual(a.y + a.height)
    } else {
      expect(b.x).toBeGreaterThanOrEqual(a.x + a.width)
    }
  }
  await selection.selectOption('2')
  await expect(page.getByText('Không có trang tương ứng')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Xác nhận hợp đồng', exact: true }),
  ).toBeDisabled()
  await page.getByRole('button', { name: 'Đóng đối chiếu' }).click()
  signedBytes = original
  await page.getByRole('button', { name: 'Đối chiếu bản ký' }).click()
  await expect(page.locator('.contract-comparison__count')).toHaveText('0/1')
  await expect(
    page.getByRole('button', { name: 'Xác nhận hợp đồng', exact: true }),
  ).toBeDisabled()
})

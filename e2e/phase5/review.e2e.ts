import { test, expect } from '@playwright/test'

for (const width of [390, 1366]) {
  test(
    'scope review in isolated role contexts ' + width,
    async ({ browser, baseURL }) => {
      test.setTimeout(120000)
      const customers = await browser.newContext({
        baseURL,
        viewport: { width, height: 844 },
      })
      const managers = await browser.newContext({
        baseURL,
        viewport: { width, height: 844 },
      })
      const admins = await browser.newContext({
        baseURL,
        viewport: { width, height: 844 },
      })
      try {
        let submitted: unknown[] = []
        let confirmed = false
        let receipt: string | null = null
        const customer = await customers.newPage()
        const manager = await managers.newPage()
        const admin = await admins.newPage()
        for (const page of [customer, manager, admin]) {
          await page.route('**/*', async (route) => {
            const request = route.request()
            const url = new URL(request.url())
            if (url.origin !== baseURL) return route.abort()
            if (!url.pathname.startsWith('/api/')) return route.continue()
            const send = (data: unknown) =>
              route.fulfill({ json: { success: true, data } })
            const path = url.pathname
            if (
              page === admin &&
              path === '/api/order-progress/files/expiry-preview' &&
              request.method() === 'GET'
            )
              return send([{ files: 4 }])
            if (page === manager && path === '/api/order-readiness/demo') {
              if (request.method() === 'POST') {
                expect(confirmed).toBe(true)
                expect(request.postDataJSON()).toMatchObject({
                  token: 'approved',
                  confirmed: true,
                })
                receipt = 'receipt-1'
              }
              return send({
                blocked: confirmed ? [] : ['CONSENT'],
                work: 13,
                images: 39,
                videos: 2,
                seconds: 90,
                token: confirmed && !receipt ? 'approved' : null,
                receipt,
              })
            }
            if (
              page === customer &&
              path.startsWith('/api/order-offers/demo')
            ) {
              if (path === '/api/order-offers/demo/older/proposal.pdf')
                return route.fulfill({
                  contentType: 'application/pdf',
                  body: '%PDF-1.4',
                })
              if (url.searchParams.get('offer') === 'older') {
                return send({
                  id: 'older',
                  number: 1,
                  status: 'CHANGES',
                  submitted: [
                    {
                      field: 'address',
                      decision: 'ACCEPT',
                      note: 'Đã kiểm tra',
                    },
                    {
                      field: 'name',
                      decision: 'QUESTION',
                      note: 'Đúng tên chưa?',
                    },
                  ],
                  changes: [
                    {
                      field: 'address',
                      label: 'Địa chỉ',
                      original: 'A',
                      proposed: 'B',
                      reason: 'Khảo sát',
                    },
                    {
                      field: 'name',
                      label: 'Tên công trình',
                      original: 'Nhà',
                      proposed: 'Nhà cũ',
                      reason: 'Biển tên',
                    },
                  ],
                })
              }
              if (path.endsWith('/reply'))
                submitted = request.postDataJSON().votes
              if (path.endsWith('/close')) {
                expect(submitted).toHaveLength(2)
                expect(submitted).toContainEqual({
                  field: 'address',
                  decision: 'ACCEPT',
                  note: 'Đã kiểm tra',
                  sourceOffer: 'older',
                })
                expect(request.postDataJSON()).toMatchObject({
                  fingerprint: 'verified',
                  confirmed: true,
                })
                confirmed = true
              }
              return send({
                id: 'scope',
                dependencies: {
                  name: { parents: ['address'], fingerprint: 'new-name' },
                  address: { parents: [], fingerprint: 'same-address' },
                },
                number: 2,
                previousId: 'older',
                version: submitted.length,
                status: confirmed ? 'CONFIRMED' : 'OPEN',
                live: !confirmed,
                statement: 'Đồng ý phạm vi',
                fingerprint: 'verified',
                drafts: [],
                explanations: [
                  {
                    field: 'name',
                    label: 'Tên công trình',
                    decision: 'QUESTION',
                    note: 'Đúng tên chưa?',
                    text: 'Đã đối chiếu biển tên',
                  },
                ],
                reusable: submitted.length
                  ? []
                  : [
                      {
                        field: 'address',
                        decision: 'ACCEPT',
                        note: 'Đã kiểm tra',
                        sourceOffer: 'older',
                      },
                    ],
                submitted,
                changes: [
                  {
                    field: 'name',
                    label: 'Tên công trình',
                    original: 'Nhà',
                    proposed: 'Nhà A',
                    reason: 'Biển tên',
                  },
                  {
                    field: 'address',
                    label: 'Địa chỉ',
                    original: 'A',
                    proposed: 'B',
                    reason: 'Khảo sát',
                  },
                ],
              })
            }
            return route.abort()
          })
        }
        const path = '/e2e/phase5/review.html?'
        await manager.goto(path + 'manager')
        const check = manager.getByText('Kiểm tra trước báo giá')
        await check.click({ timeout: 60000 })
        await expect(manager.getByText('Xác nhận của khách hàng')).toBeVisible()
        await customer.goto(path + 'customer')
        await customer.getByText('Phương án phạm vi').click()
        await expect(customer.getByText(/Đã đối chiếu biển tên/)).toBeVisible()
        await expect(customer.getByLabel('Địa chỉ')).toHaveValue('')
        await customer.getByText('Dùng lại đồng ý từ V1').click()
        await customer.getByText('Phụ thuộc vào (1)').click()
        await expect(customer.getByText('Địa chỉ · B')).toBeVisible()
        await customer.getByLabel('Tên công trình').selectOption('ACCEPT')
        await customer.getByText('Xem bản trước').click()
        await expect(customer.getByText('Nhà → Nhà cũ')).toBeVisible()
        await expect(
          customer.getByText('Hiện tại · V2 · Tên công trình'),
        ).toBeVisible()
        await expect(customer.getByText('Nội dung giữ nguyên')).toBeVisible()
        const download = customer.waitForEvent('download')
        await customer.getByText('Tải đề xuất PDF').click()
        expect((await download).suggestedFilename()).toBe(
          'ODMS-proposal-V1-older.pdf',
        )
        await expect(customer.getByText('Tải xác nhận PDF')).toHaveCount(0)
        await expect(customer.getByText(/Đúng tên chưa/)).toBeVisible()
        await customer.keyboard.press('Escape')
        await expect(customer.getByText('Nhà → Nhà cũ')).not.toBeVisible()
        await expect(
          customer.getByLabel('Địa chỉ', { exact: true }),
        ).toHaveValue('ACCEPT')
        await customer.getByText('Gửi phản hồi').click()
        const confirm = customer.getByText('Xác nhận phạm vi')
        await expect(confirm).toBeDisabled()
        await customer.getByRole('checkbox').check()
        await confirm.click()
        await expect(customer.getByText('Tải xác nhận PDF')).toBeVisible()
        await check.click()
        await manager.getByRole('checkbox').check()
        await manager.getByText('Chốt phạm vi để báo giá').click()
        await expect(manager.getByText('receipt-1')).toBeVisible()
        await admin.goto(path + 'admin')
        await admin.getByText('Xem lượt tải lên hết hạn').click()
        await expect(admin.getByText(/4 tệp chưa hoàn tất/)).toBeVisible()
        for (const page of [manager, admin, customer])
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width)
      } finally {
        await Promise.all([customers.close(), managers.close(), admins.close()])
      }
    },
  )
}

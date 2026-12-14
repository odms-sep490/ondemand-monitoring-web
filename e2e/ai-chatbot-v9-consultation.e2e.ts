import { expect, test } from '@playwright/test'
import { open, say } from './mimi-workflow'

test('V9 explains video and changes the checklist only after a request', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname
    const user = { id: 'v9', role: 'CUSTOMER', fullName: 'QA', email: 'qa@example.test' }
    if (path === '/api/users/me') return route.fulfill({ json: { success: true, data: user } })
    if (path === '/api/auth/refresh') {
      return route.fulfill({ json: { success: true, data: {
        accessToken: 'synthetic-v9-token',
        user,
      } } })
    }
    if (path.endsWith('/speech')) {
      return route.fulfill({ path: 'e2e/fixtures/utt_0001_clean.wav', contentType: 'audio/wav' })
    }
    if (path !== '/api/customer/order-conversations') return route.abort()
    return route.fulfill({ json: { success: true, data: {
      id: 'v9', revision: 1, expiresAt: '2099-01-01T00:00:00Z',
      state: { messages: [], confirmedFields: {}, pendingChanges: {}, readyForReview: false },
    } } })
  })
  await page.goto('/e2e/harness/conversation-v9.html')
  const assistant = page.getByRole('button', { name: /Mở trợ lý tạo yêu cầu/i })
  await expect(assistant).toBeVisible()
  await assistant.click()
  const dialog = page.getByRole('dialog', { name: 'AI hỗ trợ tạo yêu cầu' })
  const send = async (message: string) => {
    await dialog.getByLabel('Nội dung trao đổi').fill(message)
    const submit = dialog.getByRole('button', { name: 'Gửi', exact: true })
    await expect(submit).toBeEnabled()
    await submit.click()
  }
  await expect(page.getByTestId('draft')).toContainText('"orderAgentSessionId":"v9"')
  const before = await page.getByTestId('draft').textContent()
  await expect(dialog.getByText('3/7 mục đã xong')).toBeVisible()
  await send('Ý coi là. Quay video như thế nào?')
  await expect(dialog.getByText(/quy trình quay video bằng drone/i)).toBeVisible()
  await expect(dialog.getByText(/Bạn có quan tâm đến dịch vụ này không/i)).toHaveCount(0)
  await expect(dialog.getByLabel('Mục đích chuyến bay')).toBeHidden()
  await send('Bao lâu?')
  await expect(dialog.getByText(/Thời lượng video không cố định/i)).toBeVisible()
  await expect(page.getByTestId('video-count')).toHaveText('0')
  await expect(page.getByTestId('draft')).toHaveText(before!)
  await send('Vậy thêm video luôn')
  await expect(dialog.getByText(/Đã bật tùy chọn quay video/i)).toBeVisible()
  await expect(page.getByTestId('video-count')).toHaveText('1')
  const original = JSON.parse(before!)
  expect(JSON.parse((await page.getByTestId('draft').textContent())!)).toEqual({
    ...original,
    description: original.description + ' quay video toàn cảnh khu vực',
  })
  expect(errors).toEqual([])
})

test('Offline MiMi keeps the draft unchanged during video questions', async ({ page }) => {
  test.setTimeout(120_000)
  const { errors, orders } = await open(page)
  await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  await say(page, 'Mục đích chuyến bay là giám sát thi công')
  const draft = await say(page, 'Mô tả là quay toàn cảnh tòa nhà, kiểm tra mái và ghi nhận tiến độ thi công.')
  expect(draft.after.description).toMatch(/kiểm tra mái/)
  const advice = await say(page, 'Ý coi là. Quay video như thế nào?')
  expect(advice.changed).toEqual([])
  const duration = await say(page, 'Bao lâu?')
  expect(duration.changed).toEqual([])
  expect(duration.after.description).toBe(draft.after.description)
  expect(errors).toEqual([])
  expect(orders).toEqual([])
})

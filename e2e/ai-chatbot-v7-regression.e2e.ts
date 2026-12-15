import { expect, test } from '@playwright/test'
import { open, say } from './mimi-workflow'

test('MiMi can return to service selection and switch without a consultation changing the draft', async ({ page }) => {
  test.setTimeout(120_000)
  const { errors, orders } = await open(page)
  const first = await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  expect(first.after.serviceId).toBe('svc-construction')
  await expect(page.locator('#co-flight-purpose')).toBeVisible()
  await say(page, 'Quay lại chọn dịch vụ.')
  for (const service of ['Giám sát công trình', 'Giám sát rừng', 'Kiểm tra nhà xưởng', 'Giám sát khu vực']) {
    await expect.soft(page.getByRole('button', { name: new RegExp(service) }).first()).toBeVisible()
  }
  const changed = await say(page, 'Đổi sang giám sát rừng')
  expect(changed.after.serviceId).toBe('svc-forest')
  await expect(page.locator('#co-flight-purpose')).toBeVisible()
  const advice = await say(page, 'Quay video có được không?')
  expect(advice.changed).toEqual([])
  expect(errors).toEqual([])
  expect(orders).toEqual([])
})

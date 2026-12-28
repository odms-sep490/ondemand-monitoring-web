import assert from 'node:assert/strict'

export async function checkRoles(page, origin, role) {
  const open = async (name) => {
    role(name)
    await page.goto(origin + '/e2e/phase4/live.html')
    await page.waitForFunction(() => window.p418)
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const response = (method, path) =>
    page.waitForResponse(
      (r) => r.request().method() === method && r.url().endsWith(path),
    )
  try {
    await open('ADMIN')
    assert.ok(
      (await page.evaluate(() => window.p312.configure('AREA_MONITORING'))) > 0,
    )
    await page.evaluate(() => window.p418.admin())
    await button('Cấu hình quy tắc').click()
    await page
      .locator('select')
      .filter({ has: page.locator('option[value="REQUIRED"]') })
      .selectOption('REQUIRED')
    await button('Phát hành…').click()
    const published = response('PUT', '/checklist-rules')
    await button('Xác nhận · Phát hành').click()
    assert.ok((await published).ok())
    console.log('Admin published GEN01')
    await open('CUSTOMER')
    const id = await page.evaluate(() => window.p312.save(false, true))
    await page.evaluate((id) => window.p418.customer(id, 2), id)
    await button('Xác nhận nâng cấp').waitFor()
    const saved = response('PUT', '/checklists/draft')
    await button('Xác nhận nâng cấp').click()
    assert.ok((await saved).ok())
    await open('CUSTOMER')
    await page.evaluate((id) => window.p418.customer(id), id)
    await page
      .getByText(/2 công việc/)
      .first()
      .waitFor()
    page.on('dialog', (dialog) => dialog.accept())
    const ready = response('PUT', '/checklists/draft')
    await button('Tiếp tục với mặc định').click()
    assert.ok((await ready).ok())
    const receipt = await page.evaluate((id) => window.p418.snapshot(id), id)
    assert.ok(receipt.scopeId && receipt.orderId)
    console.log('Customer reloaded and created snapshot')
    await open('MANAGER')
    const [result] = await Promise.all([
      response('GET', '/checklist-review'),
      page.evaluate((data) => window.p418.manager(data), receipt),
    ])
    assert.ok(result.ok())
    assert.ok((await result.json()).data.targets.length >= 2)
    await page.getByText('Xem xét checklist', { exact: true }).first().waitFor()
    await page.getByText(/Alpha/).first().waitFor()
    await page.getByText(/Beta/).first().waitFor()
    console.log('Manager reviewed both objects')
    return receipt
  } catch (e) {
    console.log('Last screen', new URL(page.url()).pathname)
    throw e
  }
}

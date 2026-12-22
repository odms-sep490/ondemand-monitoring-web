import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'

const base = 'http://127.0.0.1:56303'
const dir = process.env.ODMS_P5_LAB
if (!dir) throw Error('Provide temporary lab session directory')
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
})
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    serviceWorkers: 'block',
  })
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  )
  const role = 'MANAGER'
  const token = readFileSync(join(dir, role), 'utf8')
  const pre = await page.request.get(
    base + '/api/order-intake?filter=ALL&page=0',
    { headers: { Authorization: 'Bearer ' + token }, maxRedirects: 0 },
  )
  assert.equal(pre.status(), 200)
  const data = (await pre.json()).data
  assert.equal(data.actor, 'lab-MANAGER')
  const code = process.argv.includes('--second') ? 'LAB-603B' : 'LAB-603'
  const row = data.orders.find((r) => r.code === code)
  assert(row?.id.startsWith('snapshot-'))
  await page.addInitScript(
    ({ role, token }) => {
      globalThis.sessionStorage.setItem('fieldwise.accessToken', token)
      globalThis.sessionStorage.setItem(
        'fieldwise.user',
        JSON.stringify({
          id: 'lab-' + role,
          role,
          fullName: 'Test Manager',
          email: 'manager@example.invalid',
          emailVerified: true,
          isActive: true,
        }),
      )
    },
    { role, token },
  )
  const path = '/api/order-intake/' + row.id
  page.on('response', (r) => {
    const p = new URL(r.url()).pathname
    if (p.startsWith('/api/'))
      console.log(
        r.status(),
        r.request().method(),
        p.replace(row.id, '[fixture]'),
      )
  })
  page.on('pageerror', (e) => console.log('Browser error', e.name))
  await page.goto(base + '/#portal/manager/orders', {
    waitUntil: 'domcontentloaded',
  })
  const item = page.getByRole('button', { name: code, exact: true }).first()
  await item.click({ timeout: 30000 })
  if (process.argv.includes('--claim')) {
    assert.equal(row.stage, 'SUBMITTED')
    const submitted = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === path && r.request().method() === 'POST',
    )
    await page
      .getByRole('button', { name: /^(Nhận đơn|Claim)$/ })
      .click({ timeout: 10000 })
    assert.equal((await submitted).status(), 200)
  }
  await page.reload({ waitUntil: 'domcontentloaded' })
  await item.click({ timeout: 25000 })
  if (row.stage !== 'FEASIBILITY_REVIEW') {
    await page
      .getByRole('heading', { name: /Kiểm tra sơ bộ|Initial review/ })
      .waitFor({ timeout: 15000 })
    console.log('Manager reload shows initial review')
    if (process.argv.includes('--review')) {
      const panel = page.getByRole('dialog')
      for (const name of [
        /^(Thông tin và mục đích|Information and purpose)$/,
        /^(Khu vực|Area)$/,
        /^(Đối tượng|Objects)$/,
        /^(Dịch vụ|Services)$/,
        /^(Checklist|Checklists)$/,
        /^(Thời gian và quyền tiếp cận|Dates and site access)$/,
        /^(Không trùng đơn khác|No duplicate order)$/,
      ])
        await panel.getByRole('checkbox', { name }).check()
      await panel.getByLabel(/Căn cứ quyết định|Reason/).fill('Lab 603')
      const saved = page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === path && r.request().method() === 'POST',
      )
      await panel
        .getByRole('button', { name: /Hoàn tất sơ bộ|Complete initial review/ })
        .click()
      assert.equal((await saved).status(), 200)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await item.click({ timeout: 25000 })
    }
  }
  if (row.stage === 'FEASIBILITY_REVIEW' || process.argv.includes('--review')) {
    const preview = page.waitForResponse(
      (r) => new URL(r.url()).pathname === path + '/feasibility',
    )
    await page
      .getByRole('button', {
        name: /Kiểm tra khu vực và tính khả thi|Check area and feasibility/,
      })
      .click()
    const reply = await preview
    assert.equal(reply.status(), 200)
    const details = (await reply.json()).data
    assert.equal(details.targets.length, 1)
    assert.equal(details.services.length, 2)
    assert.equal(details.assessment.status, 'BLOCKED')
    const survey = page.getByRole('button', {
      name: /Chuyển sang khảo sát|Require site survey/,
    })
    await survey.waitFor()
    assert(await survey.isDisabled())
    console.log('Blocked area cannot advance to site survey')
  }
  const customer = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  })
  await customer.route('**/*', (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  )
  await customer.addInitScript(
    (token) => {
      globalThis.sessionStorage.setItem('fieldwise.accessToken', token)
      globalThis.sessionStorage.setItem(
        'fieldwise.user',
        JSON.stringify({
          id: 'lab-CUSTOMER',
          role: 'CUSTOMER',
          fullName: 'Test Customer',
          email: 'customer@example.invalid',
          emailVerified: true,
          isActive: true,
        }),
      )
    },
    readFileSync(join(dir, 'CUSTOMER'), 'utf8'),
  )
  customer.on('response', (r) => {
    const p = new URL(r.url()).pathname
    if (p.startsWith('/api/'))
      console.log('Customer', r.status(), p.replace(row.id, '[fixture]'))
  })
  const progress = customer.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/order-progress/' + row.id,
    { timeout: 30000 },
  )
  await customer.goto(base + '/#portal/customer/orders/' + row.id, {
    waitUntil: 'domcontentloaded',
  })
  const response = await progress
  assert.equal(response.status(), 200)
  assert.equal((await response.json()).data.step, 1)
  await customer
    .getByText(/^(Tiếp nhận|Review)$/)
    .first()
    .waitFor({ timeout: 10000 })
  console.log('Customer mobile shows matching progress')
} finally {
  await browser.close()
}

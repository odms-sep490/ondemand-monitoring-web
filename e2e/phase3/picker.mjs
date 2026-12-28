import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { resolve } from 'node:path'

export async function checkPicker(page, single, multi, evidence) {
  const button = (name) => page.getByRole('button', { name, exact: true })
  const render = (id) => page.evaluate((key) => window.p312.picker(key), id)
  const selected = page.locator('.osp-card[data-picked=true]')
  await render(single)
  await selected.first().waitFor()
  assert.equal(await selected.count(), 1)
  assert.equal(await button('Chọn nhiều đối tượng').count(), 0)
  assert.equal(await page.evaluate((id) => window.p312.reopen(id), single), 1)
  console.log('F01 single building passed')
  let options = 0
  const track = (req) => {
    if (new URL(req.url()).pathname.endsWith('/service-options')) options++
  }
  page.on('request', track)
  await render(multi)
  const bulk = button('Chọn nhiều đối tượng')
  await bulk.waitFor()
  const search = page.getByPlaceholder('Tìm dịch vụ')
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 890 })
    const list = button('Danh sách đối tượng')
    if (width === 390) await list.waitFor()
    const samples = {}
    for (let i = -2; i < 20; i++) {
      const measure = async (action, operation) => {
        const start = performance.now()
        await operation()
        if (i >= 0) (samples[action] ??= []).push(performance.now() - start)
      }
      const name = i % 2 === 0 ? 'Beta' : 'Alpha'
      if (width === 390) await list.click()
      const target = page
        .locator('.osp-nav button:visible')
        .filter({ hasText: name })
      await target.waitFor()
      await measure('switch', async () => {
        await target.press('Enter')
        await page
          .locator('.osp-content > strong')
          .filter({ hasText: name })
          .waitFor()
      })
      if (width === 390)
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await measure('search', async () => {
        await search.fill('AREA_MONITORING')
        await page.locator('.osp-card').nth(1).waitFor({ state: 'detached' })
      })
      assert.equal(await selected.count(), 1)
      await measure('remove', async () => {
        await button('Gỡ').press('Enter')
        await selected.waitFor({ state: 'detached' })
      })
      await measure('add', async () => {
        await button('Chọn').press('Enter')
        await selected.waitFor()
      })
      await search.fill('')
      await measure('requirements', async () => {
        await button('Yêu cầu và đầu ra').press('Enter')
        await page.getByRole('dialog').waitFor()
      })
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await measure('summary', async () => {
        await button('Xem tổng hợp').press('Enter')
        await page.getByRole('dialog').waitFor()
      })
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
    }
    const p95 = Object.fromEntries(
      Object.entries(samples).map(([name, values]) => [
        name,
        Math.round(values.sort((a, b) => a - b)[18] * 100) / 100,
      ]),
    )
    console.log('F04 picker p95 ms', width, JSON.stringify(p95))
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
      0,
    )
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({
      path: resolve(evidence, 'picker-' + width + '.png'),
    })
  }
  page.off('request', track)
  assert.equal(options, 1)
  assert.equal(await page.evaluate((id) => window.p312.reopen(id), multi), 3)
}

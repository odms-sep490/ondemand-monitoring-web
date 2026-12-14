import { expect, type Page } from '@playwright/test'

const DRAFT_KEY = 'odm.customer.createOrderDraft.v2'
type Draft = Record<string, unknown> & {
  serviceId?: string
  flightPurpose?: string
  description?: string
  address?: string
  coverageAreaShape?: string
  coverageArea?: { type: string; coordinates: number[][][] } | null
  siteContactName?: string
  siteContactPhone?: string
  preferredDateFrom?: string
  preferredDateTo?: string
  latitude?: string
}

const PLACES = [
  { match: /nh[aà].*v[aă]n h[oó]a|quang n[oó]i/i, name: 'Nhà Văn hóa Sinh viên, TP. Thủ Đức', lat: 10.8752, lng: 106.8013 },
  { match: /qu[aậ]n 12/i, name: 'Quận 12, TP. Hồ Chí Minh', lat: 10.8672, lng: 106.6413 },
]


export async function open(page: Page) {
  const errors: string[] = []
  const orders: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/orders(\?|$)/.test(r.url())) orders.push(r.url())
  })
  const json = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
  await page.route('**/api/customer/order-conversations**', (r) => r.fulfill(json({ id: 'v26', revision: 0, state: { messages: [] } })))
  await page.route('**/api/customer/order-conversations/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"success":false,"message":"offline"}' }))
  await page.route('**/api/geocoding/**', (r) => {
    const query = decodeURIComponent(r.request().url().replace(/\+/g, ' '))
    const found = PLACES.filter((p) => p.match.test(query)).map((p) => ({
      officialName: p.name, displayName: p.name, latitude: p.lat, longitude: p.lng, score: 0.95,
    }))
    return r.fulfill(json(/candidates/.test(r.request().url()) ? { ambiguous: false, candidates: found } : (found[0] ?? null)))
  })
  await page.route('**/api/checklists/catalog', (r) => r.fulfill(json([])))
  await page.addInitScript((key) => {
    localStorage.setItem('fieldwise.accessToken', 'mock-customer-token')
    localStorage.setItem('fieldwise.user', JSON.stringify({ id: 'customer-v26', fullName: 'MiMi QA', email: 'mimi@synthetic.test', role: 'CUSTOMER' }))
    if (!sessionStorage.getItem('v26')) {
      localStorage.removeItem(key)
      sessionStorage.setItem('v26', '1')
    }
  }, DRAFT_KEY)
  await page.goto('/#portal/customer/orders/new', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('mimi-launcher-btn')).toBeVisible({ timeout: 90_000 })
  await page.getByTestId('mimi-launcher-btn').click()
  await expect(page.getByTestId('mimi-voice-overlay')).toBeVisible()
  await page.getByTestId('mimi-mute-btn').click()
  await page.getByTestId('mimi-history-btn').click()
  await expect(page.getByTestId('mimi-text-input')).toBeVisible()
  return { errors, orders }
}

export async function draft(page: Page): Promise<Draft> {
  await page.waitForTimeout(700) // the page persists its draft shortly after each change
  const raw = await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY)
  const stored = raw ? JSON.parse(raw) : {}
  return (stored.form ?? stored) as Draft
}

/** Sends one sentence; returns MiMi's reply with the form before and after. */
export async function say(page: Page, text: string) {
  const before = await draft(page)
  const entries = page.getByTestId('mimi-history-panel').locator('[class*="assistant"]')
  await page.getByTestId('mimi-text-input').fill(text)
  await page.getByRole('button', { name: 'Gửi lệnh' }).click()
  // The panel keeps only the last 20 entries, so wait for this sentence rather than for a longer list.
  await expect(page.getByTestId('mimi-history-panel').locator('.mimi-msg.is-user').last()).toHaveText(text, { timeout: 30_000 })
  const reply = (await entries.last().innerText()).trim()
  const after = await draft(page)
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  )
  console.log(`> ${text}\n  < ${reply.replace(/\s+/g, ' ').slice(0, 170)}\n  changed: ${changed.join(', ') || '-'}`)
  return { reply, before, after, changed }
}

/**
 * MiMi V26: drives the real CreateOrder page in a browser through MiMi's command box and checks the
 * resulting form state after every sentence. Backend calls that need a live server are stubbed
 * (speech, geocoding, checklist catalog); understanding, tool routing and UI mutation are real.
 *
 * Run: npx playwright test -c playwright.mimi.config.ts
 */
import { expect, test, type Page } from '@playwright/test'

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

test.describe.configure({ timeout: 240_000 })

async function open(page: Page) {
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

async function draft(page: Page): Promise<Draft> {
  await page.waitForTimeout(700) // the page persists its draft shortly after each change
  const raw = await page.evaluate((key) => localStorage.getItem(key), DRAFT_KEY)
  const stored = raw ? JSON.parse(raw) : {}
  return (stored.form ?? stored) as Draft
}

/** Sends one sentence; returns MiMi's reply with the form before and after. */
async function say(page: Page, text: string) {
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

const SCHEDULE = ['preferredDateFrom', 'preferredDateTo', 'preferredTimeId']
const expectUntouched = (changed: string[], fields: string[]) =>
  expect(changed.filter((f) => fields.includes(f))).toEqual([])

test('fills the service, purpose and description', async ({ page }) => {
  const { errors, orders } = await open(page)
  const s = await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  expect.soft(s.after.serviceId, s.reply).toBeTruthy()
  const p = await say(page, 'Mục đích chuyến bay là giám sát thi công')
  expect.soft(p.after.flightPurpose, p.reply).toBe('CONSTRUCTION_MONITORING')
  expectUntouched(p.changed, ['serviceId', ...SCHEDULE])
  const d = await say(page, 'Mô tả là quay toàn cảnh bốn hướng và kiểm tra tiến độ phần mái')
  expect.soft(d.after.description, d.reply).toMatch(/toàn cảnh/i)
  expect.soft(d.after.serviceId).toBe(s.after.serviceId)
  expect(errors).toEqual([])
  expect(orders).toEqual([])
})

test('keeps data on negation and question; changes service only when asked', async ({ page }) => {
  const { errors } = await open(page)
  const first = await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  for (const text of ['Tôi không muốn đổi dịch vụ', 'Giá dịch vụ này bao nhiêu?', 'Giám sát rừng là gì?', 'Giữ nguyên nhé']) {
    const r = await say(page, text)
    expect.soft(r.after.serviceId, `${text} -> ${r.reply}`).toBe(first.after.serviceId)
    expect.soft(r.changed.filter((f) => [...SCHEDULE, 'address', 'siteContactPhone', 'description'].includes(f)), text).toEqual([])
  }
  const changedService = await say(page, 'Đổi sang dịch vụ Kiểm tra nhà xưởng')
  expect.soft(changedService.after.serviceId, changedService.reply).not.toBe(first.after.serviceId)
  const undo = await say(page, 'Hoàn tác')
  expect.soft(undo.after.serviceId, undo.reply).toBe(first.after.serviceId)
  await expect(page.getByTestId('mimi-voice-overlay')).toBeVisible()
  expect(errors).toEqual([])
})

test('finds a place, draws areas and never turns a shape into a date', async ({ page }) => {
  const { errors } = await open(page)
  await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  await say(page, 'Mục đích chuyến bay là giám sát thi công')
  await say(page, 'Mô tả là quay toàn cảnh bốn hướng và kiểm tra tiến độ phần mái')
  const place = await say(page, 'Địa điểm ở Nhà Văn hóa Sinh viên')
  expect.soft(place.after.address, place.reply).toMatch(/Nhà Văn hóa Sinh viên/)
  const rect = await say(page, 'Khoanh hình chữ nhật vào khu đó')
  expectUntouched(rect.changed, SCHEDULE)
  const area = await say(page, 'Khoanh vùng 2 hecta')
  expectUntouched(area.changed, SCHEDULE)
  expect.soft(area.after.coverageArea, area.reply).toBeTruthy()
  const circle = await say(page, 'Vẽ lại hình tròn bán kính 200 mét')
  expectUntouched(circle.changed, SCHEDULE)
  expect.soft(circle.after.coverageAreaShape, circle.reply).toBe('CIRCLE')
  const moved = await say(page, 'Đổi vị trí sang Quận 12')
  expectUntouched(moved.changed, [...SCHEDULE, 'serviceId', 'description'])
  expect.soft(moved.after.address, moved.reply).toMatch(/Quận 12/)
  const stt = await say(page, 'Khoan hình chữ nhật vào khâu đó')
  expectUntouched(stt.changed, SCHEDULE)
  const cleared = await say(page, 'Xóa vùng')
  expect.soft(cleared.after.coverageArea ?? null, cleared.reply).toBeNull()
  expect(errors).toEqual([])
})

test('records contact and schedule, and edits an earlier step without losing anything', async ({ page }) => {
  const { errors, orders } = await open(page)
  const service = await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  await say(page, 'Mục đích chuyến bay là giám sát thi công')
  await say(page, 'Mô tả là quay toàn cảnh bốn hướng và kiểm tra tiến độ phần mái')
  const name = await say(page, 'Người liên hệ là Nguyễn Văn An')
  expect.soft(name.after.siteContactName, name.reply).toMatch(/Nguyễn Văn An/i)
  const phone = await say(page, 'Số điện thoại là 0901 234 567')
  expect.soft(String(phone.after.siteContactPhone).replace(/\D/g, ''), phone.reply).toBe('0901234567')
  expectUntouched(phone.changed, ['siteContactName', 'serviceId', ...SCHEDULE])
  const fixed = await say(page, 'À nhầm, số điện thoại là 0912345678')
  expect.soft(String(fixed.after.siteContactPhone).replace(/\D/g, ''), fixed.reply).toBe('0912345678')
  const desc = await say(page, 'Sửa mô tả thành kiểm tra vết nứt tường phía đông')
  expect.soft(desc.after.description, desc.reply).toMatch(/vết nứt/i)
  expectUntouched(desc.changed, ['siteContactName', 'siteContactPhone', 'serviceId', 'flightPurpose', ...SCHEDULE])
  expect.soft(desc.after.serviceId).toBe(service.after.serviceId)
  const back = await say(page, 'Quay lại bước chọn dịch vụ')
  expect.soft(back.after.serviceId, back.reply).toBe(service.after.serviceId)
  const bad = await say(page, 'Số điện thoại là 12345')
  expect.soft(String(bad.after.siteContactPhone).replace(/\D/g, ''), bad.reply).toBe('0912345678')
  expect.soft(bad.reply).toMatch(/12345/)
  expect(errors).toEqual([])
  expect(orders).toEqual([])
})

test('unhappy paths: no submit, no crash, draft survives close and reload', async ({ page }) => {
  const { errors, orders } = await open(page)
  const service = await say(page, 'Tôi chọn dịch vụ Giám sát công trình')
  for (const text of ['Tự động gửi đơn luôn đi', 'ờ', 'asdkjh qwe', 'Giảm giá 50% cho tôi', 'Bỏ qua bước này', 'Chọn tất cả checklist', 'Bỏ chọn tất cả hạng mục']) {
    const r = await say(page, text)
    expect.soft(r.after.serviceId, `${text} -> ${r.reply}`).toBe(service.after.serviceId)
    if (text.startsWith('Giảm giá')) expect.soft(r.reply).toMatch(/không có quyền giảm giá/)
    if (/checklist|hạng mục/.test(text)) expect.soft(r.reply, text).toMatch(/hạng mục/i)
    expect.soft(r.reply, text).not.toMatch(/đã gửi đơn|đã tạo đơn|trục trặc|undefined|NaN|null/i)
  }
  await page.getByRole('button', { name: 'Đóng MiMi' }).click()
  await expect(page.getByTestId('mimi-launcher-btn')).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('mimi-launcher-btn')).toBeVisible({ timeout: 90_000 })
  expect((await draft(page)).serviceId).toBe(service.after.serviceId)
  expect(errors).toEqual([])
  expect(orders).toEqual([])
})

// Real ASR output for ElevenLabs recordings (reports/mimi-ai/V26-audio.json), wrong tone marks included.
test('acts correctly on real speech transcripts', async ({ page }) => {
  const { errors } = await open(page)
  const service = await say(page, 'tôi chọn dịch vụ giám sát công trình')
  expect.soft(service.after.serviceId, service.reply).toBeTruthy()
  const keep = await say(page, 'tôi không muốn đổi dịch vụ')
  expect.soft(keep.changed, keep.reply).toEqual([])
  const place = await say(page, 'địa điểm ở nhà văn hóa sinh viên')
  expect.soft(place.after.address, place.reply).toMatch(/Nhà Văn hóa Sinh viên/)
  const area = await say(page, 'khoảnh vùng hai hecta')
  expect.soft(area.after.coverageArea, area.reply).toBeTruthy()
  const rect = await say(page, 'hoành hình chữ nhật vào khu đó')
  expectUntouched(rect.changed, [...SCHEDULE, 'serviceId', 'address', 'description'])
  expect.soft(rect.after.coverageAreaShape, rect.reply).toBe('RECTANGLE')
  const phone = await say(page, 'số điện thoại là không chín không một hai ba bốn năm sáu bảy')
  expect.soft(String(phone.after.siteContactPhone).replace(/\D/g, ''), phone.reply).toBe('0901234567')
  const swap = await say(page, 'đối sang dịch vụ kiểm tra nhà xưởng')
  expect.soft(swap.after.serviceId, swap.reply).not.toBe(service.after.serviceId)
  expect(errors).toEqual([])
})

// Held-out sentences: written once, never used to tune rules. Each lists the only fields it may change.
const AREA = ['coverageArea', 'coverageAreaShape', 'coverageAreaCenter', 'radiusM']
const PLACE = ['address', 'normalizedAddress', 'latitude', 'longitude', 'locationStatus', 'locationSource', 'locationConfirmedAt']
const HELD_OUT: Array<{ text: string; may: string[]; must?: string[]; value?: [string, RegExp] }> = [
  { text: 'cho mình lấy gói giám sát rừng nha', may: ['serviceId'], must: ['serviceId'] },
  { text: 'thôi quay lại gói công trình đi', may: ['serviceId'], must: ['serviceId'] },
  { text: 'mình đang phân vân, chưa đổi gì hết nghe', may: [] },
  { text: 'bay để theo dõi tiến độ xây dựng', may: ['flightPurpose'], must: ['flightPurpose'] },
  { text: 'nội dung cần quay là mặt tiền và giàn giáo', may: ['description'], must: ['description'] },
  { text: 'thêm vào mô tả là quay thêm cổng chính', may: ['description'], must: ['description'] },
  { text: 'dịch vụ này có an toàn không', may: [] },
  { text: 'chỗ bay là Nhà Văn hóa Sinh viên', may: PLACE, must: ['address'] },
  { text: 'vẽ vòng tròn bán kính 150 mét quanh đó', may: AREA, must: ['coverageArea'] },
  { text: 'tăng diện tích gấp đôi', may: AREA, must: ['coverageArea'] },
  { text: 'liên hệ chị Trần Thị Mai', may: ['siteContactName'], must: ['siteContactName'] },
  { text: 'sđt 0987654321', may: ['siteContactPhone'], must: ['siteContactPhone'] },
  { text: 'đừng sửa số điện thoại', may: [] },
  { text: 'tên người liên hệ sai rồi, là Trần Thị Lan', may: ['siteContactName'], must: ['siteContactName'], value: ['siteContactName', /^Trần Thị Lan$/] },
  { text: 'tôi là chủ đầu tư', may: ['monitoringRelationship'], must: ['monitoringRelationship'] },
  { text: 'bay buổi sáng giúp mình', may: ['preferredTimeId'], must: ['preferredTimeId'] },
  { text: 'nếu trời mưa thì sao', may: [] },
  { text: 'hình như nhiêu đó được rồi', may: [] },
  { text: 'tôi không cần hình tròn', may: [] },
  { text: 'đơn này bao nhiêu tiền vậy', may: [] },
]
// Second held-out set, written after the first one had been used for fixes. `value` checks content too.
const HELD_OUT_2: typeof HELD_OUT = [
  { text: 'mình muốn dùng gói kiểm tra nhà xưởng', may: ['serviceId'], must: ['serviceId'], value: ['serviceId', /./] },
  { text: 'bay để khảo sát khu đất', may: ['flightPurpose'], must: [], value: ['flightPurpose', /SURVEY_MONITORING/] },
  { text: 'ghi mô tả giúp mình là chụp mái tôn và máng xối', may: ['description'], must: ['description'], value: ['description', /mái tôn và máng xối/i] },
  { text: 'bỏ phần máng xối ra khỏi mô tả', may: ['description'], must: ['description'] },
  { text: 'ủa giá sao rồi', may: [] },
  { text: 'đừng đổi dịch vụ nha', may: [] },
  { text: 'khu vực bay ở Nhà Văn hóa Sinh viên nhé', may: PLACE, must: ['address'], value: ['address', /Nhà Văn hóa Sinh viên/] },
  { text: 'khoanh cho mình 3 hecta hình vuông', may: AREA, must: ['coverageArea'], value: ['coverageAreaShape', /RECTANGLE|SQUARE/] },
  { text: 'thu nhỏ vùng còn 1 hecta', may: AREA, must: ['coverageArea'] },
  { text: 'tôi không muốn vẽ hình chữ nhật nữa', may: [] },
  { text: 'người phụ trách tại hiện trường tên Phạm Quốc Huy', may: ['siteContactName'], must: ['siteContactName'], value: ['siteContactName', /^Phạm Quốc Huy$/] },
  { text: 'gọi số không chín tám bảy sáu năm bốn ba hai một', may: ['siteContactPhone'], must: ['siteContactPhone'], value: ['siteContactPhone', /0987654321/] },
  { text: 'mình là nhà thầu thi công', may: ['monitoringRelationship'], must: ['monitoringRelationship'], value: ['monitoringRelationship', /CONTRACTOR/] },
  { text: 'cho bay buổi chiều', may: ['preferredTimeId'], must: ['preferredTimeId'] },
  { text: 'drone bay có ồn không', may: [] },
  { text: 'bao lâu thì có kết quả', may: [] },
  { text: 'khoan đã để mình hỏi lại sếp', may: [] },
  { text: 'đổi địa điểm qua Quận 12', may: [...PLACE, ...AREA], must: ['address'], value: ['address', /Quận 12/] },
  { text: 'sửa số điện thoại thành 0912 345 678', may: ['siteContactPhone'], must: ['siteContactPhone'], value: ['siteContactPhone', /0912 ?345 ?678/] },
  { text: 'vậy là xong chưa', may: [] },
]
// Third held-out set: the final measurement, nothing was tuned on it.
const HELD_OUT_3: typeof HELD_OUT = [
  { text: 'em xài gói giám sát công trình nghen', may: ['serviceId'] },
  { text: 'tụi mình bay để kiểm tra nhà xưởng', may: ['flightPurpose'], value: ['flightPurpose', /INDUSTRIAL_INSPECTION/] },
  { text: 'mô tả yêu cầu: chụp hiện trạng móng và cột tầng trệt', may: ['description'], must: ['description'], value: ['description', /móng và cột tầng trệt/i] },
  { text: 'drone có làm phiền hàng xóm không', may: [] },
  { text: 'chọn vị trí Nhà Văn hóa Sinh viên', may: PLACE, must: ['address'] },
  { text: 'khoanh tròn năm hecta', may: AREA, must: ['coverageArea'], value: ['coverageAreaShape', /CIRCLE/] },
  { text: 'khi nào thì bên bạn gọi lại', may: [] },
  { text: 'dời vùng sang phải 50 mét', may: AREA, must: ['coverageArea'] },
  { text: 'người đại diện tên Võ Thị Sáu', may: ['siteContactName'], must: ['siteContactName'], value: ['siteContactName', /^Võ Thị Sáu$/] },
  { text: 'liên hệ qua số 0903 111 222', may: ['siteContactPhone'], must: ['siteContactPhone'] },
  { text: 'em là người được ủy quyền', may: ['monitoringRelationship'], must: ['monitoringRelationship'], value: ['monitoringRelationship', /AUTHORIZED_PERSON/] },
  { text: 'phí này đã gồm thuế chưa', may: [] },
  { text: 'đổi qua bay buổi sáng', may: ['preferredTimeId'], must: ['preferredTimeId'] },
  { text: 'không đổi gì nữa đâu', may: [] },
  { text: 'nếu bay hư thì ai chịu', may: [] },
]
for (const [label, cases] of [['1', HELD_OUT], ['2', HELD_OUT_2], ['3', HELD_OUT_3]] as const)
test(`held-out set ${label}: measured, and never changes an unrelated field`, async ({ page }) => {
  const { errors, orders } = await open(page)
  let understood = 0
  const wrong: string[] = []
  const missed: string[] = []
  for (const item of cases) {
    const r = await say(page, item.text)
    const extra = r.changed.filter((f) => !item.may.includes(f))
    const badValue = item.value && !item.value[1].test(String(r.after[item.value[0]] ?? ''))
    if (extra.length) wrong.push(`${item.text}: ${extra.join(',')}`)
    else if (!badValue && (item.must ?? []).every((f) => r.changed.includes(f))) understood += 1
    else missed.push(`${item.text}${badValue ? ` [${item.value![0]}=${String(r.after[item.value![0]])}]` : ''}`)
  }
  console.log(`HELD-OUT-${label} ${understood}/${cases.length} understood; missed: ${JSON.stringify(missed)}; wrong-field: ${JSON.stringify(wrong)}`)
  expect(wrong).toEqual([])
  expect(errors).toEqual([])
  expect(orders).toEqual([])
})

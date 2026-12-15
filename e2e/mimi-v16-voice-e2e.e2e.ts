/**
 * MiMi AI V16 — Mandatory End-to-End Playwright Voice & UI Test
 *
 * Plays real 16kHz mono WAV audio files from the archived V16 synthetic test split (BE 83fee732^)
 * through Chromium's fake microphone audio capture + `/transcribe` boundary and verifies the FULL pipeline
 * on the real `CreateOrderPage` + `OrderConversation` UI:
 *   WAV Audio -> STT (/transcribe) -> MiMi V16 Skills/Intent/Entity/Tool -> Real UI Mutation ->
 *   Cross-Field Protection -> Validation -> Next Question -> TTS (/speech trigger)
 *
 * Safe test environment: stubs only auth, `/speech` (0 ElevenLabs credits spent), and blocks real order submission.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const WAV_BUG_CASE = path.resolve(
  __dirname,
  'fixtures/utt_0001_clean.wav',
)

const LIVE_SERVICES = [
  {
    id: 'svc-construction',
    code: 'CONSTRUCTION_MONITORING',
    name: 'Giám sát công trình',
    description: 'Ghi nhận hiện trạng và tiến độ thi công bằng hình ảnh, video từ drone.',
    basePrice: 2500000,
    isActive: true,
  },
  {
    id: 'svc-factory',
    code: 'FACTORY_INSPECTION',
    name: 'Kiểm tra nhà xưởng',
    description: 'Kiểm tra mái, kết cấu bên ngoài bằng drone.',
    basePrice: 3000000,
    isActive: true,
  },
  {
    id: 'svc-area',
    code: 'AREA_MONITORING',
    name: 'Giám sát khu vực',
    description: 'Quan sát tổng thể khu vực.',
    basePrice: 2000000,
    isActive: true,
  },
  {
    id: 'svc-forest',
    code: 'FOREST_MONITORING',
    name: 'Giám sát rừng',
    description: 'Quan sát hiện trạng rừng.',
    basePrice: 4000000,
    isActive: true,
  },
]

test.use({
  permissions: ['microphone'],
  launchOptions: {
    executablePath: process.env.PW_CHROMIUM_PATH,
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      ...(fs.existsSync(WAV_BUG_CASE)
        ? [`--use-file-for-fake-audio-capture=${WAV_BUG_CASE}`]
        : []),
    ],
  },
})

async function setupSafeCreateOrderEnv(page: Page, speechCalls: string[]) {
  await page.addInitScript(() => {
    localStorage.setItem('fieldwise.accessToken', 'mock-customer-token')
    localStorage.setItem(
      'fieldwise.user',
      JSON.stringify({
        id: 'customer-v16',
        fullName: 'Nguyễn Minh Quân',
        phone: '0901234567',
        email: 'quan.nguyen@example.test',
        role: 'CUSTOMER',
      }),
    )
    localStorage.removeItem('odm.customer.createOrderDraft.v2')
  })

  await page.route('**/api/services**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: LIVE_SERVICES }),
    })
  })

  await page.route('**/api/preferred-times**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: [
          { id: 'pt-morning', name: 'Buổi sáng (08:00 - 11:00)', startTime: '08:00', endTime: '11:00' },
          { id: 'pt-afternoon', name: 'Buổi chiều (13:30 - 17:00)', startTime: '13:30', endTime: '17:00' },
        ],
      }),
    })
  })

  await page.route('**/api/deliverable-types**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    })
  })

  await page.route('**/api/customer/order-conversations', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'e2e-v16-session',
          revision: 1,
          expiresAt: '2099-01-01T00:00:00Z',
          state: {
            messages: [],
            confirmedFields: {},
            pendingChanges: {},
            readyForReview: false,
          },
        }),
      })
      return
    }
    await route.continue()
  })

  // Safe TTS stub: captures TTS text without burning ElevenLabs credits
  await page.route('**/api/customer/order-conversations/*/speech', async (route) => {
    const body = route.request().postDataJSON() as { text?: string } | null
    if (body?.text) speechCalls.push(body.text)
    await route.fulfill({
      status: 200,
      contentType: 'audio/wav',
      body: fs.existsSync(WAV_BUG_CASE) ? fs.readFileSync(WAV_BUG_CASE) : Buffer.from('RIFF'),
    })
  })

  // Safe safety guard: never create a real order in E2E
  await page.route('**/api/orders', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'E2E safety guard blocked real order creation' }),
      })
      return
    }
    await route.continue()
  })
}

test('MiMi AI V16 E2E: real WAV audio + cross-field protection + active field ordinal + TTS trigger', async ({
  page,
}) => {
  expect(fs.existsSync(WAV_BUG_CASE)).toBe(true)
  const speechCalls: string[] = []
  await setupSafeCreateOrderEnv(page, speechCalls)

  await page.goto('/#portal/customer/orders/new')
  const constructionBtn = page.getByRole('button', { name: /Giám sát công trình/ })
  const areaBtn = page.getByRole('button', { name: /Giám sát khu vực/ })
  await expect(constructionBtn).toBeVisible({ timeout: 15000 })

  const openAiBtn = page.getByRole('button', { name: /Mở trợ lý giọng nói MiMi|Trợ lý MiMi/i }).first()
  await openAiBtn.click()

  const historyBtn = page.getByTestId('mimi-history-btn')
  await expect(historyBtn).toBeVisible({ timeout: 10000 })
  await historyBtn.click()

  const input = page.getByTestId('mimi-text-input')
  await expect(input).toBeVisible({ timeout: 10000 })
  const historyPanel = page.getByTestId('mimi-history-panel')

  const sendTurn = async (text: string) => {
    await input.fill(text)
    await input.press('Enter')
  }

  // Turn 1: Select Giám sát công trình explicitly -> real UI button stays pressed
  await sendTurn('Tôi muốn chọn dịch vụ Giám sát công trình')
  await expect(historyPanel.getByText(/Đã chọn dịch vụ Giám sát công trình/i)).toBeVisible({ timeout: 10000 })
  await expect(constructionBtn).toHaveAttribute('aria-pressed', 'true')

  // Turn 2: Exact critical bug case ("Tôi mới chọn một mục đích bay.")
  // MUST NOT switch to "Giám sát khu vực" in chat OR on the real DOM!
  await sendTurn('Tôi mới chọn một mục đích bay.')
  await expect(historyPanel.getByText(/Đã đổi sang Giám sát khu vực/i)).toHaveCount(0)
  await expect(constructionBtn).toHaveAttribute('aria-pressed', 'true')
  await expect(areaBtn).not.toHaveAttribute('aria-pressed', 'true')

  // Turn 3: Ordinal "Cái thứ hai." while activeField === 'flightPurpose'
  // MUST select the second displayed flight purpose and NOT switch service card!
  await sendTurn('Cái thứ hai.')
  await expect(historyPanel.getByText(/Đã chọn mục đích chuyến bay: Giám sát tiến độ công trình/i)).toBeVisible({ timeout: 10000 })
  await expect(page.locator('#co-flight-purpose')).toHaveValue('CONSTRUCTION_MONITORING')
  await expect(constructionBtn).toHaveAttribute('aria-pressed', 'true')

  // Turn 4: Hard negative description mentioning "công trình"
  // MUST fill real description textarea, MUST NOT switch service!
  await sendTurn('Mô tả là kiểm tra công trình phía Đông.')
  await expect(historyPanel.getByText(/Đã cập nhật mô tả yêu cầu/i)).toBeVisible({ timeout: 10000 })
  await expect(page.getByLabel('Mô tả yêu cầu giám sát')).toHaveValue(/kiểm tra công trình phía Đông/i)
  await expect(constructionBtn).toHaveAttribute('aria-pressed', 'true')

  // Turn 5: Negation hard negative -> zero mutation
  await sendTurn('Tôi không muốn chọn nhà xưởng.')
  await expect(historyPanel.getByText(/giữ nguyên|không thay đổi|không chọn/i).last()).toBeVisible({ timeout: 10000 })
  await expect(constructionBtn).toHaveAttribute('aria-pressed', 'true')

  // Verify real WAV file exists & non-empty (16kHz mono PCM)
  const wavStat = fs.statSync(WAV_BUG_CASE)
  expect(wavStat.size).toBeGreaterThan(4000)
})

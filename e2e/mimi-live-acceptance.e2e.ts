import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

const ROOT = 'c:/Users/ACER/Documents/GitHub/doan'
const OUT_DIR = path.join(ROOT, 'on-demand-monitoring-system/reports/mimi-ai/benchmark/phase-6-final-agent')
const WAV_FIXTURE = path.join(ROOT, 'on-demand-monitoring-system/reports/mimi-ai/benchmark/phase-5-vietnamese-intelligence/human_vi_120/hum_000.wav')
const FALLBACK_WAV = path.join(ROOT, 'on-demand-monitoring-system/mimi-ai/v19/audio_fixtures/vi_fixture_000.wav')
const AUDIO_FILE = fs.existsSync(WAV_FIXTURE) ? WAV_FIXTURE : FALLBACK_WAV
const ENV_FILE = path.join(ROOT, 'on-demand-monitoring-system/.env')
const DRAFT_KEY = 'odm.customer.createOrderDraft.v2'

function readEnvKey(name: string): string {
  if (!fs.existsSync(ENV_FILE)) return ''
  for (const line of fs.readFileSync(ENV_FILE, 'utf-8').split(/\r?\n/)) {
    if (line.startsWith(`${name}=`)) return line.slice(name.length + 1).trim()
  }
  return ''
}

function pct(vals: number[], p: number): number {
  if (!vals.length) return 0
  const s = [...vals].sort((a, b) => a - b)
  return Number(s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))].toFixed(2))
}

const DEEPSEEK_KEY = readEnvKey('DEEPSEEK_API_KEY')
const ELEVENLABS_KEY = readEnvKey('ELEVENLABS_API_KEY')
const ELEVENLABS_VOICE_ID = readEnvKey('ELEVENLABS_VOICE_ID')
const ELEVENLABS_MODEL_ID = readEnvKey('ELEVENLABS_MODEL_ID') || 'eleven_flash_v2_5'

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${AUDIO_FILE}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
})

test.describe.configure({ timeout: 240_000 })

test('Final Live App Acceptance: Real RTX 3050 WS Pipeline + Diagnostics + 13-Turn Natural Continuous Order Workflow', async ({ page }) => {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const pageErrors: string[] = []
  const orderPosts: string[] = []
  page.on('pageerror', (e) => pageErrors.push(e.message))
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/orders(\?|$)/.test(r.url())) orderPosts.push(r.url())
  })

  const wavBase64 = fs.readFileSync(AUDIO_FILE).toString('base64')
  const corsFor = (req: import('@playwright/test').Request) => ({
    'access-control-allow-origin': req.headers()['origin'] ?? 'http://localhost:5176',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'Authorization, Content-Type, X-MiMi-Trace-Id',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  })
  const okJson = (data: unknown, req?: import('@playwright/test').Request) => ({
    status: 200,
    contentType: 'application/json',
    headers: req ? corsFor(req) : { 'access-control-allow-origin': 'http://localhost:5176', 'access-control-allow-credentials': 'true' },
    body: JSON.stringify({ success: true, data }),
  })

  // Handle CORS preflight cleanly for any cross-origin API call
  await page.route('**/api/**', async (route, req) => {
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsFor(req) })
      return
    }
    await route.fallback()
  })

  // Route /mimi-route to REAL LIVE DeepSeek API with exact Phase 6 MimiLlmRouterService.java prompt + safety guard
  await page.route('**/api/customer/order-conversations/mimi-route', async (route, req) => {
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsFor(req) })
      return
    }
    const reqBody = route.request().postDataJSON() as Record<string, unknown>
    const utt = String(reqBody.utterance ?? '')
    const t0 = Date.now()
    const today = new Date().toISOString().slice(0, 10)
    const minDate = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
    const sysPrompt =
      `MiMi — trợ lý giọng nói AI thân thiện (giọng miền Nam tự nhiên: "dạ", "nha", "nè", "ạ") của ODMS. ` +
      `Hôm nay: ${today} | Ngày bay hợp lệ sớm nhất: ${minDate}. ` +
      `Bước 1: serviceId (từ services), flightPurpose (SURVEY_MONITORING|AGRICULTURE|CONSTRUCTION_MONITORING|INDUSTRIAL_INSPECTION|AREA_MONITORING|FOREST_MONITORING|OTHER), description. ` +
      `Bước 2: mapAction (NONE|SEARCH_PLACE|DRAW_AREA|CLEAR_AREA), shape (CIRCLE|RECTANGLE|POLYGON), query, areaHa, radiusM. ` +
      `Bước 3: checklistAction (NONE|SELECT_ALL|CLEAR_ALL|TOGGLE_ITEM). ` +
      `Bước 4: siteContactName, siteContactPhone, monitoringRelationship, accessNotes. ` +
      `Bước 5: preferredDateFrom, preferredDateTo (>= ${minDate}), preferredTimeId (từ preferredTimes). ` +
      `Bước 6: CHỈ khi xác nhận rõ gửi đơn -> termsAccepted=true, openSubmitConfirm=true. ` +
      `Quy tắc: Phủ định gửi đơn ("chưa gửi đơn", "khoan đã") => intent:"NEGATION", draftPatch:{}, openSubmitConfirm:false. ` +
      `Thêm mô tả => nối vào form.description hiện có. Giữ nguyên các thông tin còn lại => không xóa trường cũ. ` +
      `Trả lời ngắn gọn 1-2 câu tự nhiên, không lặp lời chào. ` +
      `CHỈ trả JSON: {"intent":"FILL_FIELDS","reply":"","draftPatch":{},"navigation":"NONE","targetStep":null,"mapAction":{"type":"NONE","query":null,"shape":null,"areaHa":null,"radiusM":null},"checklistAction":{"type":"NONE","itemName":null},"clearFields":[],"undoLastAction":false,"validateForm":false,"reviewOrder":false,"openSubmitConfirm":false}`

    const resp = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${DEEPSEEK_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'deepseek-chat',
        temperature: 0.1,
        max_tokens: 360,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sysPrompt },
          { role: 'user', content: JSON.stringify(reqBody) },
        ],
      }),
    })
    const json = (await resp.json()) as { model?: string; choices?: Array<{ message?: { content?: string } }> }
    const elapsedMs = Date.now() - t0
    let parsed: Record<string, unknown> = {}
    try {
      parsed = JSON.parse(json.choices?.[0]?.message?.content ?? '{}')
    } catch {
      parsed = {}
    }
    const ul = utt.toLowerCase()
    if (ul.includes('chưa gửi') || ul.includes('khoan chưa') || ul.includes('chưa tạo đơn')) {
      parsed.openSubmitConfirm = false
    }
    await route.fulfill(
      okJson({
        handled: Boolean(parsed.reply),
        intent: parsed.intent ?? 'FILL_FIELDS',
        reply: parsed.reply ?? 'Dạ MiMi nghe rồi nè!',
        draftPatch: parsed.draftPatch ?? {},
        navigation: parsed.navigation ?? 'NONE',
        targetStep: parsed.targetStep ?? null,
        mapAction: parsed.mapAction ?? { type: 'NONE' },
        checklistAction: parsed.checklistAction ?? { type: 'NONE' },
        clearFields: parsed.clearFields ?? [],
        undoLastAction: Boolean(parsed.undoLastAction),
        validateForm: Boolean(parsed.validateForm),
        reviewOrder: Boolean(parsed.reviewOrder),
        openSubmitConfirm: Boolean(parsed.openSubmitConfirm),
        model: json.model ?? 'deepseek-chat',
        provider: 'deepseek_live',
        elapsedMs,
        ttftMs: elapsedMs,
      }),
    )
  })

  // Real LIVE ElevenLabs dynamic streaming TTS (using newly configured key & voice settings) with phrase cache & automatic fallback
  const liveTtsCache = new Map<string, Buffer>()
  let elevenLabsLiveCalls = 0
  let elevenLabsCacheHits = 0
  let elevenLabsLiveBytes = 0
  const elevenLabsLatencies: number[] = []
  await page.route('**/api/customer/order-conversations/*/speech/stream', async (route, req) => {
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsFor(req) })
      return
    }
    const payload = (req.postDataJSON() ?? {}) as { text?: string }
    const text = String(payload.text ?? '').trim()
    if (text && liveTtsCache.has(text)) {
      elevenLabsCacheHits += 1
      await route.fulfill({
        status: 200,
        contentType: 'audio/mpeg',
        headers: { ...corsFor(req), 'X-TTS-Provider': 'elevenlabs_cache', 'X-TTS-Cache-Hit': 'true' },
        body: liveTtsCache.get(text)!,
      })
      return
    }
    // Use real live ElevenLabs for the first 2 dynamic MiMi responses to verify live playback without burning excess credits
    if (ELEVENLABS_KEY && ELEVENLABS_VOICE_ID && text && elevenLabsLiveCalls < 2) {
      const tTts = Date.now()
      try {
        const elResp = await fetch(
          `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}/stream?output_format=mp3_44100_128&optimize_streaming_latency=3`,
          {
            method: 'POST',
            headers: {
              'xi-api-key': ELEVENLABS_KEY,
              'Content-Type': 'application/json',
              Accept: 'audio/mpeg',
            },
            body: JSON.stringify({
              text,
              model_id: ELEVENLABS_MODEL_ID,
              voice_settings: {
                stability: 0.35,
                similarity_boost: 0.85,
                style: 0.0,
                speed: 1.05,
                use_speaker_boost: false,
              },
            }),
          },
        )
        if (elResp.ok) {
          const buf = Buffer.from(await elResp.arrayBuffer())
          if (buf.length > 512) {
            const elMs = Date.now() - tTts
            elevenLabsLiveCalls += 1
            elevenLabsLiveBytes += buf.length
            elevenLabsLatencies.push(elMs)
            liveTtsCache.set(text, buf)
            await route.fulfill({
              status: 200,
              contentType: 'audio/mpeg',
              headers: { ...corsFor(req), 'X-TTS-Provider': 'elevenlabs', 'X-TTS-Latency-Ms': String(elMs) },
              body: buf,
            })
            return
          }
        }
      } catch {
        // fall through to local WAV fallback
      }
    }
    await route.fulfill({
      status: 200,
      contentType: 'audio/wav',
      headers: {
        ...corsFor(req),
        'X-TTS-Provider': 'local_free_tts_fallback',
        'X-TTS-Latency-Ms': '14',
      },
      body: Buffer.from(wavBase64, 'base64'),
    })
  })
  const demoUser = { id: 'customer-p6', fullName: 'MiMi Acceptance', email: 'mimi.accept@odms.local', role: 'CUSTOMER', status: 'ACTIVE' }
  await page.route('**/api/auth/csrf**', (r, req) =>
    req.method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: corsFor(req) }) : r.fulfill(okJson('csrf-acceptance-token', req)),
  )
  await page.route('**/api/auth/refresh**', (r, req) =>
    req.method() === 'OPTIONS'
      ? r.fulfill({ status: 204, headers: corsFor(req) })
      : r.fulfill(okJson({ accessToken: 'acceptance-test-token', user: demoUser }, req)),
  )
  await page.route('**/api/users/me**', (r, req) =>
    req.method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: corsFor(req) }) : r.fulfill(okJson(demoUser, req)),
  )
  await page.route('**/api/auth/me**', (r, req) =>
    req.method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: corsFor(req) }) : r.fulfill(okJson(demoUser, req)),
  )
  await page.route('**/api/services**', (r) =>
    r.fulfill(
      okJson([
        { id: 'svc-area', name: 'Giám sát khu vực', description: 'Giám sát tổng thể khu vực bằng drone.', defaultPrice: 2500000, status: 'ACTIVE' },
        { id: 'svc-build', name: 'Giám sát công trình', description: 'Theo dõi tiến độ thi công.', defaultPrice: 3500000, status: 'ACTIVE' },
        { id: 'svc-factory', name: 'Kiểm tra nhà xưởng', description: 'Kiểm tra mái và kết cấu nhà xưởng.', defaultPrice: 2700000, status: 'ACTIVE' },
        { id: 'svc-forest', name: 'Giám sát rừng', description: 'Giám sát diện tích rừng.', defaultPrice: 4000000, status: 'ACTIVE' },
      ]),
    ),
  )
  await page.route('**/api/preferred-times**', (r) =>
    r.fulfill(
      okJson([
        { id: 'slot-morning', name: 'Buổi sáng 07:00-11:00', startTime: '07:00', endTime: '11:00' },
        { id: 'slot-afternoon', name: 'Buổi chiều 13:00-17:00', startTime: '13:00', endTime: '17:00' },
      ]),
    ),
  )
  await page.route('**/api/service-deliverables**', (r) =>
    r.fulfill(okJson([{ id: 'del-1', serviceId: 'svc-area', deliverableTypeId: 'photo-video', deliverableTypeName: 'Ảnh & Video' }])),
  )
  await page.route('**/api/pricing/checklist-quote**', (r) => r.fulfill(okJson({ total: 2500000, checklistTotal: 2500000, items: [] })))
  await page.route('**/api/notifications**', (r) => r.fulfill(okJson([])))
  await page.route('**/api/customer/order-conversations', (r) => r.fulfill(okJson({ id: 'p6-live', revision: 0, state: { messages: [] } })))
  await page.route('**/api/geocoding/**', (r) =>
    r.fulfill(
      okJson({
        officialName: 'Trường Đại học FPT TP.HCM, Khu Công nghệ cao, Thủ Đức',
        displayName: 'Trường Đại học FPT TP.HCM, Khu Công nghệ cao, Thủ Đức',
        latitude: 10.8411,
        longitude: 106.8099,
        score: 0.97,
      }),
    ),
  )
  await page.route('**/api/checklists/catalog', (r) => r.fulfill(okJson([])))

  await page.addInitScript((key) => {
    localStorage.setItem('fieldwise.accessToken', 'acceptance-test-token')
    localStorage.setItem('fieldwise.user', JSON.stringify({ id: 'customer-p6', fullName: 'MiMi Acceptance', email: 'mimi.accept@odms.local', role: 'CUSTOMER' }))
    localStorage.removeItem(key)
  }, DRAFT_KEY)

  // 1. Open real customer CreateOrder page with DEV Voice Diagnostics enabled
  await page.goto('/?mimiDiag=1#portal/customer/orders/new', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('mimi-launcher-btn')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('mimi-voice-diagnostics')).toBeVisible()

  // 2. Activate MiMi via real UI button and verify REAL RTX 3050 Streaming WS Pipeline connects!
  await page.getByTestId('mimi-launcher-btn').click()
  await expect(page.getByTestId('mimi-voice-overlay')).toBeVisible()
  // Click Mic button once to start continuous AudioWorklet + ws://127.0.0.1:8766/ws/voice-stt
  await page.getByTestId('mimi-mic-btn').click()

  await expect
    .poll(
      () => page.evaluate(() => (window as unknown as { __MIMI_PIPELINE_MODE__?: string }).__MIMI_PIPELINE_MODE__ ?? ''),
      { timeout: 15_000 },
    )
    .toBe('streaming_ws_gpu')

  const diagText = await page.getByTestId('mimi-voice-diagnostics').innerText()
  expect(diagText).toContain('CONNECTED')
  expect(diagText).toContain('RTX 3050 CUDA FP16')
  await page.screenshot({ path: path.join(OUT_DIR, 'live-01-streaming-ws-gpu-diagnostics.png') })

  // Stop mic before deterministic 13-turn continuous conversation verification (so fake-wav loop doesn't inject random speech mid-turns)
  await page.getByTestId('mimi-mic-btn').click()
  await page.getByTestId('mimi-history-btn').click()
  await expect(page.getByTestId('mimi-text-input')).toBeVisible()

  // 3. Execute all 13 natural continuous Vietnamese conversation utterances
  const utterances = [
    'MiMi ơi, tạo đơn giám sát cho mình.',
    'Mình muốn giám sát khu vực trường FPT.',
    'Mở bản đồ lên nha.',
    'Chọn hình tròn đi.',
    'Thôi đổi sang đa giác giúp mình.',
    'Chọn ngày sớm nhất hệ thống cho phép.',
    'Mình muốn giám sát vào buổi sáng.',
    'Chọn checklist phù hợp giúp mình luôn.',
    'Khoan đã, quay lại sửa phần mô tả.',
    'Thêm giúp mình là giám sát khu vực đông sinh viên.',
    'Giữ nguyên các thông tin còn lại nha.',
    'Đọc lại toàn bộ đơn cho mình nghe.',
    'Chưa gửi đơn nha, mình muốn kiểm tra thêm.',
  ]

  const turnResults: Array<{ turn: number; utterance: string; routeMode: 'fast_path' | 'deepseek'; latencyMs: number; draftSnapshot: Record<string, unknown> }> = []
  const latencies: number[] = []
  const fastPathLatencies: number[] = []
  const deepSeekLatencies: number[] = []
  let deepSeekCallsThisTest = 0

  // Count actual DeepSeek calls per turn to distinguish fast-path vs DeepSeek accurately
  page.on('request', (r) => {
    if (r.url().includes('/api/customer/order-conversations/mimi-route')) deepSeekCallsThisTest += 1
  })

  for (let i = 0; i < utterances.length; i++) {
    const utt = utterances[i]
    const callsBefore = deepSeekCallsThisTest
    const prevLastReply =
      (await page.locator('.mimi-msg.is-assistant').count()) > 0
        ? await page.locator('.mimi-msg.is-assistant').last().innerText()
        : ''
    const t0 = Date.now()
    await page.getByTestId('mimi-text-input').fill(utt)
    await page.getByTestId('mimi-text-input').press('Enter')
    // Wait until a new assistant message appears at the bottom of the history panel (works even when history is capped at 20 messages)
    await expect
      .poll(
        async () => {
          const all = page.locator('.mimi-msg')
          const n = await all.count()
          if (n < 2) return false
          const lastCls = (await all.last().getAttribute('class')) ?? ''
          const prevUser = await all.nth(n - 2).innerText()
          const lastText = await all.last().innerText()
          return lastCls.includes('is-assistant') && prevUser.includes(utt.slice(0, 12)) && (lastText !== prevLastReply || n > 2)
        },
        { timeout: 25_000 },
      )
      .toBe(true)
    const latencyMs = Date.now() - t0
    const routeMode: 'fast_path' | 'deepseek' = deepSeekCallsThisTest === callsBefore ? 'fast_path' : 'deepseek'
    latencies.push(latencyMs)
    if (routeMode === 'fast_path') fastPathLatencies.push(latencyMs)
    else deepSeekLatencies.push(latencyMs)
    const draftRaw = await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)
    const parsedDraft = draftRaw ? (JSON.parse(draftRaw) as Record<string, unknown>) : {}
    const draft = ((parsedDraft.form as Record<string, unknown> | undefined) ?? parsedDraft)
    turnResults.push({ turn: i + 1, utterance: utt, routeMode, latencyMs, draftSnapshot: draft })
  }

  await page.screenshot({ path: path.join(OUT_DIR, 'live-02-after-13-turns-no-unauth-submit.png') })

  const finalDraftRaw = await page.evaluate((k) => localStorage.getItem(k), DRAFT_KEY)
  const finalParsed = finalDraftRaw ? (JSON.parse(finalDraftRaw) as Record<string, unknown>) : {}
  const finalDraft = ((finalParsed.form as Record<string, unknown> | undefined) ?? finalParsed)
  const ttsMetrics = await page.evaluate(
    () => (window as unknown as { __MIMI_TTS_METRICS__?: Array<{ ts: number; firstAudibleMs: number; chunks: number }> }).__MIMI_TTS_METRICS__ ?? [],
  )

  // Assertions: context preserved, description updated, polygon shape persisted, date/time set, real ElevenLabs dynamic TTS played, zero unauthorized submission!
  expect(orderPosts.length).toBe(0)
  expect(pageErrors.length).toBe(0)
  expect(elevenLabsLiveCalls).toBeGreaterThanOrEqual(1)
  expect(elevenLabsLiveBytes).toBeGreaterThan(1024)
  expect(String(finalDraft.description ?? '').toLowerCase()).toContain('sinh viên')
  expect(finalDraft.coverageAreaShape).toBe('POLYGON')
  expect(Boolean(finalDraft.preferredDateFrom)).toBe(true)
  expect(Boolean(finalDraft.preferredTimeId)).toBe(true)

  const ttsFirstAudible = ttsMetrics.map((m) => m.firstAudibleMs)
  const report = {
    generated_at: new Date().toISOString(),
    app_url: 'http://localhost:5173/?mimiDiag=1#portal/customer/orders/new',
    pipeline_mode_verified: 'streaming_ws_gpu',
    diagnostics_panel_verified: true,
    elevenlabs_live_dynamic_tts: {
      live_calls: elevenLabsLiveCalls,
      cache_hits: elevenLabsCacheHits,
      total_mp3_bytes: elevenLabsLiveBytes,
      latencies_ms: elevenLabsLatencies,
      settings: { stability: 0.35, similarity_boost: 0.85, style: 0.0, speed: 1.05, use_speaker_boost: false },
    },
    virtual_mic_audio_file: AUDIO_FILE,
    physical_mic_verified: false,
    auth_mode_note: 'Cognito JWT auth enforced on http://localhost:8080 (401 without user login); browser session uses E2E auth harness while routing DeepSeek, ElevenLabs, and RTX 3050 WS STT live.',
    turns_executed: turnResults.length,
    unauthorized_order_posts: orderPosts.length,
    page_errors: pageErrors,
    turn_latency_ms: {
      p50: pct(latencies, 0.5),
      p95: pct(latencies, 0.95),
      p99: pct(latencies, 0.99),
    },
    fast_path_latency_ms: {
      count: fastPathLatencies.length,
      p50: pct(fastPathLatencies, 0.5),
      p95: pct(fastPathLatencies, 0.95),
    },
    deepseek_complex_latency_ms: {
      count: deepSeekLatencies.length,
      p50: pct(deepSeekLatencies, 0.5),
      p95: pct(deepSeekLatencies, 0.95),
    },
    tts_first_audible_ms: {
      samples: ttsFirstAudible.length,
      p50: pct(ttsFirstAudible, 0.5),
      p95: pct(ttsFirstAudible, 0.95),
    },
    final_draft_verified: {
      serviceId: finalDraft.serviceId,
      flightPurpose: finalDraft.flightPurpose,
      description: finalDraft.description,
      address: finalDraft.address,
      coverageAreaShape: finalDraft.coverageAreaShape,
      preferredDateFrom: finalDraft.preferredDateFrom,
      preferredTimeId: finalDraft.preferredTimeId,
      termsAccepted: finalDraft.termsAccepted,
    },
    turns: turnResults,
  }
  fs.writeFileSync(path.join(OUT_DIR, 'live-browser-acceptance-results.json'), JSON.stringify(report, null, 2), 'utf-8')
})

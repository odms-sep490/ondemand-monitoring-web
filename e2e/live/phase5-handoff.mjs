// Only run in the isolated Phase 5 lab, with a dedicated database and synthetic identities.
import fs from 'node:fs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const l = process.env.ODMS_P5_LAB + '/',
  base = 'http://127.0.0.1:56304',
  uuid = () => globalThis.crypto.randomUUID(),
  token = (r) => fs.readFileSync(l + r, 'utf8'),
  M = 'MANAGER',
  C = 'CUSTOMER',
  A = 'ADMIN',
  log = console.log
const state = new Map(),
  read = (n) => state.get(n),
  save = (n, x) => state.set(n, x)
async function api(r, p, b, m = b ? 'POST' : 'GET') {
  const h = await fetch(base + '/api/' + p, {
    redirect: 'error',
    method: m,
    headers: {
      authorization: 'Bearer ' + token(r),
      'content-type': 'application/json',
    },
    body: JSON.stringify(b),
  })
  const a = await h.json()
  if (!h.ok || a.success === false)
    throw Error(p + ' ' + h.status + ' ' + a.code)
  return a.data
}
const cust = (...a) => api(C, ...a),
  mgr = (...a) => api(M, ...a)
if (
  process.env.ODMS_P5_TEMP_ONLY !== 'odms_lab_copy' ||
  !process.env.ODMS_P5_LAB
)
  throw Error('Isolated environment required')
for (const role of [C, M, A])
  assert.equal((await api(role, 'users/me')).id, 'lab-' + role)
assert.equal((await mgr('order-intake')).orders.length, 0)
const policy = await api(A, 'order-surveys/policy')
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM_PATH,
})
async function open(r, hash) {
  let p = await browser.newPage({
    viewport: { width: 1420, height: 950 },
    serviceWorkers: 'block',
  })
  p.setDefaultTimeout(15000)
  await p.route('**/*', (x) =>
    new URL(x.request().url()).origin === base ? x.continue() : x.abort(),
  )
  await p.addInitScript(
    ({ r, t }) => {
      globalThis.sessionStorage.setItem('fieldwise.accessToken', t)
      globalThis.sessionStorage.setItem(
        'fieldwise.user',
        JSON.stringify({
          id: 'lab-' + r,
          fullName: 'Test ' + r,
          email: r.toLowerCase() + '@example.invalid',
          role: r,
          emailVerified: true,
          isActive: true,
        }),
      )
    },
    { r, t: token(r) },
  )
  p.on('response', async (r) => {
    if (
      r.url().includes('/api/') &&
      (r.status() >= 400 || r.request().method() !== 'GET')
    )
      log(r.status(), new URL(r.url()).pathname)
  })
  p.on('pageerror', (e) => log(e.message.slice(0, 150)))
  await p.goto(base + '/' + hash, { waitUntil: 'domcontentloaded' })
  return p
}
const click = async (p, re) => p.getByText(re, { exact: true }).first().click()
try {
  {
    const rect = (x, y, d) => ({
      type: 'Polygon',
      coordinates: [
        [
          [x, y],
          [x + d, y],
          [x + d, y + d],
          [x, y + d],
          [x, y],
        ],
      ],
    })
    const id = uuid(),
      obj = uuid(),
      path = 'order-drafts/' + id,
      body = {
        step: 'READY',
        catalogVersion: 1,
        area: {
          coverageArea: rect(106.815, 10.841, 0.0012),
          coverageAreaShape: 'RECTANGLE',
          radiusM: 0,
          address: 'Khu công nghệ cao, TP HCM',
        },
        objects: [
          {
            id: obj,
            typeCode: 'BUILDING',
            name: 'Tòa nhà thử nghiệm',
            description: 'Khảo sát hiện trạng',
            shape: 'RECTANGLE',
            geometry: rect(106.8153, 10.8413, 0.0004),
            answers: { FLOORS: { unknown: false, value: 3 } },
          },
        ],
        reasons: {},
      }
    const draft = await cust('order-drafts', { id, version: 0, body })
    save('draft', draft)
    log(draft.version)
    const options = await cust(path + '/service-options?version=1')
    save('options', options)
  }
  {
    let { id, version, body } = read('draft')
    const options = read('options')
    Object.assign(body, {
      step: 'SERVICES_READY',
      schemaVersion: 2,
      serviceConfigVersion: options.serviceConfigVersion,
      serviceApplications: [
        {
          applicationId: uuid(),
          objectId: body.objects[0].id,
          sourceType: 'CATALOG',
          serviceId: options.services[0].id,
          reason: 'Kiểm tra hiện trạng tòa nhà',
          purpose: 'Đánh giá ngoại thất',
          focusArea: 'Mặt ngoài',
          expectedResult: 'Ảnh hiện trạng',
          notes: '',
          outputIds: [],
          checklistAdvice: false,
          outputAdvice: true,
          focusPoints: [],
          referenceIds: [],
        },
      ],
      customServiceRequests: [],
      pairReasons: [],
    })
    const saved = await cust('order-drafts', { id, version, body })
    save('service', saved)
    log(saved.version)
  }
  async function checklist(initial) {
    const { id } = read('draft'),
      path = 'order-drafts/' + id + '/checklists/draft'
    for (let version = initial; version <= initial + 1; version++) {
      let cmd = {
        version,
        operationId: uuid(),
        choices: [],
        ready: version === initial + 1,
        acceptWarnings: true,
        requests: [],
        photos: [],
        pois: [],
      }
      let p = await cust(path + '/preview', cmd)
      save('pv' + version, p)
      let saved = await cust(
        path,
        { ...cmd, confirmation: p.confirmation },
        'PUT',
      )
      save('ck' + version, saved)
    }
  }
  async function submit(again) {
    let p = await open(
      C,
      '?revision=' + read('draft').id + '#portal/customer/orders/new',
    )
    await p.locator('[data-field="relationship"] input[value="OWNER"]').check()
    await p.locator('[data-field="accessNotes"] textarea').fill('Liên hệ tại cổng chính trước khi đến.')
    await p.locator('[data-field="authorized"] input').check()
    await p.locator('[data-field="contact"] input').fill('Test Customer')
    await p.locator('[data-field="phone"] input').fill('0900000604')
    await click(p, 'Tiếp tục · Lịch bay')
    await p.locator('input[type=date]').first().waitFor()
    const day = (i) =>
      new Date(Date.now() + 864e5 * i).toISOString().slice(0, 10)
    for (const [i, v] of [day(7), day(9)].entries())
      await p.locator('input[type=date]').nth(i).fill(v)
    await p.locator('#co-time').selectOption('CUSTOM:07:00-11:00')
    await click(p, 'Tiếp tục · Rà soát và gửi')
    await p.getByRole('checkbox', { name: /Tôi xác nhận mục đích/ }).check()
    if (again) await p.getByLabel(/Tôi xác nhận thay đổi phạm vi/).check()
    const sent = p.waitForResponse((r) => r.url().endsWith('/submit-v3'))
    await click(p, again ? 'Gửi bản chỉnh sửa' : 'Gửi yêu cầu')
    const receipt = await sent
    assert.equal(receipt.status(), 200)
    const { orderId, scopeId } = (await receipt.json()).data
    const row = (await mgr('order-intake')).orders.find((x) => x.id === orderId)
    assert.equal(row.scope, scopeId)
    if (again) {
      assert.equal(row.id, read('row').id)
      assert.notEqual(row.scope, read('row').scope)
    }
    save('row', row)
    await p.close()
  }
  async function survey(again) {
    const row = read('row'),
      id = row.id
    let p = await open(M, '#portal/manager/orders'),
      panel = p.getByRole('dialog'),
      item = p.getByRole('button', { name: row.code, exact: true }).first()
    await item.click()
    async function act(label) {
      const response = p.waitForResponse(
        (r) =>
          r.request().method() === 'POST' &&
          r.url().endsWith('/order-intake/' + id),
        { timeout: 6000 },
      )
      await click(panel, label)
      assert.equal((await response).status(), 200)
      await p.reload({ waitUntil: 'domcontentloaded' })
      await item.click()
    }
    if (!again) await act('Nhận đơn')
    await panel.getByText('Kiểm tra sơ bộ').waitFor()
    for (const box of await panel.getByRole('checkbox').all()) await box.check()
    await panel
      .getByLabel('Căn cứ quyết định')
      .fill('Đã kiểm tra thông tin ở môi trường tạm')
    await act('Hoàn tất sơ bộ')
    await click(panel, 'Kiểm tra khu vực và tính khả thi')
    await panel.locator('input[name=until]').waitFor()
    for (const a of await panel.locator('form input[type=checkbox]').all())
      await a.check()
    for (const a of await panel
      .locator('form input[type=text],form input:not([type]),form textarea')
      .all())
      await a.fill('Đã kiểm tra hiện trường thử nghiệm')
    await panel
      .locator('[name=until]')
      .fill(new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10))
    await click(panel, 'Chuyển sang khảo sát')
    await p.waitForTimeout(700)
    log((await mgr('order-intake')).orders[0].stage)
    await p.close()
    const cal = 'order-surveys/' + id + '/calendar',
      rep = 'order-surveys/' + id + '/report',
      day = (n) => new Date(Date.now() + 864e5 * n).toISOString().slice(0, 10)
    const calendar = await mgr(cal)
    if (again && policy.travelMinutes > 0)
      assert(calendar.busy.some((b) => b.kind === 'HARD'))
    const adjusted = await api(A, 'order-surveys/policy', {
      ...(await api(A, 'order-surveys/policy')),
      travelMinutes: 0,
    })
    try {
      const cmd = async (r, action, d) => {
        let { caseId, workflowVersion } = await api(r, cal)
        let operation = uuid()
        await api(r, cal, { caseId, workflowVersion, operation, action, ...d })
        return operation
      }
      const when = (n) => new Date(Date.now() + n * 1000).toISOString()
      const appointment = await cmd(M, 'PROPOSE', {
        contact: 'Test Customer',
        location: 'Cổng chính',
        instructions: 'Hẹn khảo sát',
        slots: [{ start: when(15), end: when(3615) }],
        expiresAt: when(13),
      })
      await cmd(C, 'CONFIRM', { appointment, position: 1 })
      await cmd(M, 'DEPART', { appointment })
      log('confirmed, departed', appointment)
    } finally {
      await api(A, 'order-surveys/policy', {
        ...policy,
        version: adjusted.version,
      })
    }
    const start = Date.parse((await mgr(cal)).booking.start)
    await new Promise((resolve) =>
      setTimeout(resolve, Math.max(0, start - Date.now() + 400)),
    )
    const cmd = async (r, action, d) => {
      let { caseId, workflowVersion } = await api(r, cal)
      let operation = uuid()
      await api(r, cal, { caseId, workflowVersion, operation, action, ...d })
      return operation
    }

    await cmd(M, 'START', { appointment: (await mgr(cal)).booking.id })
    const page = await mgr(rep),
      d = await mgr(rep + '/draft?caseId=' + page.caseId, {}),
      t = page.targets[0]
    let body = {
      attendees: 'Test Customer, Test Manager',
      internal: 'Ghi chú riêng lab 604',
      summary: 'Đã khảo sát, đủ điều kiện thực hiện',
      conclusion: 'FEASIBLE',
      findings: [
        {
          key: uuid(),
          objectId: t.object_id,
          applicationId: t.application_id,
          itemKey: page.tasks[0].item_key,
          source: 'OBSERVED',
          result: 'FEASIBLE',
          observation: 'Quan sát rõ mặt ngoài',
          shared: true,
          needsAction: false,
          attachments: [],
        },
      ],
    }
    const saved = await mgr(
      rep + '/draft',
      { document: d.id, version: d.version, body },
      'PUT',
    )
    log(saved.version)
    await mgr(rep + '/seal', {
      document: d.id,
      version: saved.version,
      workflowVersion: page.workflowVersion,
      validUntil: day(25),
      publish: true,
    })
    const reports = await cust(rep + '/published')
    assert(!JSON.stringify(reports).includes(body.internal))
    assert.equal(reports.length, 1)
  }
  async function checkAndAccept() {
    const row = read('row'),
      id = row.id,
      gate = 'order-readiness/' + id,
      review =
        'orders/' + id + '/scope-revisions/' + row.scope + '/checklist-review'
    const a = await mgr(review)
    const ok = await mgr(review, {
      operationId: uuid(),
      version: a.version,
      keys: [a.targets[0].key],
      action: 'ACCEPT',
      reason: 'Đã xác minh tiêu chí và bằng chứng',
      internalNote: '',
      responseFields: [],
    })
    log(ok.version, (await mgr(gate)).blocked)
  }
  await checklist(2)
  await submit(false)
  await survey(false)
  await checkAndAccept()
  {
    const row = read('row'),
      id = row.id,
      offer = 'order-offers/' + id,
      gate = 'order-readiness/' + id,
      plan = 'order-intake/' + id + '/plan'
    assert((await mgr(gate)).blocked.includes('SERVICE'))
    let d = await mgr(plan + '?scope=' + row.scope)
    const f = d.fields.find((x) => x.key.startsWith('output/'))
    assert(f)
    let body = {
      ...d.draft.body,
      changes: [
        {
          field: f.key,
          value: 'Bàn giao 2 ảnh toàn cảnh tòa nhà',
          reason: 'Theo kết quả khảo sát',
          impact: 'MATERIAL',
        },
      ],
    }
    let next = (
      await mgr(
        plan,
        { scope: row.scope, draft: d.draft.id, version: d.draft.version, body },
        'PUT',
      )
    ).draft
    log(next.id, next.version)
    let pub = await mgr(offer, {
      scope: row.scope,
      draft: next.id,
      version: next.version,
      due: new Date(Date.now() + 864e5).toISOString(),
      unchanged: false,
      answers: [],
    })
    log(
      pub.changes.map((c) => c.field),
      pub.canRework,
    )
    const o = await cust(offer)
    const reply = await cust(offer + '/reply', {
      offer: o.id,
      version: o.version,
      submit: true,
      votes: o.changes.map((c) => ({
        field: c.field,
        decision: 'ACCEPT',
        note: '',
      })),
    })
    let cmd = {
      offer: o.id,
      version: reply.version,
      fingerprint: o.fingerprint,
      confirmed: true,
    }
    const draftId = await cust(offer + '/rework', cmd)
    assert.equal(draftId, read('draft').id)
    const draft = await cust('order-drafts/' + draftId)
    save('revision', draft)
    log(
      draft.version,
      draft.body.step,
      draft.body.serviceApplications[0].expectedResult,
      draft.body.serviceApplications[0].outputAdvice,
    )
    assert.equal(draft.body.serviceApplications[0].outputAdvice, true)
  }
  {
    let { id, version, body } = read('revision')
    const d = 'order-drafts/' + id
    let opt = await cust(d + '/service-options?version=' + version)
    let app = body.serviceApplications[0]
    let output = opt.services
      .find((x) => x.id === app.serviceId)
      .outputs.find((x) => x.format === 'IMAGE')
    app.outputAdvice = false
    app.outputIds = [output.id]
    body.step = 'SERVICES_READY'
    let saved = await cust('order-drafts', { id, version, body })
    log(saved.version)
    save('fixed', saved)
  }
  await checklist(6)
  await submit(true)
  await survey(true)
  await checkAndAccept()
  {
    const row = read('row'),
      id = row.id,
      offer = 'order-offers/' + id,
      gate = 'order-readiness/' + id,
      plan = 'order-intake/' + id + '/plan'
    const publish = async (text) => {
      let d = await mgr(plan + '?scope=' + row.scope)
      const previous = await mgr(offer)
      let f = d.fields.find((x) => x.key.startsWith('purpose/'))
      let body = {
        ...d.draft.body,
        changes: [
          {
            field: f.key,
            value: text,
            reason: 'Theo biên bản khảo sát',
            impact: 'MATERIAL',
          },
        ],
      }
      let next = (
        await mgr(
          plan,
          {
            scope: row.scope,
            draft: d.draft.id,
            version: d.draft.version,
            body,
          },
          'PUT',
        )
      ).draft
      return mgr(offer, {
        scope: row.scope,
        draft: next.id,
        version: next.version,
        due: new Date(Date.now() + 864e5).toISOString(),
        unchanged: false,
        respondingTo: previous.id,
        answers: previous.submitted
          .filter((v) => v.decision !== 'ACCEPT')
          .map((v) => ({
            field: v.field,
            text: 'Đã bổ sung yêu cầu mặt trước',
          })),
      })
    }
    const first = await publish('Ghi nhận hiện trạng mặt ngoài')
    log(first.status, first.number)
    const note = await cust(offer + '/reply', {
      offer: first.id,
      version: first.version,
      votes: first.changes.map((c) => ({
        field: c.field,
        decision: 'CHANGE',
        note: 'Ưu tiên mặt trước tòa nhà',
      })),
      submit: true,
    })
    assert.equal(note.status, 'CHANGES')
    const final = await publish('Ghi nhận mặt ngoài, ưu tiên mặt trước tòa nhà')
    log(final.status, final.number, final.explanations)
    assert((await mgr(gate)).blocked.includes('CONSENT'))
  }
  {
    let row = read('row'),
      p = await open(C, '#portal/customer/orders/' + row.id)
    await click(p, 'Phương án phạm vi')
    const vote = p.waitForResponse((r) => r.url().endsWith('/reply'))
    await p.locator('select').last().selectOption({ label: 'Đồng ý' })
    await click(p, 'Gửi phản hồi')
    assert.equal((await vote).status(), 200)
    await p.getByText(/Tôi xác nhận phạm vi và các thay đổi/).click()
    await click(p, 'Xác nhận phạm vi')
    await p.waitForTimeout(650)
    const verified = await mgr('order-readiness/' + row.id)
    log(verified.blocked, verified.work, verified.images)
    assert.deepEqual(verified.blocked, [])
    await p.close()
  }
  {
    const row = read('row'),
      id = row.id
    let p = await open(M, '#portal/manager/orders'),
      panel = p.getByRole('dialog'),
      item = p.getByRole('button', { name: row.code, exact: true }).first()
    await item.click()
    await click(panel, 'Kiểm tra trước báo giá')
    await panel.getByText(/Tôi đã đối chiếu phạm vi/).click()
    await click(panel, 'Chốt phạm vi để báo giá')
    await p.waitForTimeout(700)
    const ready = await mgr('order-readiness/' + id)
    log(ready)
    assert(ready.receipt)
    log(
      (await mgr('order-intake?filter=READY')).orders.find((r) => r.id === id)
        .stage,
    )
    assert.equal(ready.images, 2)
    assert.equal(ready.work, 1)
    assert.equal(
      (await mgr('order-intake?filter=READY')).orders.find((r) => r.id === id)
        .stage,
      'READY_FOR_QUOTATION',
    )
  }
} finally {
  await browser.close()
}

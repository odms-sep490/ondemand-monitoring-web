import { test, expect } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.env.RT03_FIXTURES
test.skip(!dir, 'Run RealtimeDevHarness with a disposable database')
test('customer order realtime, real STOMP and read-only DB with stubbed order REST', async ({
  page,
  browser,
}) => {
  const [id, order, token] = readFileSync(join(dir!, 'fixtures'), 'utf8')
    .trim()
    .split(' ')
  await page.addInitScript(
    ({ id, token }) => {
      sessionStorage.setItem('fieldwise.accessToken', token)
      sessionStorage.setItem(
        'fieldwise.user',
        JSON.stringify({
          id,
          role: 'CUSTOMER',
          fullName: 'Test',
          email: 'rt@example.test',
        }),
      )
    },
    { id, token },
  )
  let clients = 0,
    frames = 0
  let firstFrame = 0,
    firstRead = 0
  let workFrames = 0
  const reads: string[] = []
  page.on('websocket', (socket) => {
    if (!socket.url().endsWith('/ws')) return
    clients++
    socket.on('close', () => clients--)
    socket.on('framereceived', (f) => {
      if (String(f.payload).startsWith('MESSAGE')) {
        frames++
        if (String(f.payload).includes('/queue/work-events')) workFrames++
        firstFrame ||= Date.now()
      }
    })
  })
  const detail = '/api/orders/' + order
  await page.route('http://127.0.0.1:18242/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/users/me') return route.continue()
    if (firstFrame) firstRead ||= Date.now()
    reads.push(path)
    const data =
      path === detail
        ? {
            id: order,
            orderCode: 'ORD-RT03',
            serviceName: 'Test',
            orderStatus: 'PENDING',
          }
        : path === '/api/notifications'
          ? { items: [] }
          : path.endsWith('/quote') ||
              path.endsWith('/invoice') ||
              path.includes('refund')
            ? null
            : []
    return route.fulfill({ json: { success: true, data } })
  })
  await page.goto('/#portal/customer/orders/' + order)
  await expect
    .poll(() => reads.includes(detail + '/quote'), { timeout: 25000 })
    .toBe(true)
  await expect.poll(() => clients).toBeGreaterThan(0)
  await page.waitForTimeout(1000)
  const sessions = readFileSync(join(dir!, 'observers'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(' '))
  expect(sessions.map(([role]) => role).sort()).toEqual([
    'ADMIN',
    'CUSTOMER',
    'MANAGER',
    'STAFF',
  ])
  // Separate page so these probes do not affect the application's socket count.
  const probe = await browser.newPage()
  await probe.goto('http://127.0.0.1:5193/package.json')
  const observers = await probe.evaluateHandle(
    async (sessions) =>
      Promise.all(
        sessions.map(
          ([role, credential]) =>
            new Promise<{
              role: string
              broadcast: number
              privateMessages: number
            }>((resolve, reject) => {
              const counts = { role, broadcast: 0, privateMessages: 0 }
              const ws = new WebSocket('ws://127.0.0.1:18242/ws', [
                'v12.stomp',
                'v11.stomp',
                'v10.stomp',
              ])
              ws.onerror = () => reject(new Error(role))
              ws.onopen = () =>
                ws.send(
                  'CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer ' +
                    credential +
                    '\n\n\0',
                )
              ws.onmessage = ({ data }) => {
                if (data.startsWith('CONNECTED')) {
                  ws.send(
                    'SUBSCRIBE\nid:orders\ndestination:/user/queue/order-events\n\n\0',
                  )
                  ws.send(
                    'SUBSCRIBE\nid:work\ndestination:/user/queue/work-events\n\n\0',
                  )
                  ws.send(
                    'SUBSCRIBE\nid:refresh\ndestination:/topic/notifications/refresh\n\n\0',
                  )
                  resolve(counts)
                } else if (data.startsWith('MESSAGE')) {
                  if (data.includes('subscription:refresh\n'))
                    counts.broadcast++
                  else counts.privateMessages++
                } else if (data.startsWith('ERROR')) reject(new Error(role))
              }
            }),
        ),
      ),
    sessions,
  )
  const rt06 = process.env.RT06_PAYMENTS === 'true'
  const rt05 = process.env.RT05_ORDERS === 'true'
  const manager = rt05 ? await browser.newPage() : undefined
  let queueReads = 0
  if (manager) {
    await manager.addInitScript(
      (token) => {
        sessionStorage.setItem('fieldwise.accessToken', token)
        sessionStorage.setItem(
          'fieldwise.user',
          JSON.stringify({
            id: 'manager-probe',
            role: 'MANAGER',
            fullName: 'RT Manager',
            email: 'manager@example.test',
          }),
        )
      },
      sessions.find(([role]) => role === 'MANAGER')![1],
    )
    await manager.route('http://127.0.0.1:18242/api/**', (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === '/api/users/me') return route.continue()
      if (path === '/api/orders/pending') queueReads++
      const data =
        path === '/api/notifications'
          ? { items: [] }
          : path.includes('/missions')
            ? { items: [] }
            : []
      return route.fulfill({ json: { success: true, data } })
    })
    await manager.goto('/#portal/manager/orders')
    await expect.poll(() => queueReads).toBeGreaterThan(0)
    await manager.waitForTimeout(1000)
  }
  const managerReads: Record<string, number> = {}
  const results: Record<string, number[]> = {}
  for (const name of [
    'rollback',
    'wrongOwner',
    'other',
    'quote',
    'refund',
    ...(rt06 ? ['payment', 'mismatch', 'paymentRollback'] : []),
    'burst',
    ...(rt05
      ? ['created', 'updated', 'requested', 'submitted', 'accepted', 'status']
      : []),
  ]) {
    queueReads = 0
    reads.length = 0
    frames = 0
    firstFrame = firstRead = 0
    const started = Date.now()
    writeFileSync(join(dir!, name), '')
    await page.waitForTimeout(1100)
    if (firstFrame && firstRead)
      console.log(name, firstFrame - started, firstRead - firstFrame)
    managerReads[name] = queueReads
    results[name] = [
      frames,
      ...[detail, detail + '/quote', '/api/notifications'].map(
        (k) => reads.filter((x) => x === k).length,
      ),
    ]
  }
  if (rt05) {
    const tab = page
      .getByRole('tab')
      .filter({ has: page.locator('.od-finance-tab-label') })
    await expect(tab).toHaveAttribute('aria-selected', 'false')
    await expect(tab.locator('.ant-badge-dot')).toHaveCount(1)
    await tab.click()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(tab.locator('.ant-badge-dot')).toHaveCount(0)
    await expect
      .poll(() =>
        page.evaluate(
          (id) => localStorage.getItem('customer-order-quote-seen:' + id),
          order,
        ),
      )
      .toBe('q1')
  }
  const recipients = await observers.jsonValue()
  await manager?.close()
  await probe.close()
  console.log({ clients, workFrames, results, recipients, managerReads })
  for (const recipient of recipients) {
    expect(recipient.privateMessages).toBe(
      rt05 && recipient.role === 'MANAGER' ? (rt06 ? 10 : 8) : 0,
    )
    expect(recipient.broadcast).toBe(8)
  }
  expect(clients).toBe(1)
  expect(workFrames).toBe(Number(process.env.RT04_EXPECT_WORK ?? 0))
  if (rt05) {
    for (const name of [
      'created',
      'updated',
      'submitted',
      'requested',
      'status',
      'accepted',
      'quote',
      'other',
    ])
      expect(managerReads[name]).toBe(1)
    for (const name of [
      'rollback',
      'wrongOwner',
      ...(rt06 ? ['paymentRollback', 'mismatch'] : ['refund']),
    ])
      expect(managerReads[name]).toBe(0)
    for (const name of ['created', 'updated', 'submitted'])
      expect(results[name]).toEqual([0, 0, 0, 0])
    for (const name of ['requested', 'status'])
      expect(results[name]).toEqual([1, 1, 0, 1])
    expect(results.accepted).toEqual([1, 1, 1, 1])
  }
  expect(results.wrongOwner).toEqual([0, 0, 0, 0])
  expect(results.rollback).toEqual([0, 0, 0, 0])
  expect(results.other).toEqual([1, 0, 0, 1])
  expect(results.quote).toEqual([1, 1, 1, 1])
  if (rt06) {
    expect(managerReads.payment).toBe(1)
    expect(managerReads.refund).toBe(1)
    expect(results.payment).toEqual([1, 1, 1, 1])
    expect(results.mismatch).toEqual([0, 0, 0, 0])
    expect(results.paymentRollback).toEqual([0, 0, 0, 0])
  }
  expect(results.refund).toEqual([1, 0, 1, 1])
  expect(results.burst).toEqual([8, 0, 1, 1])
})

for (const connected of [true, false]) {
  test(
    'payment confirmation from REST with socket ' + connected,
    async ({ page }) => {
      test.skip(process.env.RT06_PAYMENTS !== 'true')
      const [id, , token] = readFileSync(join(dir!, 'fixtures'), 'utf8')
        .trim()
        .split(' ')
      await page.addInitScript(
        ({ id, token }) => {
          sessionStorage.setItem('fieldwise.accessToken', token)
          sessionStorage.setItem(
            'fieldwise.user',
            JSON.stringify({
              id,
              role: 'CUSTOMER',
              fullName: 'Test',
              email: 'rt@example.test',
            }),
          )
        },
        { id, token },
      )

      const invoiceId = readFileSync(join(dir!, 'invoice'), 'utf8').trim()
      const transactionReference = readFileSync(
        join(dir!, 'reference'),
        'utf8',
      ).trim()
      const methods: string[] = []
      if (!connected)
        await page.routeWebSocket('**/ws', (socket) => socket.close())
      let subscribed = false
      page.on('websocket', (socket) =>
        socket.on('framesent', (frame) => {
          if (String(frame.payload).includes('/queue/work-events'))
            subscribed = true
        }),
      )
      await page.route('http://127.0.0.1:18242/api/payments/**', (route) => {
        const req = route.request()
        methods.push(req.method())
        if (req.method() === 'GET') return route.continue()
        if (!req.url().endsWith('/refresh')) return route.abort()
        return route.fulfill({
          json: {
            success: true,
            data: {
              invoiceId,
              transactionReference,
              type: 'DEPOSIT',
              amount: 300000,
              currency: 'VND',
              status: methods.length === 1 ? 'PENDING' : 'SUCCESS',
            },
          },
        })
      })
      await page.goto(
        '/#payment/result?transactionReference=' +
          transactionReference +
          '&vnp_ResponseCode=00',
      )
      await expect(page.getByText('Thanh toán đang được xác nhận')).toBeVisible(
        { timeout: 20000 },
      )
      if (connected) {
        await expect.poll(() => subscribed, { timeout: 3000 }).toBe(true)
        writeFileSync(join(dir!, 'payment'), '')
      } else {
        await page.waitForTimeout(6000)
        expect(methods).toEqual(['POST'])
        await page.getByRole('button', { name: 'Kiểm tra lại trạng thái' }).click()
      }
      await expect(
        page.getByRole('heading', { name: 'Thanh toán thành công!' }),
      ).toBeVisible({
        timeout: connected ? 3500 : 10000,
      })
      expect(methods).toEqual(['POST', connected ? 'GET' : 'POST'])
    },
  )
}

test('planning reassigns the private staff stream and refreshes the manager list', async ({
  page: manager,
  browser,
}) => {
  test.skip(process.env.RT07_PLANNING !== 'true')
  const sessions = readFileSync(join(dir!, 'observers'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(' '))
  const crew = readFileSync(join(dir!, 'crew'), 'utf8').trim().split(/\r?\n/)
  let reads = 0
  await manager.addInitScript(
    (token) => {
      sessionStorage.setItem('fieldwise.accessToken', token)
      sessionStorage.setItem(
        'fieldwise.user',
        JSON.stringify({
          id: 'manager-probe',
          role: 'MANAGER',
          fullName: 'RT Manager',
          email: 'manager@example.test',
        }),
      )
    },
    sessions.find(([role]) => role === 'MANAGER')![1],
  )
  await manager.route('http://127.0.0.1:18242/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/users/me') return route.continue()
    if (path === '/api/missions/all') reads++
    const data =
      path === '/api/notifications'
        ? { items: [] }
        : path === '/api/missions'
          ? { items: [] }
          : []
    return route.fulfill({ json: { success: true, data } })
  })

  const staffReads = [0, 0]
  const staffPages = await Promise.all(
    crew.map(async (token, index) => {
      const staff = await browser.newPage()
      await staff.addInitScript((credential) => {
        sessionStorage.setItem('fieldwise.accessToken', credential)
        sessionStorage.setItem(
          'fieldwise.user',
          JSON.stringify({
            id: 'staff-probe',
            role: 'STAFF',
            fullName: 'RT Staff',
            email: 'staff@example.test',
          }),
        )
      }, token)
      await staff.route('http://127.0.0.1:18242/api/**', (route) => {
        const path = new URL(route.request().url()).pathname
        if (path === '/api/users/me') return route.continue()
        if (path === '/api/missions/mine') staffReads[index]++
        return route.fulfill({
          json: {
            success: true,
            data: path === '/api/notifications' ? { items: [] } : [],
          },
        })
      })
      await staff.goto('/#portal/staff/missions')
      await expect
        .poll(() => staffReads[index], { timeout: 20000 })
        .toBeGreaterThan(0)
      return staff
    }),
  )
  await manager.goto('/#portal/manager/missions')
  await expect.poll(() => reads, { timeout: 15000 }).toBeGreaterThan(0)
  const probe = await browser.newPage()
  await probe.goto('http://127.0.0.1:5193/package.json')
  const observers = await probe.evaluateHandle(
    async (credentials) =>
      Promise.all(
        credentials.map(
          (credential) =>
            new Promise<
              {
                planning?: {
                  kinds: string[]
                  orderId?: string
                  before?: { start: string }
                  after?: { start: string }
                }
                components: string[]
              }[]
            >((resolve, reject) => {
              const frames: {
                planning?: {
                  kinds: string[]
                  orderId?: string
                  before?: { start: string }
                  after?: { start: string }
                }
                components: string[]
              }[] = []
              const ws = new WebSocket('ws://127.0.0.1:18242/ws', ['v12.stomp'])
              ws.onerror = () => reject(new Error('STOMP connection failed'))
              ws.onopen = () =>
                ws.send(
                  'CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer ' +
                    credential +
                    '\n\n\0',
                )
              ws.onmessage = ({ data }) => {
                if (data.startsWith('CONNECTED')) {
                  ws.send(
                    'SUBSCRIBE\nid:p\ndestination:/user/queue/mission-events\n\n\0',
                  )
                  resolve(frames)
                } else if (data.startsWith('MESSAGE'))
                  frames.push(JSON.parse(data.split('\n\n')[1].split('\0')[0]))
                else if (data.startsWith('ERROR'))
                  reject(new Error('subscription rejected'))
              }
            }),
        ),
      ),
    [
      ...crew,
      ...['MANAGER', 'CUSTOMER'].map(
        (role) => sessions.find(([code]) => code === role)![1],
      ),
    ],
  )
  await manager.waitForTimeout(1200)
  const deltas: number[] = []
  const staffDeltas: number[][] = []
  for (const step of ['undoMove', 'move', 'swap', 'equipment', 'media']) {
    const snapshot = [...staffReads]
    const previous = reads
    writeFileSync(join(dir!, step), '')
    if (step !== 'undoMove' && step !== 'media')
      await expect
        .poll(() => reads, { timeout: 5000 })
        .toBeGreaterThan(previous)
    await manager.waitForTimeout(900)
    deltas.push(reads - previous)
    staffDeltas.push(staffReads.map((value, index) => value - snapshot[index]))
  }
  const [former, next, managerFrames, customer] = await observers.jsonValue()
  console.log('RT07 manager reads', deltas, 'Staff', staffDeltas)
  await Promise.all(staffPages.map((page) => page.close()))
  expect(staffDeltas).toEqual([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]])
  expect(deltas).toEqual([0, 1, 1, 1, 0])
  expect(customer).toHaveLength(0)
  expect(former.map((frame) => frame.planning?.kinds)).toEqual([
    ['SCHEDULE_CHANGED'],
    ['REMOVED'],
  ])
  expect(former[1].components).toEqual(['permissions'])
  expect(former[1].planning?.orderId).toBeFalsy()
  expect(former[1].planning?.after).toBeFalsy()
  expect(next.map((frame) => frame.planning?.kinds)).toEqual([
    ['ASSIGNMENT_CHANGED'],
    ['DEVICE_CHANGED'],
    undefined,
  ])
  expect(next[2].components).toEqual(['media'])
  expect(managerFrames).toHaveLength(4)
  const move = managerFrames[0].planning!
  expect(Date.parse(move.after!.start) - Date.parse(move.before!.start)).toBe(
    86400000,
  )
  await probe.close()
})

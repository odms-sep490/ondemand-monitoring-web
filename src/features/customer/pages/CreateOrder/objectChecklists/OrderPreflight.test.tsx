import { orderPolicyFixture } from '../testFixtures/orderPolicyFixture'
import { startOrder, forgetOrder, cachedOrder } from '../objects/orderSession'
import { it, expect, afterEach, vi } from 'vitest'
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from '@testing-library/react'
import {
  setHttpTransport,
  resetHttpTransport,
} from '../../../../../shared/api/httpClient'
import type { View } from './ChecklistWorkspace'
import { OrderPreflight } from './OrderPreflight'

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  window.location.hash = ''
  forgetOrder('id')
  resetHttpTransport()
})
const view = {
  version: 6,
  body: {
    area: { address: 'Site' },
    objects: [{ id: 'a', name: 'School' }],
    serviceApplications: [],
    preview: { tasks: [] },
  },
} as unknown as View
const ok = (data: unknown) => Response.json({ success: true, data })
function show(submit?: (body: unknown) => void) {
  vi.stubEnv('VITE_ORDER_V2_SUBMIT_ENABLED', submit ? 'true' : 'false')
  const inputs: Record<string, unknown>[] = []
  setHttpTransport(async (url, init) => {
    if (url.endsWith('/order-policies/current')) return ok(orderPolicyFixture)
    if (url.endsWith('/capabilities'))
      return ok({ contractVersion: 1, workflowRead: true, submit: true })
    if (url.endsWith('/submit-v3') && submit) {
      submit(JSON.parse(String(init?.body)))
      return ok({ orderId: 'sent' })
    }
    if (url.endsWith('/flight-schedule-settings'))
      return ok({ minimumNoticeDays: 7 })
    if (url.includes('/order-files/')) return ok([])
    if (url.endsWith('/open?version=6'))
      return ok({
        round: 'r',
        item: 'i',
        referenceItem: 'ref',
        permitItem: 'legacy',
        revision: 0,
        policy: 'v1',
        details: {
          site: {
            flightPurpose: 'SURVEY_MONITORING',
            altitudeM: 60,
            permitStatus: 'HAVE_PERMIT',
            permitNumber: 'old',
            permitExpiresOn: '2000-01-01',
            accessNotes: 'Main entrance',
            relationship: 'OWNER',
            authorized: true,
          },
          access: 'AUTHORIZED',
          fromDate: '2099-01-01',
          toDate: '2099-01-02',
          startTime: '07:00',
          endTime: '11:00',
          contact: 'Test',
          phone: '0900000001',
        },
        terms: ['POLICY'].map((code) => ({ code, vi: code, en: code })),
      })
    if (!url.endsWith('/preview')) throw new Error('Unexpected request')
    inputs.push(JSON.parse(String(init?.body)))
    const ready = inputs.length === 3
    return ok({
      revision: inputs.length,
      ready,
      errors: ready ? [] : inputs.length === 1 ? ['phone'] : ['warnings'],
      warnings: inputs.length > 1 ? ['DUPLICATE'] : [],
      warningToken: 'token',
      unknown: 1,
      advice: true,
    })
  })
  render(<OrderPreflight id="id" view={view} tr={(vi) => vi} />)
  expect(screen.queryByText('Mở bản tổng hợp')).toBeNull()
  return inputs
}
it('stops on invalid fields and warnings, then submits the checked revision once', async () => {
  const submit = vi.fn()
  const inputs = show(submit)
  await next()
  await next()
  const click = async () => {
    const button = await screen.findByText('Gửi yêu cầu')
    await waitFor(() => expect(button.closest('button')?.disabled).toBe(false))
    fireEvent.click(button)
  }
  await agree()
  await click()
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByLabelText('Số điện thoại')),
  )
  fireEvent.change(screen.getByLabelText('Số điện thoại'), {
    target: { value: '0900000000' },
  })
  await next()
  await next()
  await agree()
  await click()
  fireEvent.click(await screen.findByLabelText('Xác nhận cảnh báo'))
  expect(submit).not.toHaveBeenCalled()
  await click()
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  expect(submit).toHaveBeenCalledWith(
    expect.objectContaining({
      revision: 3,
      policyConsent: expect.objectContaining({
        version: orderPolicyFixture.version,
      }),
    }),
  )
  expect(inputs[2]).toMatchObject({
    version: 6,
    revision: 2,
    details: { access: 'OWNER', site: { relationship: 'OWNER' } },
    accepted: ['POLICY'],
    warningToken: 'token',
    policy: 'v1',
  })
})
it('blocks review without proof of authorized access', async () => {
  show()
  expect(screen.queryByLabelText('Quyền tiếp cận')).toBeNull()
  fireEvent.click(
    await screen.findByRole('radio', { name: 'Người được ủy quyền' }),
  )
  await screen.findByText('Giấy tờ ủy quyền *')
  expect(screen.getByText(/Tiếp tục/).closest('button')?.disabled).toBe(true)
  fireEvent.click(screen.getByRole('radio', { name: 'Chủ sở hữu' }))
  await next()
  await next()
  expect(screen.getByText('Kiểm tra yêu cầu')).toBeTruthy()
})
async function next() {
  const button = await screen.findByText(/Tiếp tục ·/)
  await waitFor(() => expect(button.closest('button')?.disabled).toBe(false))
  fireEvent.click(button)
}

it('stays on the schedule when the end time is invalid', async () => {
  show()
  await next()
  expect(screen.queryByText('Định kỳ')).toBeNull()
  expect(screen.queryByText('Linh hoạt')).toBeNull()
  expect(document.querySelector('input[type=time]')).toBeNull()
  fireEvent.change(document.querySelector('#co-time')!, {
    target: { value: 'CUSTOM' },
  })
  fireEvent.change(screen.getByLabelText('Giờ bắt đầu'), {
    target: { value: '08:00' },
  })
  fireEvent.change(screen.getByLabelText('Giờ kết thúc'), {
    target: { value: '06:00' },
  })
  await next()
  await screen.findByText(/giờ kết thúc phải muộn hơn/)
  expect(screen.queryByText('Kiểm tra yêu cầu')).toBeNull()
})

it('does not assume ownership or delegation for a contractor', async () => {
  const inputs = show()
  fireEvent.click(await screen.findByRole('radio', { name: 'Nhà thầu' }))
  await next()
  await next()
  await agree()
  fireEvent.click(screen.getByText('Kiểm tra yêu cầu'))
  await waitFor(() =>
    expect(inputs[0]).toMatchObject({
      details: { access: 'UNKNOWN', site: { relationship: 'CONTRACTOR' } },
    }),
  )
})

it('drops operational fields from old sessions without requesting a permit', async () => {
  const inputs = show()
  await screen.findByRole('radiogroup')
  expect(screen.queryByText(/Độ cao|Giấy phép bay/i)).toBeNull()
  await next()
  expect(screen.queryByText(/Tệp giấy phép bay/i)).toBeNull()
  await next()
  await agree()
  fireEvent.click(screen.getByText('Kiểm tra yêu cầu'))
  await waitFor(() => expect(inputs.length).toBe(1))
  expect(JSON.stringify(inputs[0])).not.toMatch(
    /altitudeM|permitStatus|permitNumber|permitExpiresOn/,
  )
})

it('restores the former document step inside Site and retains the review slot', async () => {
  startOrder({
    id: 'id',
    owner: 'customer',
    at: Date.now(),
    review: {
      version: 6,
      revision: 0,
      page: 2,
      details: {
        site: {
          relationship: 'OWNER',
          authorized: true,
          accessNotes: 'Gate 2',
          flightPurpose: 'SURVEY_MONITORING',
        },
        contact: 'Tester',
        phone: '0900000000',
        fromDate: '2099-01-01',
        toDate: '2099-01-02',
        startTime: '07:00',
        endTime: '11:00',
        access: 'OWNER',
        recurring: false,
        flexible: false,
        noticeHours: null,
      },
    },
  })
  show()
  await screen.findByDisplayValue('Gate 2')
  expect(screen.getByRole('radio', { name: 'Chủ sở hữu' })).toHaveProperty(
    'checked',
    true,
  )
  expect(screen.getByText('Tệp khu vực (tùy chọn)')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Tài liệu/ })).toBeNull()
  await next()
  await next()
  expect(screen.getByText('Kiểm tra yêu cầu')).toBeTruthy()
  expect(cachedOrder('id')?.review?.page).toBe(3)
  fireEvent.click(screen.getAllByRole('button', { name: 'Sửa' })[0])
  expect(screen.getByDisplayValue('Gate 2').closest('[hidden]')).toBeNull()
})

async function agree() {
  await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
  fireEvent.click(
    screen.getByRole('checkbox', { name: /Tôi xác nhận mục đích/ }),
  )
}
it('keeps one explicit consent for both documents without extra commitments', async () => {
  const calls = show()
  await next()
  await next()
  await screen.findByRole('button', { name: 'Chính sách xử lý dữ liệu' })
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  expect(
    screen.queryByText(/các cam kết sau|Dữ liệu bàn giao được lưu/),
  ).toBeNull()
  fireEvent.click(screen.getByText('Kiểm tra yêu cầu'))
  await screen.findByText(/Vui lòng đọc và đồng ý/)
  expect(calls).toHaveLength(0)
})

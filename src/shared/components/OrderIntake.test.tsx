import { afterEach, expect, it } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { OrderIntake } from './OrderIntake'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
const row = {
  id: 'o',
  code: 'ORD-TEST',
  scope: 's',
  workflow_version: 0,
  version: 0,
  stage: 'SUBMITTED',
  objects: 1,
}
const ok = (data: unknown) => Response.json({ success: true, data })
it('preserves both service identities when only one survey result is reused', async () => {
  setLanguage('vi')
  const area = JSON.stringify({
    type: 'Polygon',
    coordinates: [
      [
        [106, 10],
        [106.1, 10],
        [106, 10.1],
        [106, 10],
      ],
    ],
  })
  let sent: unknown
  setHttpTransport(async (url, opts) => {
    if (opts?.method === 'POST') {
      sent = JSON.parse(String(opts.body))
      return ok(true)
    }
    return String(url).includes('/feasibility')
      ? ok({
          area,
          targets: [
            {
              object_id: 'house',
              label: 'Nhà',
              boundary: area,
              accessible: true,
              feasible: true,
              conditions: 'Gate',
              responsible: 'Lan',
              cost_impact: '0',
            },
          ],
          services: [
            { object_id: 'house', application_id: 'roof', name_vi: 'Mái' },
            { object_id: 'house', application_id: 'wall', name_vi: 'Tường' },
          ],
          policy: { version: 3, waiver: false, coverage: 100 },
          candidates: [
            {
              application_id: 'roof',
              report_id: 'report',
              covered: area,
              source_conditions: 'Gate',
              exact_area: true,
            },
          ],
          validUntil: '2027-02-02',
          evidence: 'Test',
          surveyEnabled: true,
          assessment: {
            status: 'VALID',
            errors: [],
            warnings: [],
            outside: [],
          },
        })
      : ok({
          actor: 'a',
          admin: false,
          managers: [],
          orders: [{ ...row, manager_id: 'a', stage: 'FEASIBILITY_REVIEW' }],
        })
  })
  render(<OrderIntake />)
  fireEvent.click(await screen.findByText('ORD-TEST'))
  fireEvent.click(await screen.findByText('Kiểm tra khu vực và tính khả thi'))
  fireEvent.change(await screen.findByLabelText('Mái'), {
    target: { value: 'REUSED' },
  })
  expect(screen.queryByText('Miễn khảo sát')).toBeNull()
  fireEvent.change(screen.getByLabelText('Lý do khi thay đổi'), {
    target: { value: 'Cùng điều kiện' },
  })
  fireEvent.click(screen.getByText('Chốt mục tiêu khảo sát'))
  await waitFor(() =>
    expect(sent).toMatchObject({
      policyVersion: 3,
      requestSurvey: true,
      choices: [
        { applicationId: 'roof', decision: 'REUSED', reportId: 'report' },
        { applicationId: 'wall', decision: 'REQUIRED' },
      ],
    }),
  )
})
it('shows both survey services of a single object', async () => {
  setLanguage('vi')
  setHttpTransport(async (url) =>
    String(url).includes('/feasibility/survey')
      ? ok(
          ['Mái', 'Mặt ngoài'].map((name_vi) => ({
            application_id: name_vi,
            name_vi,
            label: 'Nhà A',
            reason: 'Khảo sát lần đầu',
            valid_until: '2027-02-01',
          })),
        )
      : ok({
          actor: 'a',
          admin: false,
          managers: [],
          orders: [{ ...row, manager_id: 'a', stage: 'SURVEY' }],
        }),
  )
  render(<OrderIntake />)
  fireEvent.click(await screen.findByText('ORD-TEST'))
  await screen.findByText('Nhà A · Mái')
  await screen.findByText('Nhà A · Mặt ngoài')
})
it('keeps survey blocked when the flight area is unverified', async () => {
  setLanguage('vi')
  setHttpTransport(async (url) =>
    String(url).includes('/feasibility')
      ? ok({
          area: JSON.stringify({
            type: 'Polygon',
            coordinates: [
              [
                [106, 10],
                [106.1, 10],
                [106, 10.1],
                [106, 10],
              ],
            ],
          }),
          targets: [],
          surveyEnabled: true,
          assessment: {
            status: 'WARNING',
            errors: [],
            warnings: ['UNVERIFIED'],
            outside: [],
          },
        })
      : ok({
          actor: 'a',
          admin: false,
          managers: [],
          orders: [{ ...row, manager_id: 'a', stage: 'FEASIBILITY_REVIEW' }],
        }),
  )
  render(<OrderIntake />)
  fireEvent.click(await screen.findByText('ORD-TEST'))
  fireEvent.click(await screen.findByText('Kiểm tra khu vực và tính khả thi'))
  await screen.findByText('Chưa xác minh được vùng bay.')
  expect(
    screen.getByText('Chuyển sang khảo sát').closest('button')?.disabled,
  ).toBe(true)
})
it('claims once with versions and reloads after conflict', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, options) => {
    if (options?.method === 'POST') {
      sent = JSON.parse(String(options.body))
      return new Response(null, { status: 409 })
    }
    return ok({ actor: 'a', admin: false, managers: [], orders: [row] })
  })
  render(<OrderIntake />)
  fireEvent.click(await screen.findByText('ORD-TEST'))
  fireEvent.click(await screen.findByText('Nhận đơn'))
  await screen.findByText(/Cần tải lại trạng thái/)
  expect(sent).toMatchObject({
    action: 'CLAIM',
    version: 0,
    workflowVersion: 0,
    scope: 's',
  })
})
it('incoming manager only sees handover actions before accepting', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, opts) => {
    if (opts?.method === 'POST') {
      sent = JSON.parse(String(opts.body))
      return ok(true)
    }
    return ok({
      actor: 'b',
      admin: false,
      managers: [],
      orders: [
        {
          ...row,
          manager_id: 'a',
          target_id: 'b',
          transfer: 't',
          stage: 'INITIAL_REVIEW',
        },
      ],
    })
  })
  render(<OrderIntake />)
  fireEvent.click(await screen.findByText('ORD-TEST'))
  expect(screen.queryByText('Xem chi tiết đơn')).toBeNull()
  expect(
    (await screen.findByText('Nhận bàn giao')).closest('button')?.disabled,
  ).toBe(true)
  fireEvent.change(screen.getByLabelText('Căn cứ quyết định'), {
    target: { value: 'OK' },
  })
  fireEvent.click(screen.getByText('Nhận bàn giao'))
  await waitFor(() =>
    expect(sent).toMatchObject({ action: 'ACCEPT', transfer: 't' }),
  )
})

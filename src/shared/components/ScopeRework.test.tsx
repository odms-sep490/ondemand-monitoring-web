import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { ScopeOffers } from './ScopeOffers'
import { OrderSupplements } from './OrderSupplements'
afterEach(() => {
  cleanup()
  resetHttpTransport()
  vi.unstubAllEnvs()
})

it('opens a customer revision instead of confirming a stale scope', async () => {
  setLanguage('vi')
  vi.stubEnv('VITE_ORDER_V2_REWORK_ENABLED', 'true')
  let path = ''
  setHttpTransport(async (url, init) => {
    if (init?.body) path = url
    return Response.json({
      success: true,
      data: init?.body
        ? 'new-draft'
        : {
            id: 'revision',
            canRework: true,
            version: 4,
            number: 1,
            fingerprint: 'scope-hash',
            status: 'OPEN',
            live: true,
            statement: 'Tạo nháp mới',
            changes: [
              {
                field: 'rework',
                label: 'Thay đổi',
                original: 'A',
                proposed: 'B',
                reason: 'Điều chỉnh',
              },
            ],
            drafts: [],
            submitted: [{ field: 'rework', decision: 'ACCEPT', note: '' }],
          },
    })
  })
  render(<ScopeOffers id="o" manager={false} />)
  fireEvent.click(screen.getByText('Phương án phạm vi'))
  fireEvent.click(await screen.findByText('Tạo nháp mới'))
  expect(screen.queryByText('Xác nhận phạm vi')).toBeNull()
  fireEvent.click(screen.getByText('Mở bản nháp cập nhật'))
  expect(
    (await screen.findByText('Tiếp tục với bản nháp')).closest('a')?.href,
  ).toContain('revision=new-draft')
  expect(path.endsWith('/api/order-offers/o/rework')).toBe(true)
})

it('allows the assigned manager to answer a question while a field remains open', async () => {
  setLanguage('vi')
  let action = ''
  setHttpTransport(async (_, init) => {
    if (init?.body) action = JSON.parse(String(init.body)).action
    return Response.json({
      success: true,
      data: {
        scope: 's',
        canIssue: false,
        fields: [
          {
            id: 'a',
            number: 1,
            label: 'Địa chỉ',
            version: action ? 3 : 2,
            type: 'CORRECTION',
            priority: 'REQUIRED',
            question: 'Địa điểm?',
            state: 'OPEN',
            discussion: [
              { version: 2, action: 'HELP', note: 'Ghi gì?' },
              ...(action
                ? [{ version: 3, action, note: 'Ghi địa chỉ đầy đủ' }]
                : []),
            ],
          },
        ],
      },
    })
  })
  render(<OrderSupplements id="o" manager />)
  fireEvent.click(screen.getByText('Phiếu bổ sung'))
  fireEvent.change(await screen.findByLabelText('Địa chỉ'), {
    target: { value: 'Ghi địa chỉ đầy đủ' },
  })
  fireEvent.click(screen.getByText('Trả lời tư vấn'))
  await screen.findByText(/Ghi địa chỉ đầy đủ/)
  expect(action).toBe('ADVISE')
  expect(screen.queryByText('Chấp nhận')).toBeNull()
})

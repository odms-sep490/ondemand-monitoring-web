import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { OfflineConfirmation } from './OfflineConfirmation'

afterEach(() => {
  cleanup()
  resetHttpTransport()
})
const ref = { offer: 'v1', version: 2, fingerprint: 'hash-a' }
const page = {
  ref,
  number: 1,
  changes: [],
  evidence: { round: 'scan-a', file: 'pdf', signedAt: '2026-12-15T08:00:00Z' },
}
it('requires independent inspection and sends rejection for the exact round', async () => {
  setLanguage('vi')
  const refresh = vi.fn()
  const sent: unknown[] = []
  setHttpTransport(async (_, init) => {
    if (init?.body) sent.push(JSON.parse(String(init.body)))
    return Response.json({ success: true, data: init?.body ? false : page })
  })
  render(<OfflineConfirmation id="A" refresh={refresh} />)
  fireEvent.click(screen.getByText('Kiểm tra bản ký trực tiếp'))
  await screen.findByText('hash-a')
  const approve = screen.getByRole('button', {
    name: 'Xác minh và chốt phạm vi',
  }) as HTMLButtonElement
  const reject = screen.getByRole('button', {
    name: 'Từ chối bản ký',
  }) as HTMLButtonElement
  expect(reject.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Kết quả đối chiếu'), {
    target: { value: 'Thiếu chữ ký' },
  })
  expect(approve.disabled).toBe(true)
  fireEvent.click(reject)
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  expect(sent).toEqual([
    {
      round: 'scan-a',
      fingerprint: 'hash-a',
      approved: false,
      reason: 'Thiếu chữ ký',
    },
  ])
})
it('resumes a sealed round without offering self approval or another upload', async () => {
  setLanguage('vi')
  setHttpTransport(async () => Response.json({ success: true, data: page }))
  render(<OfflineConfirmation id="A" proposal={ref} />)
  fireEvent.click(screen.getByText('Gửi bản ký trực tiếp'))
  await screen.findByText(/Đã gửi bản ký/)
  expect(screen.queryByText('Xác minh và chốt phạm vi')).toBeNull()
  expect(document.querySelector('input[type=file]')).toBeNull()
})

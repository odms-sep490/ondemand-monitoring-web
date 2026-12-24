import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiRequest } from '../../api/httpClient'
import { GlobalSearch, HeaderSearch } from './GlobalSearch'
import { destination } from './searchApi'
vi.mock('../../api/httpClient', () => ({ apiRequest: vi.fn() }))
const auth = vi.hoisted(() => ({
  user: { role: 'STAFF', id: '1' },
  sessionKey: 'a',
}))
vi.mock('../../../features/auth/hooks/useAuthSession', () => ({
  useAuthSession: () => auth,
}))
const api = vi.mocked(apiRequest)
const data = {
  groups: [{ type: 'MISSION', items: [{ id: '1', title: 'MS-1' }] }],
}
async function tick(ms = 300) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
beforeEach(() => {
  vi.useFakeTimers()
  api.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllEnvs()
})
it('waits for IME, debounces and ignores an aborted response', async () => {
  let finish!: (value: unknown) => void
  api
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    .mockResolvedValueOnce(data)
  render(<GlobalSearch role="STAFF" />)
  const input = screen.getByRole('combobox')
  fireEvent.compositionStart(input)
  fireEvent.change(input, { target: { value: 'duong' } })
  await tick()
  fireEvent.compositionEnd(input)
  await tick(299)
  expect(api).not.toHaveBeenCalled()
  await tick(1)
  fireEvent.change(input, { target: { value: 'MS' } })
  expect(api.mock.calls[0][1]?.signal?.aborted).toBe(true)
  await tick()
  await act(async () => finish({ groups: [] }))
  expect(screen.getByRole('option').textContent).toContain('MS-1')
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(screen.queryByRole('option')).toBeNull()
})
it('does not retain results on account change and falls back when disabled', async () => {
  vi.stubEnv('VITE_GLOBAL_SEARCH', 'true')
  api
    .mockResolvedValueOnce(true)
    .mockResolvedValueOnce(data)
    .mockResolvedValueOnce(false)
  const view = render(<HeaderSearch>Fallback</HeaderSearch>)
  await tick(0)
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'MS' } })
  await tick()
  expect(screen.getByRole('option')).toBeTruthy()
  auth.sessionKey = 'b'
  view.rerender(<HeaderSearch>Fallback</HeaderSearch>)
  await tick()
  expect(screen.queryByRole('option')).toBeNull()
  expect(screen.getByText('Fallback')).toBeTruthy()
})
it('does not call the server if the FE flag is off', async () => {
  vi.stubEnv('VITE_GLOBAL_SEARCH', 'false')
  render(<HeaderSearch>Fallback</HeaderSearch>)
  await tick()
  expect(api).not.toHaveBeenCalled()
})
it('handles rate limiting and retry', async () => {
  api.mockRejectedValueOnce({ status: 429 }).mockResolvedValueOnce(data)
  render(<GlobalSearch role="STAFF" />)
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'MS' } })
  await tick()
  const status = screen.getByRole('status')
  expect(status.textContent).toMatch(/quá nhanh|Please wait/)
  fireEvent.click(status.querySelector('button')!)
  await tick()
  expect(screen.getByRole('option')).toBeTruthy()
})
it('restricts destinations to the current portal', () => {
  const item = { id: '123', title: 'MS-1' }
  expect(destination('ADMIN', 'SERVICE', item)).toContain(
    '/services/123/checklists',
  )
  expect(destination('STAFF', 'SERVICE', item)).toBeUndefined()
  expect(destination('STAFF', 'ACCOUNT', item)).toBeUndefined()
  expect(destination('CUSTOMER', 'MISSION', item)).toBeUndefined()
  expect(
    destination('CUSTOMER', 'MISSION', { ...item, orderId: '456' }),
  ).toContain('/orders/456/missions/123/report')
})

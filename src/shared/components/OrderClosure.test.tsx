import { it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { setLanguage } from '../i18n'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { OrderClosure } from './OrderClosure'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('requires coordination after departure and does not immediately cancel the order', async () => {
  setLanguage('vi')
  let sent = 0
  setHttpTransport(async (_, init) => {
    if (init?.method === 'POST') sent++
    return Response.json({
      success: true,
      data: {
        scope: 's',
        version: 2,
        allowed: true,
        departed: true,
        stop: sent ? 'Lý do' : null,
      },
    })
  })
  render(<OrderClosure id="order" customer />)
  fireEvent.click(screen.getByText('Hủy, từ chối và đặt lại'))
  const button = await screen.findByRole('button', { name: 'Yêu cầu dừng' })
  fireEvent.click(button)
  expect(sent).toBe(0)
  fireEvent.change(screen.getByLabelText(/Lý do dừng khảo sát/), {
    target: { value: 'Lý do' },
  })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(button)
  expect(
    await screen.findByText('Đang chờ xác nhận dừng khảo sát.'),
  ).toBeTruthy()
  expect(screen.queryByText('Hủy đơn')).toBeNull()
  expect(sent).toBe(1)
})

it('keeps the order without submitting and resets consent on reopening', async () => {
  setLanguage('vi')
  let sent = 0
  setHttpTransport(async (_, init) => {
    if (init?.method === 'POST') sent++
    return Response.json({
      success: true,
      data: { scope: 's', version: 3, allowed: true, visit: true },
    })
  })
  render(<OrderClosure id="one" orderCode="ORD-123" customer label="Hủy đơn" />)
  const open = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Hủy đơn' }))
  open()
  expect(await screen.findByText('ORD-123')).toBeTruthy()
  expect(screen.getByText(/Lịch khảo sát của đơn/)).toBeTruthy()
  const submit = screen.getByRole('button', { name: 'Hủy đơn hàng' })
  fireEvent.click(screen.getByRole('checkbox'))
  expect(submit).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Lý do hủy đơn/), {
    target: { value: 'Đổi lịch' },
  })
  expect(submit).toBeEnabled()
  fireEvent.click(screen.getByText('Giữ đơn'))
  open()
  expect(await screen.findByRole('checkbox')).not.toBeChecked()
  expect(screen.getByLabelText(/Lý do hủy đơn/)).toHaveValue('')
  expect(sent).toBe(0)
})

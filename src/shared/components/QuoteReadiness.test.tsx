import { afterEach, it, expect, vi } from 'vitest'
import {
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { QuoteReadiness } from './QuoteReadiness'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
const ready = {
  images: 39,
  videos: 2,
  seconds: 90,
  work: 13,
  token: 'version',
  blocked: [],
}
it('does not show commit controls for an outstanding survey', async () => {
  setLanguage('vi')
  setHttpTransport(async () =>
    Response.json({ success: true, data: { ...ready, blocked: ['SURVEY'] } }),
  )
  render(<QuoteReadiness id="o" refresh={() => {}} />)
  fireEvent.click(screen.getByText('Kiểm tra trước báo giá'))
  await screen.findByText('Kết quả khảo sát')
  expect(screen.queryByRole('checkbox')).toBeNull()
})
it('posts the displayed version only after manager confirmation', async () => {
  setLanguage('vi')
  const refresh = vi.fn()
  let body: unknown
  setHttpTransport(async (_, init) => {
    if (init?.body) body = JSON.parse(String(init.body))
    return Response.json({
      success: true,
      data: body ? { ...ready, receipt: 'receipt', token: null } : ready,
    })
  })
  render(<QuoteReadiness id="o" refresh={refresh} />)
  fireEvent.click(screen.getByText('Kiểm tra trước báo giá'))
  const box = await screen.findByRole('checkbox')
  const button = screen.getByRole('button', { name: 'Chốt phạm vi để báo giá' })
  expect(button.hasAttribute('disabled')).toBe(true)
  fireEvent.click(box)
  fireEvent.click(button)
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  expect(body).toMatchObject({ token: 'version', confirmed: true })
  expect(screen.queryByRole('checkbox')).toBeNull()
})

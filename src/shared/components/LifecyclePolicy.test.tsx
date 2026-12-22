import { afterEach, expect, it } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { LifecyclePolicy } from './LifecyclePolicy'

afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('requires a fresh preview before saving an administrator policy', async () => {
  setLanguage('vi')
  const paths: string[] = []
  setHttpTransport(async (url) => {
    paths.push(url)
    return Response.json({
      success: true,
      data: {
        revision: 1,
        orders: 2,
        files: 3,
        token: 'proof',
        closureAvailable: true,
        cleanupAvailable: true,
        current: { retention: false, autoClosure: false, graceDays: 14 },
      },
    })
  })
  render(<LifecyclePolicy />)
  fireEvent.click(screen.getByText('Chính sách xử lý quá hạn'))
  fireEvent.click(await screen.findByText('Xem trước tác động'))
  await screen.findByText('Lưu chính sách')
  fireEvent.click(screen.getByText(/Dọn lượt tải/))
  expect(screen.queryByText('Lưu chính sách')).toBeNull()
  fireEvent.click(screen.getByText('Xem trước tác động'))
  fireEvent.change(await screen.findByPlaceholderText('Lý do thay đổi'), {
    target: { value: 'Kiểm thử' },
  })
  fireEvent.click(screen.getByText('Tôi đã kiểm tra tác động và lịch chạy.'))
  fireEvent.click(screen.getByText('Lưu chính sách'))
  await screen.findByText('Đã lưu chính sách. Chưa chạy tác vụ.')
  expect(paths.filter((path) => path.endsWith('/approve'))).toHaveLength(1)
})

import { afterEach, it, expect } from 'vitest'
import {
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { ExpiryPreview, WorkflowProgress } from './WorkflowProgress'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('shows waived surveys and marks only the displayed ids on request', async () => {
  setLanguage('vi')
  const posts: string[] = []
  setHttpTransport(async (_, init) => {
    if (init?.body) posts.push(String(init.body))
    return Response.json({
      success: true,
      data: init?.body
        ? 1
        : {
            version: 4,
            step: 3,
            survey: 'WAIVED',
            unread: posts.length ? [] : ['d'],
          },
    })
  })
  render(<WorkflowProgress id="o" version={4} />)
  await screen.findByText('Miễn khảo sát')
  expect(posts).toHaveLength(0)
  fireEvent.click(screen.getByText(/Đánh dấu đã đọc/))
  await waitFor(() => expect(posts).toEqual(['["d"]']))
})
it('uses a read-only preview for incomplete files', async () => {
  setLanguage('vi')
  const calls: string[] = []
  setHttpTransport(async (_, init) => {
    calls.push(init?.method ?? 'GET')
    return Response.json({ success: true, data: [{ files: 1 }, { files: 3 }] })
  })
  render(<ExpiryPreview />)
  fireEvent.click(screen.getByText('Xem lượt tải lên hết hạn'))
  await screen.findByText(/4 tệp chưa hoàn tất/)
  expect(calls).toEqual(['GET'])
})

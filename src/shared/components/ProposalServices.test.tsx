import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { ProposalServices } from './ProposalServices'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('requires another preview after editing the selection and keeps shared tasks', async () => {
  const apply = vi.fn()
  setHttpTransport(async (_, init) => {
    const { body } = JSON.parse(String(init?.body))
    return Response.json({
      success: true,
      data: {
        applications: [
          { id: 'a', title: 'A', object: 'o', label: 'Tòa nhà' },
          { id: 'b', title: 'B', object: 'o', label: 'Tòa nhà' },
        ],
        options: {},
        calculation: {
          before: { images: 2, videos: 0, seconds: 0 },
          after: { images: 2, videos: 0, seconds: 0 },
          blockers: [],
          consultation: 0,
          proposed: [],
        },
        tasks: [
          {
            object: 'o',
            item: 't',
            content: 'Mặt ngoài',
            images: 2,
            videos: 0,
            seconds: 0,
            points: 1,
            sources: ['a', 'b'],
            remaining: 2 - body.choices.length,
          },
        ],
      },
    })
  })
  render(
    <ProposalServices
      path="/test"
      scope="s"
      draft={null}
      version={0}
      body={{}}
      i={0}
      apply={apply}
      disabled={false}
    />,
  )
  fireEvent.click(screen.getByText(/Dịch vụ và bàn giao/))
  fireEvent.change(await screen.findByLabelText('A'), {
    target: { value: 'REMOVE' },
  })
  fireEvent.change(screen.getByPlaceholderText('Giải trình thay đổi'), {
    target: { value: 'Không còn nhu cầu' },
  })
  fireEvent.click(screen.getByText('Áp dụng vào nháp'))
  expect(apply).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Xem trước cả nhóm'))
  expect(await screen.findByText('Nguồn còn lại 1/2')).toBeTruthy()
  expect(screen.getByText('Ảnh · 2 → 2')).toBeTruthy()
  fireEvent.click(screen.getByText('Áp dụng vào nháp'))
  expect(apply).toHaveBeenCalledWith([
    { application: 'a', action: 'REMOVE', reason: 'Không còn nhu cầu' },
  ])
})

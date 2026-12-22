import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { SupplementMerge } from './SupplementMerge'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('shows three values without silently resolving a conflict', async () => {
  const resolve = vi.fn()
  setHttpTransport(async () =>
    Response.json({
      success: true,
      data: [
        {
          field: 'a',
          label: 'Khu vực',
          base: 'B',
          customer: 'C',
          manager: 'M',
          conflict: true,
        },
      ],
    }),
  )
  render(
    <SupplementMerge
      path="/test"
      i={0}
      disabled={false}
      resolve={resolve}
      scope="s"
    />,
  )
  fireEvent.click(screen.getByText('Đối chiếu phản hồi đã duyệt'))
  expect(await screen.findByText('Xung đột')).toBeTruthy()
  fireEvent.click(screen.getByText('Ghi vào nháp'))
  expect(resolve).not.toHaveBeenCalled()
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'CUSTOMER' },
  })
  fireEvent.change(screen.getByPlaceholderText('Lý do'), {
    target: { value: 'Survey' },
  })
  fireEvent.click(screen.getByText('Ghi vào nháp'))
  expect(resolve).toHaveBeenCalledWith(
    expect.objectContaining({ decision: 'CUSTOMER', field: 'a' }),
  )
})

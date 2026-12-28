import { afterEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import PendingRevision from './PendingRevision'
import { orderCapabilities } from '../../../../../shared/api/orderWorkflowApi'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { forgetOrder } from '../objects/orderSession'

vi.mock('../../../../../shared/api/orderWorkflowApi', () => ({
  orderCapabilities: vi.fn(),
}))
vi.mock('../../../../../shared/api/httpClient', () => ({
  apiRequest: vi.fn(),
}))
vi.mock('./ChecklistWorkspace', () => ({
  ChecklistWorkspace: ({ launch }: { launch: { id: string } }) => (
    <div data-testid="workspace" data-draft={launch.id} />
  ),
}))
vi.mock('../objects/orderSession', () => ({
  forgetOrder: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

it('discards pending revision edits on backend and session cache when cancelling', async () => {
  vi.mocked(orderCapabilities).mockResolvedValue({
    contractVersion: 1,
    workflowRead: true,
    submit: true,
  })
  vi.mocked(apiRequest)
    .mockResolvedValueOnce({ id: 'draft-123', version: 4 })
    .mockResolvedValueOnce({ id: 'draft-123', version: 5 })

  render(
    <PendingRevision
      code="ORD-1"
      order="order-1"
      version={2}
      tr={(viText) => viText}
    />,
  )

  fireEvent.click(await screen.findByRole('button', { name: /Chỉnh sửa đơn/ }))
  expect(await screen.findByTestId('workspace')).toHaveAttribute(
    'data-draft',
    'draft-123',
  )

  fireEvent.click(screen.getByRole('button', { name: /Hủy chỉnh sửa/ }))
  expect(
    await screen.findByText(/Mọi thay đổi trong phiên chỉnh sửa này sẽ bị hủy bỏ/),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Thoát chỉnh sửa/ }))

  await waitFor(() =>
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/orders/order-1/pending-revision?version=2',
      expect.objectContaining({ method: 'DELETE' }),
    ),
  )
  expect(forgetOrder).toHaveBeenCalledWith('draft-123')
  await waitFor(() => expect(screen.queryByTestId('workspace')).toBeNull())
})

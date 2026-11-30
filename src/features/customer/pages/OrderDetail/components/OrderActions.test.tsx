import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { OrderDetailView } from '../../../lib/orders/types'
import { OrderActions } from './OrderActions'

vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))
beforeEach(() => vi.mocked(apiRequest).mockReset())

it('lets the customer confirm cancellation instead of accepting the requested checklist correction', async () => {
  vi.mocked(apiRequest).mockResolvedValue(undefined)
  const updated = vi.fn()
  const order = {
    id: 'order-1',
    title: 'Roof inspection',
    status: 'NEEDS_INFO',
    requestedUpdateScope: 'CHECKLIST',
  } as OrderDetailView
  render(<OrderActions order={order} onUpdated={updated} />)
  fireEvent.click(screen.getByRole('button', { name: 'Huỷ đơn hàng' }))
  fireEvent.click(
    screen.getAllByRole('button', { name: 'Huỷ đơn hàng' }).at(-1)!,
  )
  await waitFor(() =>
    expect(apiRequest).toHaveBeenCalledWith('/api/orders/order-1/cancel', {
      method: 'POST',
    }),
  )
  await waitFor(() => expect(updated).toHaveBeenCalledOnce())
})

it('does not offer cancellation while the manager is reviewing', () => {
  render(
    <OrderActions
      order={{ id: 'order-1', status: 'UNDER_REVIEW' } as OrderDetailView}
    />,
  )
  expect(
    screen.queryByRole('button', { name: 'Huỷ đơn hàng' }),
  ).not.toBeInTheDocument()
})

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'

import { resetMockDb } from '../../../../../mocks/db'
import '../../../../../mocks/index'
import { setLanguage } from '../../../../../shared/i18n'
import { customerApi } from '../../../api/customerApi'
import { customerMissionHistoryApi } from '../../../api/customerMissionHistoryApi'
import { DashboardPage } from '../DashboardPage'

beforeEach(() => resetMockDb())
afterEach(() => {
  resetMockDb()
  vi.restoreAllMocks()
})

describe('Legacy DashboardPage opens Orders', () => {
  it('renders the Vietnamese title', async () => {
    render(<DashboardPage />)
    expect(await screen.findByText('Đơn của tôi')).toBeInTheDocument()
  })

  it('renders the English title when language is switched', async () => {
    render(<DashboardPage />)
    await screen.findByText('Đơn của tôi')
    act(() => setLanguage('en'))
    expect(await screen.findByText('My orders')).toBeInTheDocument()
  })

  it('loads the logged-in customer orders from /api/orders/mine', async () => {
    const list = vi.spyOn(customerApi, 'listMyOrders')
    render(<DashboardPage />)
    const table = await screen.findByRole('table')
    expect(list).toHaveBeenCalled()
    expect(within(table).getAllByRole('row').slice(1)).toHaveLength(9)
  })

  it('links directly to the order details from the legacy route', async () => {
    render(<DashboardPage />)
    const table = await screen.findByRole('table')
    const links = within(table).getAllByRole('link', { name: 'Xem chi tiết' })
    expect(links).toHaveLength(9)
    expect(new Set(links.map(link => link.getAttribute('href'))).size).toBe(9)
    for (const link of links) expect(link.getAttribute('href')).toMatch(/^#portal\/customer\/orders\/[^/]+$/)
  })

  it('does not show or load mission history on the customer dashboard', async () => {
    const listMissions = vi.spyOn(customerMissionHistoryApi, 'list')
    render(<DashboardPage />)
    await screen.findByRole('table')
    expect(screen.queryByText('Nhiệm vụ gần đây')).not.toBeInTheDocument()
    expect(listMissions).not.toHaveBeenCalled()
  })

  it('shows the empty state when there are no orders', async () => {
    vi.spyOn(customerApi, 'listMyOrders').mockResolvedValue([])
    render(<DashboardPage />)
    expect(await screen.findByText('Chưa có đơn hàng')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows an order error with retry and recovers', async () => {
    vi.spyOn(customerApi, 'listMyOrders').mockRejectedValueOnce(new Error('boom'))
    render(<DashboardPage />)
    expect(await screen.findByText('Không tải được danh sách đơn')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })

})

import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { maintenanceTicketApi } from '../../../api/maintenanceTicketApi'

import { setLanguage } from '../../../../../shared/i18n'
import { MaintenancePage } from '../MaintenancePage'

// Deliberately does NOT import '../../../../../mocks/index': the registered
// /api/maintenance-tickets mock handler returns the manager-side
// `{ items, total }` shape, which this operator screen's
// `allTickets.filter(...)` (assuming a bare array) cannot handle — a
// pre-existing, out-of-scope data-shape mismatch, reported separately.
// Leaving the request unmocked makes it fail safely instead, so the header
// chrome (unconditionally rendered) can still be exercised bilingually.
describe('OperatorMaintenanceScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setLanguage('vi')
  })

  it('updates an unassigned ticket with notes and drone status without a manager handover', async () => {
    const ticket = {
      id: 'ticket',
      ticketCode: 'MNT-1',
      issueType: 'POSTFLIGHT_DAMAGE',
      severity: 'HIGH',
      status: 'OPEN' as const,
      openedAt: '2026-11-29T08:00:00Z',
    }
    vi.spyOn(maintenanceTicketApi, 'listTickets').mockResolvedValue([ticket])
    const resolve = vi
      .spyOn(maintenanceTicketApi, 'resolveTicket')
      .mockResolvedValue({ ...ticket, status: 'RESOLVED' })
    render(<MaintenancePage />)
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Cập nhật & Khôi phục thiết bị',
      }),
    )
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Đã thay cánh quạt và kiểm tra lại.' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Xác nhận khôi phục thiết bị' }),
    )
    await waitFor(() =>
      expect(resolve).toHaveBeenCalledWith('ticket', {
        resolutionNotes: 'Đã thay cánh quạt và kiểm tra lại.',
        newDeviceStatus: 'AVAILABLE',
      }),
    )
  })
  it('renders vietnamese chrome text', async () => {
    render(<MaintenancePage />)
    expect(await screen.findByText('Bảo trì & Khôi phục thiết bị')).toBeTruthy()
    expect(screen.getByText(/Đã gán cho tôi/)).toBeTruthy()
  })

  it('renders english chrome text when language is switched', async () => {
    render(<MaintenancePage />)
    await screen.findByText('Bảo trì & Khôi phục thiết bị')
    act(() => setLanguage('en'))
    expect(
      await screen.findByText('Maintenance & device recovery'),
    ).toBeTruthy()
    expect(screen.getByText(/Assigned to me/)).toBeTruthy()
  })
})

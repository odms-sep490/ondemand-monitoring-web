import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { adminApi } from '../../../api/adminApi'
import type { AuditLogPage as AuditPage } from '../../../types/auditLog'
import { AuditLogPage } from '../AuditLogPage'

const page: AuditPage = {
  total: 1,
  page: 1,
  limit: 10,
  items: [
    {
      id: 'a1',
      createdAt: '2026-12-20T03:00:00Z',
      actorId: 'u1',
      actorName: 'Lan Tran',
      actorRole: 'MANAGER',
      action: 'UPDATE',
      entityType: 'ORDER',
      entityId: 'ORD-1',
      ip: '10.0.0.1',
      userAgent: 'test',
      before: null,
      after: null,
      outcome: 'FAILURE',
      errorCode: 'ORDER_LOCKED',
    },
  ],
}

afterEach(() => vi.restoreAllMocks())

describe('AuditLogPage filters, outcome and export', () => {
  it('sends the new filters and shows role, outcome and error code', async () => {
    const list = vi.spyOn(adminApi, 'listAuditLog').mockResolvedValue(page)
    render(<AuditLogPage />)
    expect(await screen.findByText('Thất bại')).toBeTruthy()
    expect(screen.getByText('· MANAGER')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Tìm trong nhật ký'), { target: { value: ' locked ' } })
    fireEvent.change(screen.getByLabelText('Lọc theo mã thực thể'), { target: { value: 'ORD-1' } })
    fireEvent.change(screen.getByLabelText('Lọc theo vai trò'), { target: { value: 'MANAGER' } })
    fireEvent.change(screen.getByLabelText('Lọc theo kết quả'), { target: { value: 'FAILURE' } })
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'locked', entityId: 'ORD-1', actorRole: 'MANAGER', outcome: 'FAILURE', page: 1 }),
        expect.anything(),
      ),
    )

    fireEvent.click(screen.getAllByLabelText(/^Xem diff /)[0])
    expect(screen.getByText('ORDER_LOCKED')).toBeTruthy()
  })

  it('exports the filtered log as CSV', async () => {
    vi.spyOn(adminApi, 'listAuditLog').mockResolvedValue(page)
    const exportLog = vi.spyOn(adminApi, 'exportAuditLog').mockResolvedValue(new Blob(['a,b']))
    const createUrl = vi.fn(() => 'blob:x')
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() })
    render(<AuditLogPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xuất CSV' }))
    await waitFor(() => expect(exportLog).toHaveBeenCalled())
    expect(createUrl).toHaveBeenCalled()
  })
})

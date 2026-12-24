import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShotChecklist } from '../ShotChecklist'
import type { ShotList } from '../types'

function list(status: 'PENDING' | 'CAPTURED', mediaIds: string[] = []): ShotList {
  return {
    shots: [
      { shotId: 's1', itemId: 'i1', itemName: 'Mái nhà A', kind: 'PHOTO', description: 'Cận cảnh góc mái phía đông', status, mediaIds },
      { shotId: 's2', itemId: 'i1', itemName: 'Mái nhà A', kind: 'CLIP', description: 'Quay vòng quanh mái', seconds: 30, status: 'PENDING', mediaIds: [] },
    ],
    progress: { total: 2, pending: status === 'PENDING' ? 2 : 1, captured: status === 'CAPTURED' ? 1 : 0, approved: 0, rejected: 0 },
  }
}

describe('ShotChecklist', () => {
  it('shows each described shot with its status and the capture progress', async () => {
    render(<ShotChecklist load={async () => list('PENDING')} />)
    expect(await screen.findByText('Đã chụp 0/2')).toBeTruthy()
    expect(screen.getByText('Cận cảnh góc mái phía đông')).toBeTruthy()
    expect(screen.getByText('Clip · 30 giây')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('lets the crew attach an uploaded file to a shot and unlink it', async () => {
    const onAttach = vi
      .fn()
      .mockResolvedValueOnce(list('CAPTURED', ['m1']))
      .mockResolvedValueOnce(list('PENDING'))
    render(
      <ShotChecklist
        load={async () => list('PENDING')}
        mediaOptions={[{ id: 'm1', label: 'DJI_0001.JPG' }]}
        onAttach={onAttach}
      />,
    )
    fireEvent.change(await screen.findByLabelText('Gắn tệp cho: Cận cảnh góc mái phía đông'), {
      target: { value: 'm1' },
    })
    await waitFor(() => expect(onAttach).toHaveBeenCalledWith('m1', 's1'))
    expect(await screen.findByText('Đã chụp 1/2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ gắn DJI_0001.JPG' }))
    await waitFor(() => expect(onAttach).toHaveBeenLastCalledWith('m1', null))
  })

  it('renders nothing when the order has no described shots', async () => {
    const { container } = render(
      <ShotChecklist load={async () => ({ shots: [], progress: { total: 0, pending: 0, captured: 0, approved: 0, rejected: 0 } })} />,
    )
    await waitFor(() => expect(container.innerHTML).toBe(''))
  })
})

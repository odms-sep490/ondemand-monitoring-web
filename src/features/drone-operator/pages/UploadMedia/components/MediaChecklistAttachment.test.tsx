import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MissionChecklistExecution } from '../../../../mission/types/checklistExecution'
import { MediaChecklistAttachment } from './MediaChecklistAttachment'

const rows = [
  {
    id: 'a',
    content: 'Ghi nhận toàn cảnh khu vực',
    description: 'Chụp từ trên cao',
    eligibleEvidenceCount: 0,
    minimumEvidenceCount: 2,
  },
  {
    id: 'b',
    content: 'Kiểm tra mái công trình',
    eligibleEvidenceCount: 1,
    minimumEvidenceCount: 1,
  },
] as MissionChecklistExecution[]

afterEach(() => vi.restoreAllMocks())

describe('Media checklist attachment picker', () => {
  it('replaces the selected destination across searches and attaches once', async () => {
    const save = vi.fn().mockResolvedValue(true)
    render(
      <MediaChecklistAttachment
        fileName="inspection.jpg"
        mediaId="media"
        executions={rows}
        selectedIds={[]}
        disabled={false}
        onSave={save}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gắn vào hạng mục' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(
      within(dialog).getByRole('checkbox', { name: /Ghi nhận toàn cảnh/ }),
    )
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'mái' },
    })
    fireEvent.click(
      within(dialog).getByRole('checkbox', { name: /Kiểm tra mái/ }),
    )
    expect(save).not.toHaveBeenCalled()
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Gắn vào 1 mục' }),
    )
    await waitFor(() =>
      expect(save).toHaveBeenCalledExactlyOnceWith(['b']),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Đã gắn bằng chứng vào hạng mục.',
    )
  })

  it('cancels without applying changes to the parent selection', async () => {
    const save = vi.fn()
    render(
      <MediaChecklistAttachment
        fileName="inspection.jpg"
        executions={rows}
        selectedIds={['a']}
        disabled={false}
        onSave={save}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Chọn hạng mục' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(
      within(dialog).getByRole('checkbox', { name: /Kiểm tra mái/ }),
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    expect(save).not.toHaveBeenCalled()
  })

  it('preserves the destination after a failed attachment', async () => {
    const save = vi.fn().mockResolvedValue(false)
    render(
      <MediaChecklistAttachment
        fileName="inspection.jpg"
        mediaId="media"
        executions={rows}
        selectedIds={[]}
        disabled={false}
        onSave={save}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gắn vào hạng mục' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(
      within(dialog).getByRole('checkbox', { name: /Kiểm tra mái/ }),
    )
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Gắn vào 1 mục' }),
    )
    expect(
      await within(dialog).findByText(
        'Chưa gắn được bằng chứng. Lựa chọn của bạn được giữ lại; hãy thử lại.',
      ),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('checkbox', { name: /Kiểm tra mái/ }),
    ).toBeChecked()
    expect(save).toHaveBeenCalledWith(['b'])
  })
  it('disables destinations with an incompatible evidence type', async () => {
    const save = vi.fn().mockResolvedValue(true)
    render(
      <MediaChecklistAttachment
        fileName="photo.jpg"
        mediaId="m"
        mediaType="IMAGE"
        executions={[
          { ...rows[0], requiredEvidenceType: 'IMAGE' },
          { ...rows[1], requiredEvidenceType: 'VIDEO' },
        ]}
        selectedIds={[]}
        disabled={false}
        onSave={save}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gắn vào hạng mục' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('checkbox', { name: /Kiểm tra mái/ }),
    ).toBeDisabled()
    fireEvent.click(
      within(dialog).getByRole('checkbox', { name: /Ghi nhận toàn cảnh/ }),
    )
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Gắn vào 1 mục' }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledExactlyOnceWith(['a']))
  })
  it('requires confirmation and removes only the selected attachment', async () => {
    const detach = vi.fn().mockResolvedValue(undefined)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(
      <MediaChecklistAttachment
        fileName="photo.jpg"
        mediaId="m"
        executions={[
          {
            ...rows[0],
            evidence: [
              { mediaId: 'm' },
            ] as MissionChecklistExecution['evidence'],
          },
        ]}
        selectedIds={[]}
        disabled={false}
        onSave={vi.fn()}
        onDetach={detach}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khỏi mục này' }))
    expect(detach).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khỏi mục này' }))
    await waitFor(() => expect(detach).toHaveBeenCalledExactlyOnceWith('a'))
  })
  it('disables PENDING items with Chưa bắt đầu tag when requireStarted is enabled', async () => {
    render(
      <MediaChecklistAttachment
        fileName="photo.jpg"
        mediaId="m"
        requireStarted
        executions={[
          { ...rows[0], executionStatus: 'PENDING', evidencePolicyVersion: 3 },
          { ...rows[1], executionStatus: 'IN_PROGRESS', evidencePolicyVersion: 3 },
        ]}
        selectedIds={[]}
        disabled={false}
        onSave={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gắn vào hạng mục' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Chưa bắt đầu')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('checkbox', { name: /Ghi nhận toàn cảnh/ }),
    ).toBeDisabled()
    expect(
      within(dialog).getByRole('checkbox', { name: /Kiểm tra mái/ }),
    ).toBeEnabled()
  })
})

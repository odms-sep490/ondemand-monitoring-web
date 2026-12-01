import * as http from '../../../shared/api/httpClient'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
  act,
} from '@testing-library/react'
import { ChecklistEvidencePanel } from './ChecklistEvidencePanel'
import { MonitoringChecklistSection } from './MonitoringChecklistSection'
import { checklistEvidenceApi } from '../api/checklistEvidenceApi'
import type {
  EvidenceCandidate,
  MissionChecklistEvidence,
  MissionChecklistExecution,
} from '../types/checklistExecution'
const link: MissionChecklistEvidence = {
  evidenceId: 'link',
  mediaId: 'backend-media',
  executionId: 'e',
  attachedBy: 'inspector',
  attachedAt: '2026-10-05T00:00:00Z',
  note: null,
  version: 0,
  mediaType: 'IMAGE',
  contentType: 'image/jpeg',
  fileName: 'capture.jpg',
  mediaStatus: 'PENDING_MANAGER_APPROVAL',
  sourceType: 'DRONE_CAMERA',
  capturedAt: '2026-10-05T00:00:00Z',
  sourceCapturedAt: null,
  validatedAt: '2026-10-05T00:00:00Z',
  eligibleForOperationalReadiness: true,
  eligibleForFinalApproval: false,
  ineligibilityReason: null,
  previewUrl: 'https://example.test/image',
  urlExpiresAt: '2026-10-05T00:15:00Z',
}
const item: MissionChecklistExecution = {
  id: 'e',
  orderChecklistItemId: 'snapshot',
  content: 'Historical fence',
  displayOrder: 0,
  sourceType: 'CUSTOMER_CUSTOM',
  executionStatus: 'COMPLETED',
  assessmentStatus: 'NOT_ASSESSED',
  observation: null,
  unableToVerifyReason: null,
  startedAt: null,
  completedAt: null,
  lastModifiedBy: null,
  createdAt: '2026-10-05T00:00:00Z',
  updatedAt: null,
  version: 4,
  evidencePolicyVersion: 1,
  minimumEvidenceCount: 1,
  eligibleEvidenceCount: 1,
  evidenceReady: true,
  evidence: [link],
}
const candidate: EvidenceCandidate = {
  mediaId: 'backend-media',
  fileName: 'capture.jpg',
  mediaType: 'IMAGE',
  contentType: 'image/jpeg',
  status: 'PENDING_MANAGER_APPROVAL',
  sourceType: 'DRONE_CAMERA',
  capturedAt: link.capturedAt,
  validatedAt: link.validatedAt,
  attachable: true,
  eligibleForOperationalReadiness: true,
  eligibleForFinalApproval: false,
  ineligibilityReason: null,
  previewUrl: link.previewUrl,
  urlExpiresAt: link.urlExpiresAt,
  alreadyAttachedExecutionIds: [],
}
const props = {
  missionId: 'm',
  item,
  canAttach: true,
  canDetach: true,
  refresh: vi.fn(),
}
afterEach(() => vi.restoreAllMocks())
describe('Checklist evidence', () => {
  it.each([false, true])('keeps the attachment control mounted while monitoring refreshes (compact=%s)', (compact) => {
    const common = {
      missionId: 'm', data: { missionId: 'm', legacySnapshot: false, readyForSubmission: false, executions: [item] },
      loading: false, canAttach: true, canExecute: true, hideAssessment: true, hideWorkflowPanels: true,
      resultStatus: 'DRAFT' as const, refresh: vi.fn(), compact,
    }
    const view = render(<MonitoringChecklistSection {...common} />)
    fireEvent.click(view.container.querySelector('.mc-row')!)
    const add = screen.getByRole('button', { name: compact ? 'Thêm ảnh/video' : 'Thêm bằng chứng từ ảnh/video Nhiệm vụ' })
    view.rerender(<MonitoringChecklistSection {...common} loading />)
    expect(add).toBeInTheDocument()
    expect(add).toBeDisabled()
    view.rerender(<MonitoringChecklistSection {...common} error={new Error('offline')} />)
    expect(add).toBeInTheDocument()
    expect(add).toBeDisabled()
    view.rerender(<MonitoringChecklistSection {...common} />)
    expect(add).toBeEnabled()
    view.rerender(<MonitoringChecklistSection {...common} canAttach={false} />)
    expect(add).not.toBeInTheDocument()
  })

  it.each([true, false])('moves an attached file with both displayed versions (compact=%s)', async compact => {
    const target = { ...item, id: 'target', content: 'North fence', evidence: [], version: 8 }
    const transfer = vi.spyOn(checklistEvidenceApi, 'transfer').mockRejectedValueOnce(new Error('conflict')).mockResolvedValue(undefined)
    const forget = vi.fn()
    const refresh = vi.fn()
    const common = { ...props, compact, selectionRows: [item, target], attachCandidates: vi.fn(), evidenceDetached: forget, refresh }
    const view = render(<ChecklistEvidencePanel {...common} canDetach={false} />)
    expect(screen.queryByRole('button', { name: 'Chuyển bằng chứng' })).toBeNull()
    view.rerender(<ChecklistEvidencePanel {...common} />)
    expect(document.querySelector('.ce-transfer')).toBeNull()
    fireEvent.click(screen.getByLabelText('Thêm thao tác'))
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển bằng chứng' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('capture.jpg')
    fireEvent.change(screen.getByLabelText('Chọn mục nhận bằng chứng'), { target: { value: 'target' } })
    expect(screen.getByText(/Sau khi chuyển, bằng chứng còn lại/)).toHaveTextContent('0/1')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chuyển bằng chứng' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chuyển bằng chứng thất bại')
    expect(forget).not.toHaveBeenCalled()
    view.rerender(<ChecklistEvidencePanel {...common} selectionRows={[item, { ...target, version: 9 }]} />)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chuyển bằng chứng' }))
    await waitFor(() => expect(forget).toHaveBeenCalledExactlyOnceWith(item.id, link.mediaId))
    expect(transfer).toHaveBeenLastCalledWith('m', {
      mediaId: link.mediaId, sourceExecutionId: item.id, targetExecutionId: target.id,
      sourceExpectedVersion: item.version, targetExpectedVersion: 9,
    })
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('shows per-item preview, source, status and backend readiness', () => {
    render(<ChecklistEvidencePanel {...props} />)
    expect(screen.getByAltText('capture.jpg')).toBeInTheDocument()
    expect(screen.getByText(/Máy ảnh trên drone/)).toBeInTheDocument()
    expect(screen.getByText(/Bằng chứng hợp lệ: 1 \/ 1/)).toBeInTheDocument()
    expect(screen.getByText('Chờ nghiệm thu duyệt')).toBeInTheDocument()
    expect(screen.queryByText(/Duyệt media bắt buộc/)).toBeNull()
  })
  it('attaches stable backend media id with expected execution version', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([candidate])
    const attach = vi
      .spyOn(checklistEvidenceApi, 'attach')
      .mockResolvedValue([link])
    render(
      <ChecklistEvidencePanel {...props} item={{ ...item, evidence: [] }} />,
    )
    fireEvent.click(screen.getByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ'))
    fireEvent.click(await screen.findByText('Gắn ảnh/video'))
    await waitFor(() =>
      expect(attach).toHaveBeenCalledWith('m', 'e', 'backend-media', 4),
    )
  })
  it('soft-detach command uses association id and execution version', async () => {
    const detach = vi
      .spyOn(checklistEvidenceApi, 'detach')
      .mockResolvedValue(undefined)
    render(<ChecklistEvidencePanel {...props} />)
    fireEvent.click(screen.getByText('Gỡ bằng chứng'))
    expect(detach).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gỡ bằng chứng' }))
    await waitFor(() =>
      expect(detach).toHaveBeenCalledWith('m', 'e', 'link', 4),
    )
  })
  it('excludes sources backend marks non-attachable from selectable candidates', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      {
        ...candidate,
        sourceType: 'MANUAL_UPLOAD',
        attachable: false,
        ineligibilityReason: 'EVIDENCE_SOURCE_NOT_ELIGIBLE',
      },
    ])
    render(<ChecklistEvidencePanel {...props} />)
    fireEvent.click(screen.getByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(
      await dialog.findByText(/Nguồn ảnh\/video không hợp lệ/),
    ).toBeInTheDocument()
    expect(
      dialog.getByRole('button', { name: /Gắn ảnh\/video|Đã gắn/ }),
    ).toBeDisabled()
  })
  it('explains an empty Mission and links to the upload screen', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([])
    render(<ChecklistEvidencePanel {...props} />)
    fireEvent.click(screen.getByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(
      await dialog.findByText(/chưa có ảnh\/video nào được tải lên/),
    ).toBeInTheDocument()
    expect(
      dialog.getByRole('link', { name: 'mở ảnh/video nghiệm thu' }),
    ).toHaveAttribute('href', expect.stringContaining('upload'))
  })
  it('groups the compact evidence shortfall without duplicate completion warnings', () => {
    render(<ChecklistEvidencePanel {...props} compact item={{
      ...item, evidence: [], evidencePolicyVersion: 3,
      minimumImageCount: 4, minimumVideoCount: 0,
      eligibleImageCount: 0, eligibleVideoCount: 0, eligibleEvidenceCount: 0,
      blockingReasons: ['INSUFFICIENT_EVIDENCE', 'EXECUTION_NOT_COMPLETED', 'EVIDENCE_MEDIA_QUANTITY_NOT_MET'],
    }} />)
    expect(screen.getByText('Ảnh 0/4')).toBeInTheDocument()
    expect(screen.getByText('Còn thiếu 4 bằng chứng hợp lệ')).toBeInTheDocument()
    expect(screen.getByText('Thêm ảnh/video phù hợp để hoàn tất mục này.')).toBeInTheDocument()
    expect(screen.queryByText('Cần hoàn tất mục danh sách kiểm tra trước khi gửi kết quả.')).toBeNull()
    expect(screen.queryByText(/Chưa đủ ảnh\/video riêng biệt cho nhiệm vụ/)).toBeNull()
  })

  it('shows backend eligible count, type, and remaining count; UNABLE_TO_VERIFY remains exempt', () => {
    render(
      <ChecklistEvidencePanel
        {...props}
        item={{
          ...item,
          evidence: [],
          eligibleEvidenceCount: 1,
          minimumEvidenceCount: 3,
          requiredEvidenceType: 'VIDEO',
          blockingReasons: [
            'EVIDENCE_TYPE_NOT_ELIGIBLE',
            'INSUFFICIENT_EVIDENCE',
          ],
        }}
      />,
    )
    expect(
      screen.getByText(/Bằng chứng hợp lệ: 1 \/ 3 · Chỉ video/),
    ).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Bằng chứng: Historical fence')).getByText(
        'Còn thiếu 2 bằng chứng hợp lệ',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Loại ảnh\/video không phù hợp yêu cầu/),
    ).toBeInTheDocument()
    expect(screen.getByText('Chưa đủ bằng chứng hợp lệ.')).toBeInTheDocument()
    const unableView = render(
      <ChecklistEvidencePanel
        {...props}
        item={{
          ...item,
          executionStatus: 'UNABLE_TO_VERIFY',
          unableToVerifyReason: 'Mưa lớn cản trở',
          evidence: [],
          eligibleEvidenceCount: 0,
          minimumEvidenceCount: 3,
          requiredEvidenceType: 'VIDEO',
        }}
      />,
    )
    expect(
      within(unableView.container).getByText(
        /Bằng chứng hợp lệ: 0 \/ 3 · Chỉ video/,
      ),
    ).toBeInTheDocument()
    expect(
      within(unableView.container).getByText(
        /Quy trình ngoại lệ: Miễn nộp bằng chứng do không thể xác minh/,
      ),
    ).toBeInTheDocument()
    expect(
      within(unableView.container).getByLabelText(
        'Bằng chứng: Historical fence',
      ),
    ).not.toHaveTextContent('Còn thiếu')
    unableView.unmount()
  })
  it('only offers candidates matching this checklist item evidence type', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      candidate,
      {
        ...candidate,
        mediaId: 'video',
        mediaType: 'VIDEO',
        fileName: 'capture.mp4',
      },
    ])
    render(
      <ChecklistEvidencePanel
        {...props}
        item={{ ...item, evidence: [], requiredEvidenceType: 'VIDEO' }}
      />,
    )
    fireEvent.click(screen.getByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ'))
    expect(await screen.findByText('capture.mp4')).toBeInTheDocument()
    const wrongTypeRow = within(screen.getByRole('dialog'))
      .getAllByRole('button', { name: 'Gắn ảnh/video' })
      .find((button) =>
        button.closest('li')?.textContent?.includes('capture.jpg'),
      )
    expect(wrongTypeRow).toBeDisabled()
    expect(wrongTypeRow?.closest('li')).toHaveTextContent(
      'Loại ảnh/video không phù hợp yêu cầu',
    )
  })
  it('retains rejected evidence with blocker and supports video', async () => {
    vi.spyOn(http, 'apiRequest').mockResolvedValue({ mediaId: link.mediaId, viewUrl: '/rejected-original.mp4' })
    render(
      <ChecklistEvidencePanel
        {...props}
        item={{
          ...item,
          evidence: [
            {
              ...link,
              mediaType: 'VIDEO',
              mediaStatus: 'REJECTED',
              eligibleForOperationalReadiness: false,
              ineligibilityReason: 'MEDIA_REJECTED',
            },
          ],
          eligibleEvidenceCount: 0,
          evidenceReady: false,
        }}
      />,
    )
    expect(screen.getByText(/Bằng chứng hợp lệ: 0 \/ 1/)).toBeInTheDocument()
    expect(screen.getByText('Ảnh/video đã bị từ chối.')).toBeInTheDocument()
    expect(document.querySelector('video')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: `Xem: ${link.fileName}` }))
    await waitFor(() => expect(document.querySelector('.shared-video-preview video')).toHaveAttribute('src', '/rejected-original.mp4'))
  })
  it('Inspector may attach while execution editing remains read-only', () => {
    render(
      <MonitoringChecklistSection
        missionId="m"
        loading={false}
        canExecute={false}
        canAttach
        canDetach
        resultStatus="DRAFT"
        refresh={vi.fn()}
        data={{
          missionId: 'm',
          legacySnapshot: false,
          readyForSubmission: true,
          executions: [item],
        }}
      />,
    )
    expect(screen.queryByText('Cập nhật mục')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Historical fence/ }))
    expect(screen.getByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ')).toBeEnabled()
  })
  it.each(['PENDING_MANAGER_APPROVAL', 'APPROVED'] as const)(
    'locks evidence controls for result %s',
    (status) => {
      render(
        <MonitoringChecklistSection
          missionId="m"
          loading={false}
          canAttach
          canDetach
          resultStatus={status}
          refresh={vi.fn()}
          data={{
            missionId: 'm',
            legacySnapshot: false,
            readyForSubmission: true,
            executions: [item],
          }}
        />,
      )
      expect(screen.queryByText('Gỡ bằng chứng')).toBeNull()
      expect(screen.queryByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ')).toBeNull()
    },
  )
  it('does not expose per-media manager approval', () => {
    render(
      <ChecklistEvidencePanel {...props} canAttach={false} canDetach={false} />,
    )
    expect(screen.queryByText('Duyệt media')).toBeNull()
    expect(screen.queryByText('Từ chối media')).toBeNull()
    expect(screen.queryByText('Duyệt kết quả')).toBeNull()
  })
})

describe('Evidence picker Mission-scoped loading', () => {
  const emptyItem = { ...item, evidence: [] }
  function open() {
    fireEvent.click(screen.getByText('Thêm bằng chứng từ ảnh/video Nhiệm vụ'))
  }
  it.each(['DRONE_CAMERA', 'SATELLITE_SNAPSHOT'])(
    'shows pending approval %s media with a thumbnail, regardless of final approval readiness',
    async (sourceType) => {
      vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
        { ...candidate, sourceType },
      ])
      render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
      open()
      expect(
        await screen.findByAltText('capture.jpg'),
      ).toHaveAttribute('src', candidate.previewUrl)
      expect(
        within(screen.getByRole('dialog')).getByText('Gắn ảnh/video'),
      ).toBeEnabled()
      expect(screen.getByText('Chờ nghiệm thu duyệt')).toBeInTheDocument()
      expect(screen.queryByText('Trang sau')).not.toBeInTheDocument()
    },
  )
  it('shows attached state from authoritative candidate associations, not misleading empty copy', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      { ...candidate, alreadyAttachedExecutionIds: ['e'] },
    ])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    expect(await screen.findByText('Đã gắn')).toBeDisabled()
    expect(
      screen.getByText('Tất cả ảnh/video phù hợp đã được gắn vào danh sách kiểm tra này.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Không có media nào để gắn.'),
    ).not.toBeInTheDocument()
  })
  it('identifies and blocks attachment of a file owned by another execution', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      { ...candidate, alreadyAttachedExecutionIds: ['sibling-execution'] },
    ])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    expect(await screen.findByRole('button', { name: 'Đã gắn ở mục khác' })).toBeDisabled()
  })
  it('opens loading immediately without showing an empty result', async () => {
    let resolve!: (value: EvidenceCandidate[]) => void
    vi.spyOn(checklistEvidenceApi, 'candidates').mockReturnValue(
      new Promise((r) => {
        resolve = r
      }),
    )
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải ảnh/video...')
    expect(
      screen.queryByText(
        'Mission này chưa có media phù hợp để làm bằng chứng.',
      ),
    ).not.toBeInTheDocument()
    await act(async () => resolve([candidate]))
    expect(screen.getByText('Gắn ảnh/video')).toBeEnabled()
  })
  it('shows localized API failure inside the modal, retries, and never presents it as empty', async () => {
    const fetch = vi
      .spyOn(checklistEvidenceApi, 'candidates')
      .mockRejectedValueOnce(new Error('INTERNAL_SERVER_ERROR'))
      .mockResolvedValue([candidate])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    expect(
      await screen.findByText('Không thể tải ảnh/video của Nhiệm vụ.'),
    ).toBeInTheDocument()
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('alert')).toHaveTextContent(
      'Không thể tải ảnh/video của Nhiệm vụ.',
    )
    expect(screen.queryByText('INTERNAL_SERVER_ERROR')).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        'Mission này chưa có media phù hợp để làm bằng chứng.',
      ),
    ).not.toBeInTheDocument()
    fireEvent.click(dialog.getByText('Thử lại'))
    await screen.findByText('Gắn ảnh/video')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('rejects malformed response contracts instead of producing a false empty', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue(
      null as unknown as EvidenceCandidate[],
    )
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    expect(
      await screen.findByText('Không thể tải ảnh/video của Nhiệm vụ.'),
    ).toBeInTheDocument()
  })
  it('distinguishes no eligible media from filename search returning no matches', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([candidate])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    await screen.findByText('Gắn ảnh/video')
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'not-present' },
    })
    expect(
      screen.getByText('Không tìm thấy ảnh/video phù hợp.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(
        'Mission này chưa có media phù hợp để làm bằng chứng.',
      ),
    ).not.toBeInTheDocument()
  })
  it('preserves backend pre-validation attachment eligibility without claiming readiness', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      {
        ...candidate,
        status: 'UPLOAD_PENDING',
        validatedAt: null,
        eligibleForOperationalReadiness: false,
        ineligibilityReason: 'MEDIA_NOT_VALIDATED',
      },
    ])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    expect(await screen.findByText('Gắn ảnh/video')).toBeEnabled()
    expect(
      screen.getByText('Ảnh/video chưa xác thực thành công.'),
    ).toBeInTheDocument()
  })
  it('excludes rejected media only when backend denies attachment', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      {
        ...candidate,
        status: 'REJECTED',
        attachable: false,
        ineligibilityReason: 'MEDIA_REJECTED',
      },
    ])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    const dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByText('Ảnh/video đã bị từ chối.')).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: 'Gắn ảnh/video' })).toBeDisabled()
  })
  it('resets on Mission changes, aborts M1 and cannot display a late M1 response in M2', async () => {
    let resolve!: (value: EvidenceCandidate[]) => void
    const fetch = vi
      .spyOn(checklistEvidenceApi, 'candidates')
      .mockImplementation((id) =>
        id === 'm1'
          ? new Promise((r) => {
              resolve = r
            })
          : Promise.resolve([
              { ...candidate, mediaId: 'm2-asset', fileName: 'm2.jpg' },
            ]),
      )
    const view = render(
      <ChecklistEvidencePanel {...props} missionId="m1" item={emptyItem} />,
    )
    open()
    const firstSignal = fetch.mock.calls[0][2]!
    view.rerender(
      <ChecklistEvidencePanel
        {...props}
        missionId="m2"
        item={{ ...emptyItem, id: 'e2' }}
      />,
    )
    expect(firstSignal.aborted).toBe(true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    open()
    await screen.findByText('m2.jpg')
    await act(async () => resolve([candidate]))
    expect(screen.queryByText('capture.jpg')).not.toBeInTheDocument()
    expect(fetch).toHaveBeenLastCalledWith('m2', 0, expect.any(AbortSignal))
  })
  it('close/reopen refreshes media and attachment state, dropping old pending responses', async () => {
    let resolve!: (value: EvidenceCandidate[]) => void
    const fetch = vi
      .spyOn(checklistEvidenceApi, 'candidates')
      .mockReturnValueOnce(
        new Promise((r) => {
          resolve = r
        }),
      )
      .mockResolvedValue([{ ...candidate, alreadyAttachedExecutionIds: ['e'] }])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/ }))
    open()
    await screen.findByText('Đã gắn')
    await act(async () => resolve([candidate]))
    expect(screen.getByText('Đã gắn')).toBeDisabled()
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('renders video preview when available', async () => {
    vi.spyOn(checklistEvidenceApi, 'candidates').mockResolvedValue([
      { ...candidate, mediaType: 'VIDEO', contentType: 'video/mp4' },
    ])
    render(<ChecklistEvidencePanel {...props} item={emptyItem} />)
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Xem video capture.jpg' }))
    expect(await screen.findByLabelText('capture.jpg', { selector: 'video' })).toHaveAttribute('src', candidate.previewUrl)
  })
})

it.each([false, true])('prefers the local Staff photo before validation in compact=%s', async compact => {
  const api = vi.spyOn(http, 'apiRequest')
  render(<ChecklistEvidencePanel missionId="m" item={{ ...item, evidence: [{ ...link,
    validatedAt: null, mediaStatus: 'VALIDATING', localPreviewUrl: '/fc/photo.jpg',
    previewUrl: 'https://remote.test/preview.jpg', thumbnailUrl: 'https://remote.test/thumb.jpg',
  }] }} canAttach={false} canDetach={false} refresh={vi.fn()} compact={compact} />)
  expect(screen.getByRole('img', { name: 'capture.jpg' })).toHaveAttribute('src', '/fc/photo.jpg')
  fireEvent.click(screen.getByRole('button', { name: 'Xem' }))
  await waitFor(() => expect(document.querySelector('.ant-image-preview-img')).toHaveAttribute('src', '/fc/photo.jpg'))
  expect(screen.queryByRole('link', { name: 'Xem' })).toBeNull()
  expect(screen.getAllByRole('button', { name: 'Xem' })).toHaveLength(1)
  expect(api).not.toHaveBeenCalled()
})

it('uses the FC poster and plays local video while backend evidence is still validating', async () => {
  const api = vi.spyOn(http, 'apiRequest')
  render(<ChecklistEvidencePanel missionId="m" item={{ ...item, requiredEvidenceType: 'VIDEO', evidence: [{ ...link,
    mediaType: 'VIDEO', fileName: 'drone.mp4', validatedAt: null, mediaStatus: 'VALIDATING',
    localPreviewUrl: '/fc/video.mp4', localThumbnailUrl: '/fc/poster.jpg',
    previewUrl: 'https://remote.test/preview.mp4', thumbnailUrl: 'https://remote.test/poster.jpg',
  }] }} canAttach={false} canDetach={false} refresh={vi.fn()} compact />)
  expect(screen.getByRole('img', { name: 'drone.mp4' })).toHaveAttribute('src', '/fc/poster.jpg')
  fireEvent.click(screen.getByRole('button', { name: 'Xem' }))
  await waitFor(() => expect(document.querySelector('video')).toHaveAttribute('src', '/fc/video.mp4'))
  expect(screen.queryByRole('link', { name: 'Xem' })).toBeNull()
  expect(screen.getAllByRole('button', { name: 'Xem' })).toHaveLength(1)
  expect(api).not.toHaveBeenCalled()
})

it('marks only Inspector-selected files and offers a direct authorized detach action', async () => {
  const detach = vi.spyOn(checklistEvidenceApi, 'detach').mockResolvedValue(undefined)
  const kept = { ...link, evidenceId: 'kept-link', mediaId: 'kept-media', fileName: 'kept.jpg' }
  const originalStatus = link.mediaStatus
  const view = render(<ChecklistEvidencePanel {...props} item={{ ...item, evidence: [link, kept] }} compact rejection={{ mediaIds: [link.mediaId], reason: 'Video không rõ mặt ngoài' }} />)
  expect(screen.getByText('Inspector yêu cầu thay')).toBeInTheDocument()
  expect(screen.getByText('Lý do: Video không rõ mặt ngoài')).toBeInTheDocument()
  expect(view.container.querySelectorAll('.ce-row.is-rejected')).toHaveLength(1)
  expect(screen.getByTitle('kept.jpg').closest('.ce-row')).not.toHaveClass('is-rejected')
  fireEvent.click(screen.getByRole('button', { name: 'Gỡ tệp chưa đạt' }))
  expect(detach).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toHaveTextContent(link.fileName)
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Gỡ bằng chứng' }))
  await waitFor(() => expect(detach).toHaveBeenCalledWith('m', 'e', 'link', 4))
  expect(link.mediaStatus).toBe(originalStatus)
})
it('shows the Inspector finding without allowing detach when permission is absent', () => {
  render(<ChecklistEvidencePanel {...props} canDetach={false} compact inspectionView rejection={{ mediaIds: [link.mediaId], reason: 'Ảnh mờ' }} />)
  expect(screen.getByText('Inspector yêu cầu thay')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Gỡ tệp chưa đạt' })).toBeNull()
})

 it.each([false, true])('opens the same original video viewer from thumbnail and View (compact=%s)', async (compact) => {
  const api = vi.spyOn(http, 'apiRequest').mockResolvedValue({ mediaId: link.mediaId, viewUrl: '/authorized-original.mp4' })
  expect(api).not.toHaveBeenCalled()
  for (const name of ['Xem: flight.mp4', 'Xem']) {
    const view = render(<ChecklistEvidencePanel {...props} compact={compact} item={{ ...item, evidence: [{ ...link, mediaType: 'VIDEO', fileName: 'flight.mp4' }] }} />)
    fireEvent.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(document.querySelector('.shared-video-preview video')).toHaveAttribute('src', '/authorized-original.mp4'))
    expect(document.querySelector('.media-inspection-dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveAccessibleName('flight.mp4')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    view.unmount()
  }
  expect(api).toHaveBeenCalledTimes(2)
  expect(api).toHaveBeenLastCalledWith('/api/operator/missions/m/media/backend-media/original-view', expect.objectContaining({ method: 'POST' }))
 })

it('cancels evidence removal without a browser dialog or API mutation', () => {
  const browserConfirm = vi.spyOn(window, 'confirm')
  const detach = vi.spyOn(checklistEvidenceApi, 'detach')
  render(<ChecklistEvidencePanel {...props} compact />)
  fireEvent.click(screen.getByText('Gỡ bằng chứng'))
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Huỷ' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(detach).not.toHaveBeenCalled()
  expect(browserConfirm).not.toHaveBeenCalled()
})

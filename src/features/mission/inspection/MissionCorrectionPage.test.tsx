import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { MissionCorrectionPage } from './MissionCorrectionPage'
import {
  inspectionCorrectionApi,
  type InspectionCorrection,
} from './inspectionCorrectionApi'
import { ApiError } from '../../../shared/api/httpClient'
import { setLanguage } from '../../../shared/i18n'
import type { MissionChecklistResponse } from '../types/checklistExecution'
import type { MissionPermissions } from '../types/permissions'
const state = vi.hoisted(() => ({ data: null as unknown, reload: vi.fn() }))
vi.mock('../hooks/useMissionMonitoring', () => ({
  useMissionMonitoring: () => ({
    data: state.data,
    loading: false,
    error: null,
    reload: state.reload,
  }),
}))
vi.mock('../../drone-operator/pages/UploadMedia/UploadMediaPage', () => ({
  UploadMediaPage: (props: {
    mode: string
    executionIds: string[]
    inspectionCorrectionId?: string
    correctionStage: string
    embedded: boolean
    onBusyChange: (busy: boolean) => void
  }) => (
    <div data-testid="workspace" data-stage={props.correctionStage} data-correction={props.inspectionCorrectionId}>
      {props.mode}:{props.executionIds.join(',')}:{String(props.embedded)}
      <button onClick={() => props.onBusyChange(true)}>Start transfer</button>
      <button onClick={() => props.onBusyChange(false)}>Finish transfer</button>
    </div>
  ),
}))
let correction: InspectionCorrection
let permissions: MissionPermissions
let checklist: MissionChecklistResponse
beforeEach(() => {
  setLanguage('vi')
  state.reload.mockReset()
  correction = {
    id: 'c',
    replacementMediaIds: ['replacement'],
    missionId: 'm',
    version: 2,
    mode: 'DOSSIER_ADJUSTMENT',
    status: 'OPEN',
    reviewToken: 'snapshot-v2',
    requestedBy: 'inspector',
    requestedAt: '2026-11-15T00:00:00Z',
    resolvedAt: null,
    supplementalMissionId: null,
    supplementalMissionCode: null,
    supplementalMissionStatus: null,
    items: [
      {
        executionId: 'failed',
        replacement: { requiredImages: 1, requiredVideos: 0, attachedImages: 1, attachedVideos: 0, rejectedFilesDetached: true, ready: true },
        content: 'Capture the east side',
        requestedExecutionVersion: 1,
        reason: 'Replace the blurred overview',
        mediaIds: [],
      },
    ],
    events: [],
  }
  permissions = {
    canAttachChecklistEvidence: true,
    canExecuteMonitoringChecklist: true,
    canAssessMonitoringChecklist: false,
    canAccessMissionInspection: true,
  } as MissionPermissions
  const executionDefaults = {
    orderChecklistItemId: 'item',
    displayOrder: 1,
    sourceType: 'CUSTOMER_CUSTOM' as const,
    observation: null,
    unableToVerifyReason: null,
    startedAt: null,
    completedAt: null,
    lastModifiedBy: null,
    createdAt: '2026-11-15T00:00:00Z',
    updatedAt: null,
  }
  checklist = {
    missionId: 'm',
    legacySnapshot: false,
    readyForSubmission: true,
    executions: [
      {
        ...executionDefaults,
        id: 'failed',
        content: 'Capture the east side',
        executionStatus: 'COMPLETED',
        assessmentStatus: 'NON_COMPLIANT',
        evidenceReady: true,
        evidence: [{ mediaId: 'replacement', eligibleForOperationalReadiness: true }],
        version: 2,
        readyForFinalApproval: false,
      },
      {
        ...executionDefaults,
        id: 'other',
        content: 'Unrelated accepted work',
        executionStatus: 'COMPLETED',
        assessmentStatus: 'COMPLIANT',
        evidenceReady: true,
        evidence: [],
        version: 1,
        readyForFinalApproval: true,
      },
    ],
  } as MissionChecklistResponse
  state.data = { permissions, checklist, result: null }
  vi.spyOn(inspectionCorrectionApi, 'list').mockImplementation(async () => [
    correction,
  ])
})
afterEach(() => {
  vi.restoreAllMocks()
  setLanguage('vi')
})
it('allows choosing replacements after a new upload has been validated and scopes the editor to the request', async () => {
  render(<MissionCorrectionPage missionId="m" />)
  await screen.findByText('Replace the blurred overview')
  await waitFor(() => expect(screen.getByRole('button', {
      name: 'Chọn ảnh/video thay thế',
    })).toBeEnabled())
  fireEvent.click(
    screen.getByRole('button', {
      name: 'Chọn ảnh/video thay thế',
    }),
  )
  expect(screen.getByTestId('workspace')).toHaveAttribute('data-correction', 'c')
  expect(screen.getByTestId('workspace')).toHaveTextContent(
    'checklist:failed:true',
  )
  expect(screen.getByTestId('workspace')).toHaveAttribute('data-stage', 'evidence')
  expect(screen.queryByRole('list', { name: 'Tiến độ thay thế tệp chưa đạt' })).toBeNull()
  expect(screen.queryByText('Unrelated accepted work')).toBeNull()
  expect(
    screen.queryByRole('button', { name: 'Gửi lại để nghiệm thu' }),
  ).toBeNull()
})
it('takes Staff through file upload, evidence updates, and an explicit resubmission', async () => {
  const decide = vi
    .spyOn(inspectionCorrectionApi, 'decide')
    .mockImplementation(async () => {
      correction = { ...correction, status: 'SUBMITTED' }
      permissions.canAttachChecklistEvidence = false
      permissions.canExecuteMonitoringChecklist = false
      return correction
    })
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Tải tệp bổ sung' }),
  )
  expect(screen.getByTestId('workspace')).toHaveAttribute('data-correction', 'c')
  expect(screen.getByTestId('workspace')).toHaveTextContent('media:failed:true')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' })).toBeEnabled())
  fireEvent.click(
    screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' }),
  )
  expect(screen.getByTestId('workspace')).toHaveAttribute('data-correction', 'c')
  expect(screen.getByTestId('workspace')).toHaveTextContent(
    'checklist:failed:true',
  )
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' }))
  fireEvent.change(screen.getByLabelText('Nội dung đã bổ sung'), {
    target: { value: 'Replaced the blurred image' },
  })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' }))
  await waitFor(() =>
    expect(decide).toHaveBeenCalledWith(
      'm',
      expect.objectContaining({
        id: 'c',
        version: 2,
        reviewToken: 'snapshot-v2',
      }),
      'resubmit',
      'Replaced the blurred image',
    ),
  )
  expect(
    await screen.findByText('Đã gửi lại — chờ người nghiệm thu kiểm tra'),
  ).toBeInTheDocument()
  expect(screen.queryByTestId('workspace')).toBeNull()
})
it('blocks resubmission while any requested evidence remains unvalidated', async () => {
  checklist.executions[0].evidenceReady = false
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Gửi lại nghiệm thu' }))
  fireEvent.change(screen.getByLabelText('Nội dung đã bổ sung'), {
    target: { value: 'Done' },
  })
  expect(
    screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' }),
  ).toBeDisabled()
  expect(
    screen.getByText(
      'Cần gỡ tệp chưa đạt, gắn đủ ảnh/video mới thay thế và bảo đảm định mức bằng chứng của từng checklist trước khi gửi lại.',
    ),
  ).toBeInTheDocument()
})
it('does not leave the file step during an active transfer', async () => {
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Tải tệp bổ sung' }),
  )
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start transfer' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Start transfer' }))
  expect(
    screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' }),
  ).toBeDisabled()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Finish transfer' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Finish transfer' }))
  await waitFor(() => expect(
    screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' }),
  ).toBeEnabled())
})
it('opens normal inspection for a submitted dossier instead of requesting another decision', async () => {
  correction = { ...correction, status: 'SUBMITTED' }
  permissions.canAssessMonitoringChecklist = true
  render(<MissionCorrectionPage missionId="m" />)
  await waitFor(() => expect(window.location.hash).toContain('inspection'))
  expect(screen.queryByRole('button', { name: 'Xác nhận bổ sung đạt' })).toBeNull()
})
it('escalates missing source data with a reason instead of restarting the original flight', async () => {
  const decide = vi
    .spyOn(inspectionCorrectionApi, 'decide')
    .mockResolvedValue(correction)
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByText('Không có dữ liệu phù hợp?'))
  const note = await screen.findByLabelText('Lý do cần bay bổ sung', { exact: false })
  await waitFor(() => expect(note).toBeEnabled())
  fireEvent.change(note, {
    target: { value: 'No usable original files remain' },
  })
  const send = screen.getByRole('button', { name: 'Yêu cầu bay bổ sung' })
  await waitFor(() => expect(send).toBeEnabled())
  fireEvent.click(send)
  await waitFor(() =>
    expect(decide).toHaveBeenCalledWith(
      'm',
      expect.anything(),
      'require-flight',
      'No usable original files remain',
    ),
  )
})
it('fails closed when a requested execution is missing from the current Mission', async () => {
  checklist.executions = checklist.executions.filter(
    (row) => row.id !== 'failed',
  )
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Gửi lại nghiệm thu' }))
  fireEvent.change(screen.getByLabelText('Nội dung đã bổ sung'), {
    target: { value: 'Done' },
  })
  expect(
    screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' }),
  ).toBeDisabled()
})
it('shows a localized concurrency error without server details', async () => {
  vi.spyOn(inspectionCorrectionApi, 'decide').mockRejectedValue(
    new ApiError('private SQL error', {
      status: 409,
      code: 'CONCURRENT_UPDATE',
      method: 'POST',
      path: '/',
    }),
  )
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Gửi lại nghiệm thu' }))
  fireEvent.change(screen.getByLabelText('Nội dung đã bổ sung'), {
    target: { value: 'Done' },
  })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' }))
  expect(
    await screen.findByText(
      'Hồ sơ đã thay đổi. Làm mới và kiểm tra lại trước khi xác nhận.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByText('private SQL error')).toBeNull()
})
it('uses English for the correction steps when selected', async () => {
  setLanguage('en')
  render(<MissionCorrectionPage missionId="m" />)
  expect(
    await screen.findByRole('button', {
      name: 'Upload supplemental files',
    }),
  ).toBeInTheDocument()
  expect(screen.queryByText('Xem yêu cầu')).toBeNull()
})

it('switches a multi-role Staff member to reinspection only after an explicit resubmit', async () => {
  const decide = vi
    .spyOn(inspectionCorrectionApi, 'decide')
    .mockImplementation(async () => {
      correction = { ...correction, status: 'SUBMITTED' }
      permissions.canAttachChecklistEvidence = false
      permissions.canExecuteMonitoringChecklist = false
      permissions.canAssessMonitoringChecklist = true
      return correction
    })
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(
    await screen.findByRole('button', { name: 'Gửi lại nghiệm thu' }),
  )
  fireEvent.change(screen.getByLabelText('Nội dung đã bổ sung'), {
    target: { value: 'Replaced evidence' },
  })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' }))
  expect(
    await screen.findByRole('heading', {
      name: 'Kiểm tra lại hồ sơ bổ sung',
      level: 1,
    }),
  ).toBeInTheDocument()
  expect(decide).toHaveBeenCalledTimes(1)
  expect(decide).toHaveBeenCalledWith(
    'm',
    expect.anything(),
    'resubmit',
    'Replaced evidence',
  )
  await waitFor(() => expect(window.location.hash).toContain('inspection'))
  expect(screen.queryByRole('button', { name: 'Xác nhận bổ sung đạt' })).toBeNull()
})
it('shows the latest returned finding before Staff start correcting again', async () => {
  correction.events = [
    {
      action: 'RETURNED',
      actor: 'inspector',
      occurredAt: '2026-11-15T01:00:00Z',
      note: 'The eastern boundary is still missing',
    },
  ]
  render(<MissionCorrectionPage missionId="m" />)
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The eastern boundary is still missing',
  )
})
it('does not expose editing controls when the correction request cannot be loaded', async () => {
  vi.mocked(inspectionCorrectionApi.list).mockRejectedValue(
    new Error('private database message'),
  )
  render(<MissionCorrectionPage missionId="m" />)
  expect(
    await screen.findByText(
      'Chưa tải được yêu cầu và quyền xử lý. Hãy thử lại.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Gửi lại nghiệm thu' }),
  ).toBeNull()
  expect(screen.queryByText('private database message')).toBeNull()
})

it('refreshes the correction snapshot after editing evidence before resubmission', async () => {
  const decide = vi.spyOn(inspectionCorrectionApi, 'decide').mockResolvedValue(correction)
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Chọn ảnh/video thay thế' }))
  await waitFor(() => expect(vi.mocked(inspectionCorrectionApi.list).mock.calls.length).toBeGreaterThanOrEqual(2))
  correction = { ...correction, reviewToken: 'updated-after-evidence' }
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' }))
  await waitFor(() => expect(vi.mocked(inspectionCorrectionApi.list).mock.calls.length).toBeGreaterThanOrEqual(3))
  fireEvent.change(screen.getByLabelText('Nội dung đã bổ sung'), {
    target: { value: 'Replaced evidence' },
  })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeEnabled())
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' }))
  await waitFor(() => expect(decide).toHaveBeenCalledWith(
    'm', expect.objectContaining({ reviewToken: 'updated-after-evidence' }),
    'resubmit', 'Replaced evidence',
  ))
})

it('links the back button to mission detail for Flight Crew and to inspection workspace for Inspector', async () => {
  const { rerender } = render(<MissionCorrectionPage missionId="m" />)
  expect(
    await screen.findByRole('link', { name: /Chi tiết nhiệm vụ/ }),
  ).toHaveAttribute('href', '#portal/staff/missions/m')

  permissions.canAttachChecklistEvidence = false
  permissions.canExecuteMonitoringChecklist = false
  permissions.canAssessMonitoringChecklist = true
  state.data = {
    permissions: { ...permissions },
    checklist,
    result: null,
  }
  rerender(<MissionCorrectionPage missionId="m" />)
  expect(
    await screen.findByRole('link', { name: /Nghiệm thu nhiệm vụ/ }),
  ).toHaveAttribute('href', '#portal/staff/inspection/m')
})

it('shows only one supplemental upload action below the requested items', async () => {
  checklist.executions[1] = { ...checklist.executions[1], assessmentStatus: 'NON_COMPLIANT' }
  correction.items.push({ executionId: 'other', content: 'Second correction', requestedExecutionVersion: 1, reason: 'Replace second view', mediaIds: [] })
  render(<MissionCorrectionPage missionId="m" />)
  const upload = await screen.findByRole('button', { name: 'Tải tệp bổ sung' })
  expect(screen.getAllByRole('button', { name: 'Tải tệp bổ sung' })).toHaveLength(1)
  expect(screen.queryByRole('button', { name: 'Chọn tệp thay thế' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Chọn tệp cho tất cả mục' })).toBeNull()
  fireEvent.click(upload)
  expect(screen.getByTestId('workspace')).toHaveTextContent('media:failed,other:true')
})
it('keeps all requested items in scope from upload through resubmission', async () => {
  checklist.executions[1] = { ...checklist.executions[1], assessmentStatus: 'NON_COMPLIANT', evidenceReady: false, content: 'Second correction' }
  correction.items.push({ executionId: 'other', content: 'Second correction', requestedExecutionVersion: 1, reason: 'Replace the second view', mediaIds: [] })
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Tải tệp bổ sung' }))
  expect(screen.getByTestId('workspace')).toHaveAttribute('data-correction', 'c')
  expect(screen.getByTestId('workspace')).toHaveTextContent('media:failed,other:true')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' }))
  expect(screen.getByTestId('workspace')).toHaveAttribute('data-correction', 'c')
  expect(screen.getByTestId('workspace')).toHaveTextContent('checklist:failed,other:true')
  expect(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' })).toBeDisabled()
})
it('shows an explicit request timestamp and evidence readiness without claiming the correction is resolved', async () => {
  render(<MissionCorrectionPage missionId="m" />)
  expect(await screen.findByText('Yêu cầu bổ sung lúc', { exact: false })).toBeInTheDocument()
  expect(screen.getByText('Đủ bằng chứng')).toBeInTheDocument()
  expect(screen.getByText('Đủ bằng chứng về số lượng. Hãy đối chiếu nội dung với yêu cầu trước khi gửi lại.')).toBeInTheDocument()
  expect(screen.queryByText('Hồ sơ bổ sung đã được xác nhận đạt')).toBeNull()
})

it('requires new validated uploads before the replacement step and cannot skip directly ahead', async () => {
  correction.replacementMediaIds = []
  render(<MissionCorrectionPage missionId="m" />)
  await screen.findByText('Replace the blurred overview')
  expect(screen.queryByText('Không bắt buộc')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Chọn ảnh/video thay thế' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Gửi lại nghiệm thu' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Bổ sung tệp' }))
  expect(await screen.findByText('Tải lên ít nhất một tệp mới và chờ xác thực trước khi chọn bằng chứng thay thế.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tiếp tục chọn tệp thay thế' })).toBeDisabled()
})

it('blocks resubmission when the new uploaded file has not been attached to the returned item', async () => {
  checklist.executions[0].evidence = []
  render(<MissionCorrectionPage missionId="m" />)
  await screen.findByText('Replace the blurred overview')
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại nghiệm thu' }))
  const note = await screen.findByLabelText('Nội dung đã bổ sung')
  await waitFor(() => expect(note).toBeEnabled())
  fireEvent.change(note, { target: { value: 'Uploaded but not yet attached' } })
  expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeDisabled()
})

it('still allows requesting a supplemental flight when no new files are available', async () => {
  correction.replacementMediaIds = []
  const decide = vi.spyOn(inspectionCorrectionApi, 'decide').mockResolvedValue(correction)
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByText('Không có dữ liệu phù hợp?'))
  const note = await screen.findByLabelText('Lý do cần bay bổ sung', { exact: false })
  await waitFor(() => expect(note).toBeEnabled())
  fireEvent.change(note, { target: { value: 'No suitable source files remain' } })
  const send = screen.getByRole('button', { name: 'Yêu cầu bay bổ sung' })
  await waitFor(() => expect(send).toBeEnabled())
  fireEvent.click(send)
  await waitFor(() => expect(decide).toHaveBeenCalledWith('m', correction, 'require-flight', 'No suitable source files remain'))
})

it('blocks resubmission when two failed images have only one new replacement even if the old quota is met', async () => {
  correction.items[0].replacement = { requiredImages: 2, requiredVideos: 1, attachedImages: 1, attachedVideos: 1, rejectedFilesDetached: true, ready: false }
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Gửi lại nghiệm thu' }))
  const note = await screen.findByLabelText('Nội dung đã bổ sung')
  await waitFor(() => expect(note).toBeEnabled())
  fireEvent.change(note, { target: { value: 'Added one image' } })
  expect(screen.getByText('1/2 ảnh · 1/1 video')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gửi lại để nghiệm thu' })).toBeDisabled()
})

it('locks the next step until both replacements and checklist quotas are satisfied', async () => {
  correction.items[0].replacement = { requiredImages: 2, requiredVideos: 0, attachedImages: 1, attachedVideos: 0, rejectedFilesDetached: true, ready: false }
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Chọn ảnh/video thay thế' }))
  expect(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' })).toBeDisabled()
})

it('explains missing backend replacement progress without accepting unverified evidence', async () => {
  correction.items[0].replacement = undefined
  render(<MissionCorrectionPage missionId="m" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Chọn ảnh/video thay thế' }))
  expect(screen.getByText(/Chưa nhận được trạng thái xác nhận tệp thay thế/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Kiểm tra và gửi lại' })).toBeDisabled()
})

it('keeps supplemental flight requests only on the overview even when uploads exist', async () => {
  render(<MissionCorrectionPage missionId="m" />)
  expect(await screen.findByText('Không có dữ liệu phù hợp?')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại nghiệm thu' }))
  expect(screen.queryByText('Không có dữ liệu phù hợp?')).not.toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xem yêu cầu' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Xem yêu cầu' }))
  expect(await screen.findByText('Không có dữ liệu phù hợp?')).toBeInTheDocument()
})

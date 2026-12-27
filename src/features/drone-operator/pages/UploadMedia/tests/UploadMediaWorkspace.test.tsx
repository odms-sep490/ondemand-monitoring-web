import 'fake-indexeddb/auto'
import { authSession } from '../../../../auth/api/authSession'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render as renderComponent,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { ConfigProvider } from 'antd'
import type { ReactNode } from 'react'
import { MissionExecutionPage } from '../../../../mission/execution/MissionExecutionPage'
import { UploadMediaPage } from '../UploadMediaPage'
import { missionApi } from '../../../../mission/api/missionApi'
import { checklistExecutionApi } from '../../../../mission/api/checklistExecutionApi'
import {
  operatorMediaApi,
  type LocalMedia,
} from '../../../../media/api/operatorMediaApi'
import { operatorMissionMediaApi } from '../../../../media/api/operatorMissionMediaApi'
import { flightControlApi } from '../../../api/flightControlApi'
import { checklistEvidenceApi } from '../../../../mission/api/checklistEvidenceApi'

const render = (ui: ReactNode) =>
  renderComponent(
    <ConfigProvider theme={{ token: { motion: false } }}>{ui}</ConfigProvider>,
  )

const active = vi.hoisted(() => ({ status: 'PENDING_REVIEW', actualEndAt: null as string | null, reload: vi.fn() }))
vi.mock('../../../api/useActiveMission', () => ({
  useActiveMission: () => ({
    data: {
      id: 'm',
      missionCode: 'MS-1',
      status: active.status,
      actualEndAt: active.actualEndAt,
      deviceId: 'd',
      managerName: 'Seed Manager 1',
      managerEmail: 'seed.manager@odms.local',
      managerPhone: '0902000001',
      staffAssignments: [
        {
          assignedRole: 'INSPECTOR',
          staffName: 'Seed Staff 3',
          staffEmail: 'seed.drone.operator.3@odms.local',
          staffPhone: '0901000003',
          responseStatus: 'ACCEPTED',
        },
      ],
    },
    reload: active.reload,
  }),
}))
const permissions = {
  canRespond: false,
  canControlFlight: false,
  canOperatePayload: false,
  canInspectDevice: false,
  canMaintainDevice: false,
  canUploadMedia: false,
  canExecuteMonitoringChecklist: true,
}
const media: LocalMedia = {
  localMediaId: 'local',
  missionId: 'm',
  deviceId: 'd',
  mediaType: 'IMAGE',
  fileName: 'capture.jpg',
  contentType: 'image/jpeg',
  fileSize: 200,
  checksumSha256: 'checksum',
  capturedAt: '2026-10-05T00:00:00Z',
  status: 'REVIEW_PENDING',
}
beforeEach(() => {
  vi.spyOn(authSession, 'getUser').mockReturnValue({
    id: crypto.randomUUID(),
    role: 'STAFF',
  } as never)
  vi.spyOn(authSession, 'isLoggedOut').mockReturnValue(false)
  active.status = 'PENDING_REVIEW'
  active.actualEndAt = null
  window.location.hash = ''
  active.reload.mockClear()
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  vi.spyOn(missionApi, 'getPermissions').mockResolvedValue(permissions)
  vi.spyOn(missionApi, 'getMissionResult').mockResolvedValue(null)
  vi.spyOn(flightControlApi, 'bindSession').mockResolvedValue({} as never)
  vi.spyOn(operatorMediaApi, 'workspaceLibrary').mockResolvedValue([])
  vi.spyOn(operatorMediaApi, 'reviewItems').mockResolvedValue([media])
  vi.spyOn(operatorMediaApi, 'status').mockResolvedValue({
    status: 'VALIDATING',
    attemptNumber: 1,
  } as never)
  vi.spyOn(operatorMissionMediaApi, 'list').mockResolvedValue({
    items: [],
    page: 0,
    totalItems: 0,
    totalPages: 0,
    first: true,
    last: true,
  })
  vi.spyOn(
    checklistExecutionApi,
    'getMissionChecklistExecutions',
  ).mockResolvedValue({
    missionId: 'm',
    readyForSubmission: false,
    legacySnapshot: false,
    executions: [
      {
        id: 'e',
        orderChecklistItemId: 'h',
        content: 'Quan sát hàng rào',
        displayOrder: 1,
        sourceType: 'CUSTOMER_CUSTOM',
        executionStatus: 'PENDING',
        assessmentStatus: 'NOT_ASSESSED',
        observation: null,
        unableToVerifyReason: null,
        version: 4,
        startedAt: null,
        completedAt: null,
        lastModifiedBy: null,
        createdAt: '2026-10-05T00:00:00Z',
        updatedAt: null,
      },
    ],
  })
})
afterEach(async () => {
  // Let in-flight requests settle, then unmount, so nothing resolves after
  // the jsdom environment is torn down.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  cleanup()
  vi.restoreAllMocks()
})
describe('Upload media and monitoring workspace', () => {
  it.each([undefined, 'open-correction'])('lets Staff upload with the exact correction context %s', async (inspectionCorrectionId) => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
    })
    const uploadStaffFile = vi
      .spyOn(operatorMediaApi, 'uploadStaffFile')
      .mockResolvedValue('staff-media-1')
    render(<UploadMediaPage missionId="m" inspectionCorrectionId={inspectionCorrectionId} />)

    const picker = await screen.findByLabelText(
      'Chọn ảnh/video từ máy tính',
    )
    fireEvent.change(picker, {
      target: {
        files: [new File(['drone capture'], 'capture.jpg', { type: 'image/jpeg' })],
      },
    })

    fireEvent.change(await screen.findByLabelText('Thời gian chụp/quay — giờ Việt Nam (UTC+7): capture.jpg'), { target: { value: '2026-10-05T07:00' } })
    if (inspectionCorrectionId) {
      fireEvent.change(screen.getByLabelText('Lý do xác nhận hoặc điều chỉnh thời gian: capture.jpg'), { target: { value: 'Xác nhận từ nhật ký drone' } })
    } else {
      fireEvent.click(screen.getByText('Xác nhận thời gian'))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Tải lên các tệp đã xác nhận' }))
    await waitFor(() =>
      expect(uploadStaffFile).toHaveBeenCalledWith(
        'm',
        'd',
        expect.any(File),
        '2026-10-05T00:00:00.000Z',
        expect.any(Function),
        expect.objectContaining({ captureTimeSource: inspectionCorrectionId ? 'STAFF_CONFIRMED' : 'STAFF_ENTERED' }),
        expect.any(String),
        inspectionCorrectionId,
      ),
    )
  })

  it('prefers local video and falls back to the server poster when local poster fails', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
    })
    vi.mocked(operatorMediaApi.reviewItems).mockResolvedValue([
      {
        ...media,
        backendMediaId: 'server-video',
        mediaType: 'VIDEO',
        contentType: 'video/mp4',
        fileName: 'clip.mp4',
        status: 'AVAILABLE',
        localAvailable: true,
      },
    ])
    vi.mocked(operatorMissionMediaApi.list).mockResolvedValue({
      items: [
        {
          mediaId: 'server-video',
          missionId: 'm',
          deviceId: 'd',
          mediaType: 'VIDEO',
          fileName: 'clip.mp4',
          contentType: 'video/mp4',
          fileSize: 200,
          capturedAt: media.capturedAt,
          availableAt: null,
          downloadUrl: 'https://example.test/original.mp4',
          thumbnailUrl: 'https://example.test/poster.jpg',
          previewUrl: 'https://example.test/preview.mp4',
          status: 'AVAILABLE',
          urlExpiresAt: '',
        },
      ],
      page: 0,
      totalItems: 1,
      totalPages: 1,
      first: true,
      last: true,
    })
    render(<UploadMediaPage missionId="m" />)
    const open = await screen.findByRole('button', {
      name: 'Xem video clip.mp4',
    })
    expect(open.querySelector('img')).toHaveAttribute(
      'src',
      operatorMediaApi.thumbnailUrl('local'),
    )
    fireEvent.error(open.querySelector('img')!)
    expect(open.querySelector('img')).toHaveAttribute('src', 'https://example.test/poster.jpg')
    expect(document.querySelector('video')).toBeNull()
    fireEvent.click(open)
    expect(
      await screen.findByLabelText('clip.mp4', { selector: 'video' }),
    ).toHaveAttribute('src', operatorMediaApi.previewUrl('local'))
  })
  it('keeps readonly acceptance free of the removed contact notice', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canInspectDevice: true,
      canAssessMonitoringChecklist: true,
      canExecuteMonitoringChecklist: false,
    })
    render(<UploadMediaPage missionId="m" />)

    await screen.findAllByText('capture.jpg')
    expect(screen.queryByText('Liên hệ Manager')).toBeNull()
    expect(screen.queryByText('Liên hệ người nghiệm thu')).toBeNull()
    expect(screen.queryByRole('link', { name: /Gọi 090/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tải tất cả lên' })).toBeNull()
  })
  it.each([
    { canAssess: false, canInspect: true, confirmed: false },
    { canAssess: true, canInspect: false, confirmed: false },
    { canAssess: true, canInspect: true, confirmed: true },
  ])(
    'gates media review by assessment permission and frozen result: $canAssess / $canInspect / $confirmed',
    async ({ canAssess, canInspect, confirmed }) => {
      active.status = 'IN_PROGRESS'
      if (confirmed)
        vi.mocked(missionApi.getMissionResult).mockResolvedValue({
          missionId: 'm',
          approvalStatus: 'APPROVED',
          inspectorConfirmed: true,
        } as never)
      vi.mocked(missionApi.getPermissions).mockResolvedValue({
        ...permissions,
        canInspectDevice: canInspect,
        canAssessMonitoringChecklist: canAssess,
        canAttachChecklistEvidence: true,
        canExecuteMonitoringChecklist: false,
      })
      vi.mocked(operatorMissionMediaApi.list).mockResolvedValue({
        items: [
          {
            mediaId: 'backend-media',
            missionId: 'm',
            deviceId: 'd',
            mediaType: 'IMAGE',
            status: 'PENDING_MANAGER_APPROVAL',
            fileName: 'pilot-upload.jpg',
            contentType: 'image/jpeg',
            fileSize: 200,
            capturedAt: '2026-10-05T00:00:00Z',
            availableAt: null,
            downloadUrl: '/preview/pilot-upload.jpg',
          },
        ],
        page: 0,
        totalItems: 1,
        totalPages: 1,
        first: true,
        last: true,
      })
      const approve = vi
        .spyOn(operatorMissionMediaApi, 'approve')
        .mockResolvedValue({})

      render(<UploadMediaPage missionId="m" />)

      await screen.findAllByText('pilot-upload.jpg')
      if (!canAssess || confirmed) {
        expect(
          screen.queryByRole('button', { name: 'Duyệt bằng chứng' }),
        ).toBeNull()
        expect(approve).not.toHaveBeenCalled()
        return
      }
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Duyệt bằng chứng',
        }),
      )
      await waitFor(() =>
        expect(approve).toHaveBeenCalledWith('m', 'backend-media'),
      )
      expect(screen.getByText('Đã duyệt bằng chứng.')).toBeInTheDocument()
    },
  )
  it('shows rejected media as uploaded, prevents duplicate transfer, and blocks checklist attachment', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
      canAttachChecklistEvidence: true,
    })
    vi.mocked(operatorMediaApi.reviewItems).mockResolvedValue([
      {
        ...media,
        backendMediaId: 'rejected-media',
        status: 'REJECTED',
      },
    ])
    vi.mocked(operatorMediaApi.status).mockResolvedValue({
      status: 'REJECTED',
      attemptNumber: 1,
    } as never)

    render(<UploadMediaPage missionId="m" />)

    expect(await screen.findAllByText('Bị từ chối')).toHaveLength(2)
    expect(
      screen.getByText(
        'Ảnh/video đã bị từ chối. Liên hệ nghiệm thu viên để biết thêm.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tải ảnh lên' })).toBeNull()
    expect(screen.queryByText('Gắn vào danh sách kiểm tra')).toBeNull()
    expect(
      screen.queryByRole('progressbar', { name: 'ảnh/video đã tải lên' }),
    ).not.toBeInTheDocument()
  })
  it('moves an uploaded media card directly without uploading or attaching again', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions, canAttachChecklistEvidence: true, canDetachChecklistEvidence: true,
    })
    vi.mocked(operatorMediaApi.reviewItems).mockResolvedValue([{ ...media, backendMediaId: 'owned', status: 'AVAILABLE' }])
    const snapshot = await checklistExecutionApi.getMissionChecklistExecutions('m')
    const source = snapshot.executions[0]
    vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({
      ...snapshot, executions: [
        { ...source, evidence: [{ mediaId: 'owned', evidenceId: 'link' }] as typeof source.evidence },
        { ...source, id: 'target', content: 'North fence', version: 2 },
      ],
    })
    const transfer = vi.spyOn(checklistEvidenceApi, 'transfer').mockResolvedValue(undefined)
    const upload = vi.spyOn(operatorMediaApi, 'upload')
    const attach = vi.spyOn(checklistEvidenceApi, 'batch')
    render(<UploadMediaPage missionId="m" />)
    fireEvent.click(await screen.findByLabelText('Thêm thao tác'))
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển bằng chứng' }))
    fireEvent.change(await screen.findByLabelText('Chọn mục nhận bằng chứng'), { target: { value: 'target' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chuyển bằng chứng' }))
    await waitFor(() => expect(transfer).toHaveBeenCalledExactlyOnceWith('m', {
      mediaId: 'owned', sourceExecutionId: source.id, targetExecutionId: 'target',
      sourceExpectedVersion: source.version, targetExpectedVersion: 2,
    }))
    expect(upload).not.toHaveBeenCalled()
    expect(attach).not.toHaveBeenCalled()
  })

  it('queues one capture for the final selected checklist execution', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
      canAttachChecklistEvidence: true,
      canExecuteMonitoringChecklist: false,
    })
    const snapshot =
      await checklistExecutionApi.getMissionChecklistExecutions('m')
    vi.mocked(
      checklistExecutionApi.getMissionChecklistExecutions,
    ).mockResolvedValue({
      ...snapshot,
      executions: [
        snapshot.executions[0],
        {
          ...snapshot.executions[0],
          id: 'e2',
          content: 'Khu vực phía Bắc',
          version: 2,
        },
      ],
    })
    vi.spyOn(operatorMediaApi, 'upload').mockImplementation(
      async (_item, _manual, prepared) => {
        await prepared?.('backend-media')
        return 'backend-media'
      },
    )
    const attach = vi.spyOn(checklistEvidenceApi, 'batch').mockResolvedValue([])
    render(<UploadMediaPage missionId="m" />)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Gắn vào hạng mục' }),
    )
    fireEvent.click(
      await screen.findByRole('checkbox', { name: /Quan sát hàng rào/ }),
    )
    fireEvent.click(screen.getByRole('checkbox', { name: /Khu vực phía Bắc/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Gắn vào 1 mục' }))
    await waitFor(() =>
      expect(attach.mock.calls.flatMap((call) => call[2])).toEqual([
        { executionId: 'e2', expectedVersion: 2 },
      ]),
    )
  })
  it('uploads then attaches using backend media id and recovers attach failure without another upload', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
      canAttachChecklistEvidence: true,
      canExecuteMonitoringChecklist: false,
    })
    vi.mocked(operatorMediaApi.reviewItems).mockResolvedValue([
      { ...media, sourceType: 'DRONE_CAMERA' },
    ])
    const upload = vi
      .spyOn(operatorMediaApi, 'upload')
      .mockImplementation(async (_item, _manual, prepared) => {
        await prepared?.('backend-media')
        return 'backend-media'
      })
    const attach = vi
      .spyOn(checklistEvidenceApi, 'batch')
      .mockRejectedValueOnce(new Error('attach failed'))
      .mockResolvedValue([])
    render(<UploadMediaPage missionId="m" />)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Gắn vào hạng mục' }),
    )
    fireEvent.click(
      await screen.findByRole('checkbox', { name: /Quan sát hàng rào/ }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gắn vào 1 mục' }))
    // IndexedDB recovery includes a bounded 10-second wait, so the test deadline must cover it.
    await screen.findByRole('button', { name: 'Thử lại' }, { timeout: 10000 })
    expect(attach).toHaveBeenCalledWith('m', 'backend-media', [
      { executionId: 'e', expectedVersion: 4 },
    ])
    fireEvent.click(
      await screen.findByRole(
        'button',
        { name: 'Thử lại' },
        { timeout: 10000 },
      ),
    )
    await waitFor(() => expect(attach).toHaveBeenCalledTimes(2))
    expect(upload).toHaveBeenCalledOnce()
  }, 15000)
  it('shows captured images and lets a reporting pilot edit status without assessment', async () => {
    render(<UploadMediaPage missionId="m" mode="checklist" />)
    await screen.findByText('Quan sát hàng rào')
    fireEvent.click(
      await screen.findByRole('button', { name: /Quan sát hàng rào/ }),
    )
    expect(await screen.findByText('Cập nhật mục')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Danh sách ảnh/video' }),
    ).toHaveAttribute('href', '#portal/staff/upload/m')
    if (!screen.queryByText('Cập nhật mục'))
      fireEvent.click(
        await screen.findByRole('button', { name: /Quan sát hàng rào/ }),
      )
    fireEvent.click(await screen.findByText('Cập nhật mục'))
    expect(screen.getByRole('button', { name: 'Bắt đầu' })).toBeEnabled()
    expect(screen.queryByLabelText('Đánh giá nghiệm thu')).toBeNull()
  })
  it('lets only the Inspector edit the acceptance assessment', async () => {
    active.status = 'IN_PROGRESS'
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canInspectDevice: true,
      canAssessMonitoringChecklist: true,
      canExecuteMonitoringChecklist: false,
      canSubmitMissionResult: false,
    })

    render(<UploadMediaPage missionId="m" mode="checklist" />)

    if (!screen.queryByText('Cập nhật mục'))
      fireEvent.click(
        await screen.findByRole('button', { name: /Quan sát hàng rào/ }),
      )
    fireEvent.click(await screen.findByText('Cập nhật mục'))
    expect(screen.queryByLabelText('Trạng thái thực hiện')).toBeNull()
    expect(screen.getByLabelText('Đánh giá nghiệm thu')).toBeEnabled()
  })
  it('saves a checklist item directly on upload screen with expectedVersion', async () => {
    active.status = 'COMPLETED'
    const baseline = await checklistExecutionApi.getMissionChecklistExecutions('m')
    vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({ ...baseline,
      executions: baseline.executions.map(row => ({ ...row, executionStatus: 'IN_PROGRESS', evidenceRequirementSatisfied: true })),
    })
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canSubmitMissionResult: true,
    })
    const save = vi
      .spyOn(checklistExecutionApi, 'updateMissionChecklistExecution')
      .mockImplementation(async () => {
        vi.mocked(
          checklistExecutionApi.getMissionChecklistExecutions,
        ).mockResolvedValue({
          missionId: 'm',
          legacySnapshot: false,
          readyForSubmission: true,
          readyForFinalApproval: true,
          executions: [],
        })
        return {} as never
      })
    render(<UploadMediaPage missionId="m" mode="checklist" />)
    if (!screen.queryByText('Cập nhật mục'))
      fireEvent.click(
        await screen.findByRole('button', { name: /Quan sát hàng rào/ }),
      )
    fireEvent.click(await screen.findByText('Cập nhật mục'))
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn thành' }))
    fireEvent.click(screen.getByText('Lưu mục'))
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        'm',
        'e',
        expect.objectContaining({
          expectedVersion: 4,
          executionStatus: 'COMPLETED',
        }),
      ),
    )
    expect(
      screen.queryByRole('button', { name: 'Xác nhận nghiệm thu' }),
    ).toBeNull()
    expect(active.reload).toHaveBeenCalled()
  })
  it('keeps checklist and media as separate primary pages', async () => {
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    expect(screen.queryByText('Chỉnh sửa')).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Hạng mục giám sát thực hiện' }),
    ).toHaveAttribute('href', '#portal/staff/checklist/m')
    expect(screen.queryByText('Upload ảnh')).not.toBeInTheDocument()
  })
  it('does not claim batch success after an upload fails', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
    })
    vi.spyOn(operatorMediaApi, 'upload').mockRejectedValue(
      new Error('S3 upload failed'),
    )
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    const uploadAll = await screen.findByRole('button', { name: 'Tải tất cả lên' })
    await waitFor(() => expect(uploadAll).toBeEnabled())
    fireEvent.click(uploadAll)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tải tệp lên kho lưu trữ. Kiểm tra kết nối rồi thử lại.',
    )
    expect(screen.queryByText(/Đã gửi các tệp chờ tải/)).toBeNull()
  })

  // Completion and result submission moved to the postflight review step; the
  // media workspace must never expose or trigger them (gating logic is covered
  // in MissionResultActions.test.tsx).
  const resultControls = () => [
    screen.queryByRole('button', { name: 'Xác nhận nghiệm thu' }),
    screen.queryByRole('button', { name: 'Xác nhận hoàn thành nhiệm vụ' }),
  ]

  it('does not offer completion or submission to a multi-role actor', async () => {
    active.status = 'IN_PROGRESS'
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canCompleteMission: true,
      canSubmitMissionResult: true,
      canAssessMonitoringChecklist: true,
    })
    vi.mocked(
      checklistExecutionApi.getMissionChecklistExecutions,
    ).mockResolvedValue({
      missionId: 'm',
      legacySnapshot: false,
      readyForSubmission: true,
      readyForFinalApproval: true,
      readyForMissionCompletion: true,
      executions: [],
    })
    const complete = vi.spyOn(missionApi, 'completeMission')
    const submit = vi.spyOn(missionApi, 'submitMissionResult')
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    expect(resultControls()).toEqual([null, null])
    expect(complete).not.toHaveBeenCalled()
    expect(submit).not.toHaveBeenCalled()
  })

  it('shows no submit action when a result is already pending approval', async () => {
    active.status = 'COMPLETED'
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canSubmitMissionResult: true,
      canAssessMonitoringChecklist: true,
    })
    vi.mocked(missionApi.getMissionResult).mockResolvedValue({
      id: 'r',
      missionId: 'm',
      status: 'COMPLETED',
      approvalStatus: 'PENDING_MANAGER_APPROVAL',
    } as never)
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    expect(resultControls()).toEqual([null, null])
  })

  it('never submits with an incomplete checklist', async () => {
    active.status = 'COMPLETED'
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canSubmitMissionResult: true,
      canAssessMonitoringChecklist: true,
    })
    const submit = vi.spyOn(missionApi, 'submitMissionResult')
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    expect(resultControls()).toEqual([null, null])
    expect(submit).not.toHaveBeenCalled()
  })

  it('does not implicitly attach evidence, complete or submit', async () => {
    active.status = 'COMPLETED'
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canSubmitMissionResult: true,
      canAssessMonitoringChecklist: true,
      canAttachChecklistEvidence: true,
    })
    const snapshot =
      await checklistExecutionApi.getMissionChecklistExecutions('m')
    vi.mocked(
      checklistExecutionApi.getMissionChecklistExecutions,
    ).mockResolvedValue({
      ...snapshot,
      executions: [
        {
          ...snapshot.executions[0],
          executionStatus: 'COMPLETED',
          minimumEvidenceCount: 1,
          eligibleEvidenceCount: 0,
        },
      ],
    })
    const attach = vi.spyOn(checklistEvidenceApi, 'batch')
    const complete = vi.spyOn(missionApi, 'completeMission')
    const submit = vi.spyOn(missionApi, 'submitMissionResult')
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    expect(resultControls()).toEqual([null, null])
    expect(attach).not.toHaveBeenCalled()
    expect(complete).not.toHaveBeenCalled()
    expect(submit).not.toHaveBeenCalled()
  })

  it('does not submit with unapproved media despite operational readiness', async () => {
    active.status = 'COMPLETED'
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canSubmitMissionResult: true,
      canAssessMonitoringChecklist: true,
    })
    vi.mocked(
      checklistExecutionApi.getMissionChecklistExecutions,
    ).mockResolvedValue({
      missionId: 'm',
      legacySnapshot: false,
      readyForSubmission: true,
      readyForFinalApproval: false,
      executions: [],
      blockingReasons: ['MEDIA_APPROVAL_REQUIRED'],
    })
    const complete = vi.spyOn(missionApi, 'completeMission')
    const submit = vi.spyOn(missionApi, 'submitMissionResult')
    render(<UploadMediaPage missionId="m" />)
    await screen.findByAltText('capture.jpg')
    expect(resultControls()).toEqual([null, null])
    expect(submit).not.toHaveBeenCalled()
    expect(complete).not.toHaveBeenCalled()
  })

  it('refreshes permissions and fails closed after a permission fetch failure', async () => {
    vi.mocked(missionApi.getPermissions).mockResolvedValue({
      ...permissions,
      canUploadMedia: true,
    })
    render(<UploadMediaPage missionId="m" />)
    await screen.findByRole('button', { name: 'Tải tất cả lên' })
    vi.mocked(missionApi.getPermissions).mockRejectedValue(new Error('denied'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Làm mới' })[0])
    await screen.findByText('Chỉ xem ảnh/video')
    expect(screen.queryByRole('button', { name: 'Tải tất cả lên' })).toBeNull()
    expect(screen.queryByText('Tải ảnh lên')).toBeNull()
  })
})

it('embeds only requested checklist items without duplicating the handoff/correction panels', async () => {
  const baseline = await checklistExecutionApi.getMissionChecklistExecutions('m')
  vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({ ...baseline,
    executions: [...baseline.executions, { ...baseline.executions[0], id: 'unrelated', orderChecklistItemId: 'other', content: 'Không thuộc phạm vi bổ sung' }],
  })
  render(<UploadMediaPage missionId="m" mode="checklist" embedded executionIds={['e']} />)
  expect(await screen.findByText('Quan sát hàng rào')).toBeInTheDocument()
  expect(screen.queryByText('Không thuộc phạm vi bổ sung')).toBeNull()
  expect(screen.queryByRole('region', { name: 'Hồ sơ nghiệm thu' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Yêu cầu bổ sung kết quả' })).toBeNull()
})


it('redirects an old postflight dossier link to the main Inspector screen', async () => {
  active.actualEndAt = '2026-11-16T12:00:00Z'
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ ...permissions, canAccessMissionInspection: true })
  render(<UploadMediaPage missionId="m" mode="checklist" />)
  await waitFor(() => expect(window.location.hash).toBe('#portal/staff/inspection/m'))
  expect(screen.queryByRole('heading', { name: 'Danh sách kiểm tra' })).toBeNull()
})

it('redirects reporting Staff away from the retired dossier screen', async () => {
  active.actualEndAt = '2026-11-16T12:00:00Z'
  render(<UploadMediaPage missionId="m" mode="checklist" />)
  await waitFor(() => expect(window.location.hash).toBe('#portal/staff/missions/m'))
})

it('shows import and the open media library without task or recovery panels in the correction upload step', async () => {
  vi.mocked(operatorMediaApi.workspaceLibrary).mockResolvedValue([{ ...media, backendMediaId: 'uploaded-capture' }])
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ ...permissions, canUploadMedia: true })
  const view = render(<UploadMediaPage missionId="m" mode="media" embedded correctionStage="evidence" />)
  expect(await screen.findByLabelText('Chọn ảnh/video từ máy tính')).toBeInTheDocument()
  expect(await screen.findByTitle('capture.jpg')).toBeVisible()
  expect(flightControlApi.bindSession).not.toHaveBeenCalled()
  expect(operatorMediaApi.reviewItems).not.toHaveBeenCalled()
  expect(view.container.querySelector('.upload-media-page')).toHaveClass('is-correction-upload')
  expect(view.container.querySelector('.upload-media-correction-library')).not.toBeNull()
  expect(view.container.querySelector('.upload-media-transfer')).toBeNull()
  expect(screen.queryByText('Trạng thái tải lên và khôi phục')).toBeNull()
  expect(screen.queryByText(/Tác vụ bằng chứng/)).toBeNull()
})

it('uses remote previews, hides controller controls and offers removal for uploaded drone files during correction', async () => {
  vi.mocked(missionApi.getPermissions).mockResolvedValue({ ...permissions, canUploadMedia: true })
  vi.mocked(operatorMediaApi.status).mockResolvedValue({ status: 'AVAILABLE', attemptNumber: 1 } as never)
  vi.mocked(operatorMediaApi.workspaceLibrary).mockResolvedValue([
    { ...media, backendMediaId: 'server-image', version: 3, status: 'AVAILABLE', staffCreated: false,
      uploadChannel: 'FLIGHT_CONTROLLER', localPreviewUrl: 'http://controller/local.jpg',
      previewUrl: 'https://example.test/server-preview.jpg', thumbnailUrl: 'https://example.test/server-thumb.jpg' },
    { ...media, localMediaId: 'video', backendMediaId: 'server-video', version: 4, status: 'AVAILABLE', staffCreated: false,
      uploadChannel: 'FLIGHT_CONTROLLER', mediaType: 'VIDEO', contentType: 'video/mp4', fileName: 'clip.mp4',
      localPreviewUrl: 'http://controller/local.mp4', thumbnailUrl: 'https://example.test/server-poster.jpg',
      previewUrl: 'https://example.test/server-preview.mp4' },
  ])
  const view = render(<UploadMediaPage missionId="m" mode="media" embedded correctionStage="evidence" />)
  expect(await screen.findByRole('button', { name: 'Gỡ ảnh/video: capture.jpg' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gỡ ảnh/video: clip.mp4' })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Kiểm tra bản gốc' })).toHaveLength(2)
  expect(screen.queryByRole('button', { name: 'Xem tệp trên thiết bị' })).toBeNull()
  expect(screen.queryByText('Xem trước')).toBeNull()
  expect(view.container.querySelector('.upload-media-more')).toBeNull()
  expect(screen.getByAltText('capture.jpg')).toHaveAttribute('src', 'https://example.test/server-thumb.jpg')
  expect(screen.getByRole('button', { name: 'Xem video clip.mp4' }).querySelector('img')).toHaveAttribute('src', 'https://example.test/server-poster.jpg')
})
it('does not restore a removed server asset from the old controller manifest', async () => {
  vi.mocked(operatorMediaApi.workspaceLibrary).mockResolvedValue([{ ...media, backendMediaId: 'removed', status: 'AVAILABLE' }])
  vi.mocked(operatorMediaApi.status).mockResolvedValue({ status: 'REMOVED', attemptNumber: 1 } as never)
  const view = render(<UploadMediaPage missionId="m" mode="media" embedded correctionStage="evidence" />)
  await waitFor(() => expect(operatorMediaApi.status).toHaveBeenCalledWith('removed'))
  await waitFor(() => expect(view.container.querySelectorAll('.upload-media-card')).toHaveLength(0))
})

it('reserves the upload section before permissions arrive while keeping the media list visible', async () => {
  let resolvePermissions!: (value: typeof permissions) => void
  const pending = new Promise<typeof permissions>(resolve => { resolvePermissions = resolve })
  vi.mocked(missionApi.getPermissions).mockReturnValue(pending)
  render(<UploadMediaPage missionId="m" mode="media" embedded correctionStage="evidence" />)
  expect(screen.getByRole('status', { name: 'Đang chuẩn bị khu vực tải tệp…' })).toBeInTheDocument()
  expect(screen.queryByLabelText('Chọn ảnh/video từ máy tính')).toBeNull()
  await act(async () => { resolvePermissions({ ...permissions, canUploadMedia: true }) })
  expect(await screen.findByLabelText('Chọn ảnh/video từ máy tính')).toBeInTheDocument()
  expect(screen.queryByRole('status', { name: 'Đang chuẩn bị khu vực tải tệp…' })).toBeNull()
})

it('does not offer a controller-only capture as a correction file after the flight', async () => {
  vi.mocked(operatorMediaApi.reviewItems).mockResolvedValue([{ ...media, fileName: 'only-on-drone.jpg', backendMediaId: undefined, uploadChannel: 'FLIGHT_CONTROLLER', localAvailable: true }])
  render(<UploadMediaPage missionId="m" mode="media" embedded correctionStage="evidence" />)
  await screen.findByText('Danh sách ảnh/video')
  expect(screen.queryByText('only-on-drone.jpg')).not.toBeInTheDocument()
})

it('passes correction readiness to the checklist presentation despite a previously completed execution', async () => {
  const baseline = await checklistExecutionApi.getMissionChecklistExecutions('m')
  vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({ ...baseline,
    executions: baseline.executions.map(row => ({ ...row, executionStatus: 'COMPLETED', evidenceReady: true })),
  })
  const view = render(<UploadMediaPage missionId="m" mode="checklist" embedded correctionStage="evidence" completionReadiness={{ e: false }} />)
  await screen.findByText('Quan sát hàng rào')
  expect(view.container.querySelector('.mc-item')).not.toHaveClass('is-done')
  expect(view.container.querySelector('.mc-row')).not.toHaveTextContent('Hoàn thành')
})

it('keeps the Pilot upload library free of the redundant mission quantity banner', async () => {
  active.status='IN_PROGRESS'
  const base=await checklistExecutionApi.getMissionChecklistExecutions('m')
  vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({...base, evidenceQuantity: {
    requiredImages: 5, requiredVideos: 1, requiredFiles: 6, distinctImages: 4, distinctVideos: 1,
    missingImages: 1, missingVideos: 0, missingFiles: 1,
    checklists: [{checklistId: 'h',missingImages: 1,missingVideos: 0,missingFiles: 1}],ready: false,
  }})
  render(<UploadMediaPage missionId="m" mode="media" />)
  await waitFor(() => expect(checklistExecutionApi.getMissionChecklistExecutions).toHaveBeenCalled())
  expect(screen.queryByText(/Đã gắn 4\/5 ảnh/)).toBeNull()
})

describe('Laptop execution workspace', () => {
  function setup() {
    active.status = 'IN_PROGRESS'
    vi.spyOn(missionApi, 'getMissionById').mockResolvedValue({ id: 'm', status: 'IN_PROGRESS', missionCode: 'MS-1' } as never)
    vi.mocked(missionApi.getPermissions).mockResolvedValue({ ...permissions, canControlFlight: true, canUploadMedia: true })
    vi.spyOn(missionApi, 'markReturning').mockResolvedValue({} as never)
    vi.spyOn(missionApi, 'startPostflight').mockResolvedValue({} as never)
  }

  it('starts only pending items with their own version', async () => {
    setup()
    const baseline = await checklistExecutionApi.getMissionChecklistExecutions('m')
    const first = baseline.executions[0]
    vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({
      ...baseline, executions: [
        first,
        { ...first, id: 'second', version: 8 },
        { ...first, id: 'active', executionStatus: 'IN_PROGRESS' },
        { ...first, id: 'fulfilled', fulfilledByMissionId: 'previous' },
      ],
    })
    const update = vi.spyOn(checklistExecutionApi, 'updateMissionChecklistExecution')
      .mockResolvedValue({ ...first, executionStatus: 'IN_PROGRESS' })
    render(<MissionExecutionPage missionId="m" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Bắt đầu tất cả (2)' }))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2))
    expect(update).toHaveBeenNthCalledWith(1, 'm', first.id,
      expect.objectContaining({ executionStatus: 'IN_PROGRESS', expectedVersion: first.version }))
    expect(update).toHaveBeenNthCalledWith(2, 'm', 'second',
      expect.objectContaining({ executionStatus: 'IN_PROGRESS', expectedVersion: 8 }))
  })

  it('opens the four steps without a controller and blocks incomplete evidence', async () => {
    setup()
    render(<MissionExecutionPage missionId="m" />)
    await screen.findByText(/Quan sát hàng rào/)
    expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tải ảnh/video' }))
    await screen.findByLabelText('Chọn ảnh/video từ máy tính')
    expect(screen.getByRole('button', { name: 'Quay lại' })).toBeEnabled()
    expect(operatorMediaApi.workspaceLibrary).toHaveBeenCalledWith('m')
    expect(operatorMediaApi.reviewItems).not.toHaveBeenCalled()
    expect(flightControlApi.bindSession).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Gắn bằng chứng' }))
    await screen.findByText(/Quan sát hàng rào/)
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra kết quả' }))
    expect(await screen.findByRole('button', { name: 'Hoàn thành bay' })).toBeDisabled()
    expect(missionApi.markReturning).not.toHaveBeenCalled()
  })

  it('rechecks evidence before returning and only retries postflight after return succeeded', async () => {
    setup()
    const get = vi.mocked(checklistExecutionApi.getMissionChecklistExecutions)
    const ready = { ...await get('m'), readyForSubmission: true }
    get.mockResolvedValue(ready)
    render(<MissionExecutionPage missionId="m" initialStep="submit" />)
    const button = await screen.findByRole('button', { name: 'Hoàn thành bay' })
    await waitFor(() => expect(button).toBeEnabled())
    expect(screen.queryByText('Đã đủ')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    get.mockResolvedValueOnce({ ...ready, readyForSubmission: false })
    fireEvent.click(button)
    await screen.findByRole('alert')
    expect(missionApi.markReturning).not.toHaveBeenCalled()
    await waitFor(() => expect(button).toBeEnabled())
    vi.mocked(missionApi.startPostflight).mockRejectedValueOnce(new Error('offline'))
    vi.mocked(missionApi.getMissionById).mockResolvedValue({ id: 'm', status: 'IN_PROGRESS',
      deviceAssignments: [{deviceRole:'MAIN', status:'RETURNING'}] } as never)
    fireEvent.click(button)
    fireEvent.click(await screen.findByRole('button', { name: 'Kiểm tra sau bay' }))
    await waitFor(() => expect(window.location.hash).toBe('#portal/staff/postflight/m'))
    expect(missionApi.markReturning).toHaveBeenCalledTimes(1)
    expect(missionApi.startPostflight).toHaveBeenCalledTimes(2)
  })

  it('groups items by monitoring object, shows customer request + manager guidance, and exposes the map', async () => {
    setup()
    vi.mocked(missionApi.getMissionById).mockResolvedValue({
      id: 'm',
      status: 'IN_PROGRESS',
      missionCode: 'MS-1',
      address: 'Tăng Nhơn Phú, Hồ Chí Minh',
      latitude: 10.84,
      longitude: 106.79,
      monitoringObjects: [
        { id: 'obj-1', name: 'Sân thể thao', checklistCount: 1, imageCount: 2, videoCount: 0 },
        { id: 'obj-2', name: 'Nhà và công trình', checklistCount: 1, imageCount: 2, videoCount: 0 },
      ],
    } as never)
    const baseline = await checklistExecutionApi.getMissionChecklistExecutions('m')
    const first = baseline.executions[0]
    vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({
      ...baseline,
      executions: [
        {
          ...first,
          id: 'ex-1',
          objectId: 'obj-1',
          objectName: 'Sân thể thao',
          content: 'Chụp tổng quan đối tượng',
          customerRequestDescription: 'Thấy trọn sân bóng và vạch biên.',
          customerExpectedOutputs: ['Rõ toàn bộ mặt sân'],
          description: 'Bay ở độ cao 45m giữ góc nghiêng 60 độ.',
          executionSteps: ['Chụp 2 góc đối diện'],
        },
        {
          ...first,
          id: 'ex-2',
          objectId: 'obj-2',
          objectName: 'Nhà và công trình',
          content: 'Chụp tổng quan đối tượng',
          customerRequestDescription: 'Bao quát mái nhà và lối vào.',
          customerExpectedOutputs: ['Rõ phần mái'],
        },
      ],
    })

    render(<MissionExecutionPage missionId="m" />)

    expect(await screen.findByRole('heading', { name: 'Thực hiện hạng mục giám sát MS-1' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Bản đồ vệ tinh nhiệm vụ' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Xem trên bản đồ' })).toHaveLength(2)
    expect(screen.getAllByText('Sân thể thao').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Nhà và công trình').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Thấy trọn sân bóng và vạch biên.').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Bay ở độ cao 45m giữ góc nghiêng 60 độ.')).toBeInTheDocument()
    expect(screen.getAllByText('Bao quát mái nhà và lối vào.').length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn đối tượng: Sân thể thao' }))
    expect(screen.getAllByText('Bao quát mái nhà và lối vào.').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('Bay ở độ cao 45m giữ góc nghiêng 60 độ.')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn bản đồ' }))
    expect(screen.queryByRole('region', { name: 'Bản đồ vệ tinh nhiệm vụ' })).toBeNull()
  })

  it('starts only the selected object pending items when clicking Bắt đầu đối tượng', async () => {
    setup()
    const baseline = await checklistExecutionApi.getMissionChecklistExecutions('m')
    const first = baseline.executions[0]
    vi.mocked(checklistExecutionApi.getMissionChecklistExecutions).mockResolvedValue({
      ...baseline,
      executions: [
        { ...first, id: 'o1-a', objectId: 'obj-1', objectName: 'Sân thể thao', version: 1 },
        { ...first, id: 'o1-b', objectId: 'obj-1', objectName: 'Sân thể thao', version: 2 },
        { ...first, id: 'o2-a', objectId: 'obj-2', objectName: 'Nhà và công trình', version: 3 },
      ],
    })
    const update = vi.spyOn(checklistExecutionApi, 'updateMissionChecklistExecution')
      .mockResolvedValue({ ...first, executionStatus: 'IN_PROGRESS' })

    render(<MissionExecutionPage missionId="m" />)
    const startButtons = await screen.findAllByRole('button', { name: /Bắt đầu đối tượng/ })
    expect(startButtons).toHaveLength(2)
    fireEvent.click(startButtons[0])

    await waitFor(() => expect(update).toHaveBeenCalledTimes(2))
    expect(update).toHaveBeenNthCalledWith(1, 'm', 'o1-a', expect.objectContaining({ executionStatus: 'IN_PROGRESS', expectedVersion: 1 }))
    expect(update).toHaveBeenNthCalledWith(2, 'm', 'o1-b', expect.objectContaining({ executionStatus: 'IN_PROGRESS', expectedVersion: 2 }))
  })
})

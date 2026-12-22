import { reworkFlightStartAllowed } from '../../lib/reworkFlightSchedule'
import { missionCreatePageMessages } from '../../pages/MissionCreate/MissionCreatePage.messages'
import { useEffect, useRef, useState } from 'react'
import { DocumentPreviewDialog } from '../../../../shared/components/DocumentPreviewDialog'
import { missionsApi } from '../../api/missionsApi'
import { ApiError, apiRequest } from '../../../../shared/api/httpClient'
import { fetchAsset } from '../../../../shared/api/fetchAsset'
import { refundApi, type RefundResponse } from '../../../finance/refundApi'
import type {
  FlightPermitStatus,
  MissionResponse,
  PreferredTimeOption,
} from '../../types/missions'
import { Button, useToast } from '../../../../shared/components/ui'
import { getLanguage, useI18n } from '../../../../shared/i18n'
import { flightPermitCardMessages } from './FlightPermitCard.messages'
import { FlightPermitResources } from './FlightPermitResources'
import { groupStaffAssignments } from './missionDetailHelpers'
import { managerFeedbackMessages } from '../../feedback.messages'
import { localizeTimeslot } from '../../lib/viLabels'
import {
  customPreferredTimeOption,
  customPreferredTimeParts,
  isCustomPreferredTime,
  timeWindowId,
  timeWindowLabel,
} from '../../../customer/lib/createOrder/customPreferredTime'

export function FlightPermitCard({
  mission,
  onChanged,
  readOnly = false,
  depositPaid = false,
  orderPermitRejected = false,
  refundEligible,
  showResources = true,
}: {
  mission: MissionResponse
  onChanged: () => void
  readOnly?: boolean
  depositPaid?: boolean
  orderPermitRejected?: boolean
  refundEligible?: boolean
  showResources?: boolean
}) {
  const { t, lang } = useI18n(flightPermitCardMessages)
  const { t: permitCopy } = useI18n(missionCreatePageMessages)
  const { t: fb } = useI18n(managerFeedbackMessages)
  const toast = useToast()
  const executionStarted = Boolean(mission.actualStartAt) || ['IN_PROGRESS', 'AWAITING_REVIEW', 'PENDING_REVIEW', 'COMPLETED', 'FAILED', 'CANCELLED'].includes(mission.status)
  const inheritedPermitNeedsUpload = Boolean(mission.flightPermitReusedFromMissionId) && !executionStarted
  const status = inheritedPermitNeedsUpload ? 'PENDING' : mission.flightPermitStatus ?? 'NOT_REQUESTED'
  const canRequestDepositRefund =
    refundEligible ??
    ((status === 'REJECTED' || orderPermitRejected) && depositPaid)
  const assignedStaff = groupStaffAssignments(
    (mission.staffAssignments ?? []).filter(
      (assignment) => assignment.isCurrent !== false,
    ),
  )
  const acceptedStaffCount = assignedStaff.filter(
    (assignment) => assignment.responseStatus === 'ACCEPTED',
  ).length
  const allStaffAccepted =
    assignedStaff.length > 0 && acceptedStaffCount === assignedStaff.length
  const cancelled =
    mission.status === 'CANCELLED' || mission.orderStatus === 'CANCELLED'
  const permitFileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewKind, setPreviewKind] = useState<'image' | null>(null)
  const [savedPreview, setSavedPreview] = useState<{ url: string; image: boolean } | null>(null)
  const [openingDocument, setOpeningDocument] = useState(false)
  useEffect(() => () => {
    if (savedPreview) URL.revokeObjectURL(savedPreview.url)
  }, [savedPreview])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [action, setAction] = useState<'reschedule' | 'refund' | 'cancelOrder' | 'rejectPermit' | null>(null)
  const [refund, setRefund] = useState<RefundResponse | null>(null)
  const [refundLoaded, setRefundLoaded] = useState(false)
  const [refundLoadError, setRefundLoadError] = useState(false)
  const [newDate, setNewDate] = useState(() => toLocalInput(mission.scheduledStartAt).slice(0, 10))
  const [newStartTime, setNewStartTime] = useState(() => toLocalInput(mission.scheduledStartAt).slice(11, 16))
  const [newEndTime, setNewEndTime] = useState(() => toLocalInput(mission.scheduledEndAt).slice(11, 16))
  const newStart = newDate && newStartTime ? newDate + 'T' + newStartTime : ''
  const newEnd = newDate && newEndTime ? newDate + 'T' + newEndTime : ''
  const [customerConfirmed, setCustomerConfirmed] = useState(false)
  const [actionNote, setActionNote] = useState('')
  const [rescheduleScope, setRescheduleScope] = useState<
    'MISSION_ONLY' | 'ORDER_AND_MISSION'
  >('MISSION_ONLY')
  const [orderDateFrom, setOrderDateFrom] = useState(
    mission.orderPreferredDateFrom ?? '',
  )
  const [orderDateTo, setOrderDateTo] = useState(
    mission.orderPreferredDateTo ?? '',
  )
  const [orderPreferredTimeId, setOrderPreferredTimeId] = useState(
    timeWindowId(mission.orderPreferredTimeStart, mission.orderPreferredTimeEnd),
  )
  const [preferredTimes, setPreferredTimes] = useState<PreferredTimeOption[]>(
    [],
  )
  const orderTime = customPreferredTimeParts(orderPreferredTimeId)
  const selectedTimeOption = preferredTimes.some((item) => item.id === orderPreferredTimeId)
    ? orderPreferredTimeId
    : isCustomPreferredTime(orderPreferredTimeId)
      ? 'CUSTOM'
      : ''
  const hasSavedPermitFile = Boolean(mission.flightPermitDataUrl?.trim())
  // Planning creates a PENDING record even before the first filing.
  const canRecordFiling = status === 'NOT_REQUESTED' ||
    (status === 'PENDING' && !mission.flightPermitNote?.trim() && !hasSavedPermitFile &&
      !inheritedPermitNeedsUpload && !mission.flightPermitReplacementRequired)
  const hasPermitFile = hasSavedPermitFile || file !== null
  const assignmentError = /is not eligible for assignment:\s*([^\n]+)/i.exec(error)
  const assignmentReasons = assignmentError?.[1]?.split(',').map((reason) => reason.trim()) ?? []
  const maintenanceBlocked = assignmentReasons.some((reason) =>
    ['DEVICE_STATUS_MAINTENANCE', 'OPEN_MAINTENANCE_WORKFLOW'].includes(reason),
  )
  const usageUnverified = assignmentReasons.includes('VERIFIED_USAGE_OR_POLICY_MISSING')
  const localizedError = lang === 'vi' && assignmentError
    ? [
        maintenanceBlocked
          ? 'Thiết bị đang bảo trì hoặc còn phiếu bảo trì chưa đóng. Hãy đổi thiết bị hoặc chờ kỹ thuật xác nhận đã bảo trì xong rồi thử lại.'
          : 'Thiết bị được gán hiện chưa đủ điều kiện để xếp lịch.',
        usageUnverified ? 'Hệ thống cũng chưa đủ dữ liệu sử dụng đã xác minh hoặc chưa có cấu hình áp dụng cho thiết bị.' : '',
      ].filter(Boolean).join(' ')
    : error
  const confirmationError = /customer confirmation is required before rescheduling/i.test(error)
  const sameDayError = /phải cùng một ngày|cùng một ngày theo lịch mới|must start and end on the same day/i.test(error)
  const scheduleWindowHelp = 'Chọn ngày và giờ bay trong lịch khách hàng mong muốn.'
  const confirmationHelp = rescheduleScope === 'ORDER_AND_MISSION'
    ? 'Hãy hỏi khách về lịch mới. Nếu khách đồng ý, tích vào ô xác nhận rồi bấm Dời lịch.'
    : 'Chưa lưu được lịch nhiệm vụ. Hãy tải lại trang và thử lại.'
  const visibleError = hasPermitFile && error === t.permitFileRequired
    ? ''
    : lang === 'vi' && sameDayError
      ? scheduleWindowHelp
      : lang === 'vi' && confirmationError
      ? confirmationHelp
      : localizedError
  useEffect(() => {
    setFile(null)
  }, [mission.id, mission.flightPermitNote])

  useEffect(() => {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setPreviewUrl(null)
      setPreviewKind(null)
      return
    }
    let cancelled = false
    let createdBlobUrl: string | null = null

    const detectKind = (contentType?: string | null, fileName?: string | null, rawUrl?: string | null): 'image' | null => {
      const ct = (contentType ?? '').toLowerCase()
      const fn = (fileName ?? '').toLowerCase()
      const u = (rawUrl ?? '').toLowerCase()
      if (ct.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(fn) || u.startsWith('data:image/')) return 'image'
      return null
    }

    if (file) {
      const kind = detectKind(file.type, file.name)
      if (!kind) {
        setPreviewUrl(null)
        setPreviewKind(null)
        return
      }
      createdBlobUrl = URL.createObjectURL(file)
      setPreviewUrl(createdBlobUrl)
      setPreviewKind(kind)
      return () => {
        if (createdBlobUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(createdBlobUrl)
      }
    }

    const savedUrl = mission.flightPermitDataUrl?.trim()
    if (!savedUrl) {
      setPreviewUrl(null)
      setPreviewKind(null)
      return
    }

    const kind = detectKind(mission.flightPermitContentType, mission.flightPermitFileName, savedUrl)
    if (!kind) {
      setPreviewUrl(null)
      setPreviewKind(null)
      return
    }

    if (kind === 'image' && savedUrl.startsWith('data:image/')) {
      setPreviewUrl(savedUrl)
      setPreviewKind('image')
      return
    }

    void (async () => {
      try {
        let blob: Blob
        if (savedUrl.startsWith('data:')) {
          const commaIdx = savedUrl.indexOf(',')
          if (commaIdx < 0) return
          const b64 = savedUrl.slice(commaIdx + 1)
          const binary = atob(b64)
          const bytes = new Uint8Array(binary.length)
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
          blob = new Blob([bytes], { type: mission.flightPermitContentType || 'image/png' })
        } else {
          const res = await fetchAsset(savedUrl)
          if (!res.ok || cancelled) return
          const buf = await res.arrayBuffer()
          if (cancelled || buf.byteLength === 0) return
          blob = new Blob([buf], { type: mission.flightPermitContentType || 'image/png' })
        }
        if (cancelled) return
        createdBlobUrl = URL.createObjectURL(blob)
        setPreviewUrl(createdBlobUrl)
        setPreviewKind(kind)
      } catch {
        if (!cancelled) {
          setPreviewUrl(null)
          setPreviewKind(null)
        }
      }
    })()

    return () => {
      cancelled = true
      if (createdBlobUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(createdBlobUrl)
    }
  }, [file, mission.flightPermitDataUrl, mission.flightPermitContentType, mission.flightPermitFileName])

  useEffect(() => {
    const controller = new AbortController()
    setRefund(null)
    setRefundLoaded(false)
    setRefundLoadError(false)
    refundApi
      .getManagerOrderRefund(mission.orderId, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setRefund(value)
      })
      .catch((cause) => {
        if (controller.signal.aborted) return
        setRefund(null)
        if (!(cause instanceof ApiError && cause.status === 404))
          setRefundLoadError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefundLoaded(true)
      })
    return () => controller.abort()
  }, [mission.orderId])

  useEffect(() => {
    if (action !== 'reschedule' || rescheduleScope !== 'ORDER_AND_MISSION')
      return
    const controller = new AbortController()
    missionsApi
      .listPreferredTimes(controller.signal)
      .then(setPreferredTimes)
      .catch(() => setPreferredTimes([]))
    return () => controller.abort()
  }, [action, rescheduleScope])

  async function openSavedPermit(download: boolean) {
    const source = mission.flightPermitDataUrl?.trim()
    if (!source || openingDocument) return
    setOpeningDocument(true)
    try {
      const response = await fetchAsset(source)
      if (!response.ok) throw new Error('Permit unavailable')
      const blob = await response.blob()
      const contentType = (mission.flightPermitContentType || blob.type).toLowerCase()
      const image = /^(image\/(png|jpeg|webp|gif|bmp|avif))($|;)/.test(contentType)
      const pdf = /^application\/pdf($|;)/.test(contentType) ||
        /\.pdf$/i.test(mission.flightPermitFileName ?? '')
      if (!download && !image && !pdf) throw new Error('Preview unavailable')
      const url = URL.createObjectURL(pdf ? new Blob([blob], { type: 'application/pdf' }) : blob)
      if (!download) {
        setSavedPreview({ url, image })
        return
      }
      const link = document.createElement('a')
      link.href = url
      link.download = mission.flightPermitFileName || 'flight-permit'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      toast.error(lang === 'vi' ? 'Không mở được tệp giấy phép. Hãy thử lại.' : 'Could not open the permit file. Try again.')
    } finally {
      setOpeningDocument(false)
    }
  }

  async function save(nextStatus: FlightPermitStatus) {
    setError('')
    if (!allStaffAccepted || mission.status === 'PLANNING') {
      setError(t.staffAcceptanceGate(acceptedStaffCount, assignedStaff.length))
      return
    }
    if (!depositPaid) {
      setError(t.permitDepositRequired)
      return
    }
    if (nextStatus === 'APPROVED' && (mission.flightPermitReplacementRequired || inheritedPermitNeedsUpload) && !file) {
      setError(inheritedPermitNeedsUpload ? t.missionPermitRequired : t.replacementRequired)
      return
    }
    if (nextStatus === 'APPROVED' && !hasPermitFile) {
      setError(t.permitFileRequired)
      return
    }
    if (file && file.size > 5 * 1024 * 1024) {
      setError(t.fileTooLarge)
      return
    }
    if (nextStatus === 'REJECTED' && !actionNote.trim()) {
      setError(t.rejectionReasonRequired)
      return
    }
    if (
      nextStatus === 'PENDING' &&
      status === 'REJECTED' &&
      !file
    ) {
      setError(lang === 'vi' ? 'Hãy tải tệp giấy phép mới trước khi gửi lại.' : 'Upload a new permit file before resubmitting.')
      return
    }
    setBusy(true)
    try {
      await missionsApi.updateFlightPermit(mission.id, {
        status: nextStatus,
        note: nextStatus === 'REJECTED' ? actionNote.trim()
          : nextStatus === 'PENDING' && canRecordFiling ? t.markSubmitted
          : mission.flightPermitNote ?? null,
        fileName: file?.name ?? null,
        contentType: file?.type ?? null,
        dataUrl: file ? await readFile(file) : null,
      })
      setFile(null)
      if (nextStatus === 'REJECTED') setAction(null)
      toast.success(fb.flightPermitSaved)
      onChanged()
    } catch (cause) {
      const failure = cause instanceof Error ? cause.message : t.updateFailed
      setError(failure)
      toast.error(failure)
    } finally {
      setBusy(false)
    }
  }

  async function submitReschedule() {
    setError('')
    if (!depositPaid) {
      setError(t.permitDepositRequired)
      return
    }
    const start = new Date(newStart)
    const end = new Date(newEnd)
    if (!newStart || !newEnd || end <= start) {
      setError(t.invalidSchedule)
      return
    }
    if (newStart.slice(0, 10) !== newEnd.slice(0, 10)) {
      const missionOnly = rescheduleScope === 'MISSION_ONLY'
      setError(lang === 'vi'
        ? scheduleWindowHelp
        : missionOnly
          ? 'Choose one day within the customer’s preferred dates, then set both times within that day’s preferred window.'
          : 'Choose start and end times on the same day within the new schedule agreed with the customer.')
      return
    }
    if (rescheduleScope === 'ORDER_AND_MISSION' && !customerConfirmed) {
      setError(lang === 'vi' ? confirmationHelp : t.customerConfirmationRequired)
      return
    }
    if (
      rescheduleScope === 'ORDER_AND_MISSION' &&
      (!orderDateFrom || !orderDateTo || !orderPreferredTimeId)
    ) {
      setError(t.orderScheduleRequired)
      return
    }
    if (rescheduleScope === 'ORDER_AND_MISSION') {
      if (!customPreferredTimeOption(orderPreferredTimeId)) {
        setError(t.invalidOrderTimeWindow)
        return
      }
      if (orderDateTo < orderDateFrom) {
        setError(t.invalidOrderDateRange)
        return
      }
      const missionDate = newStart.slice(0, 10)
      if (missionDate < orderDateFrom || missionDate > orderDateTo) {
        setError(t.missionOutsideOrderRange)
        return
      }
    }
    if (mission.purpose === 'REWORK' && !reworkFlightStartAllowed(newStart, mission.planningFinalizedAt)) {
      setError(permitCopy.permitLeadTimeRequired)
      return
    }
    setBusy(true)
    try {
      await missionsApi.patchSchedule(mission.id, {
        scheduledStartAt: start.toISOString(),
        scheduledEndAt: end.toISOString(),
        reason: 'FLIGHT_PERMISSION_DELAY',
        note: actionNote.trim() || undefined,
        customerConfirmed: rescheduleScope === 'ORDER_AND_MISSION' && customerConfirmed,
        scope: rescheduleScope,
        orderPreferredDateFrom:
          rescheduleScope === 'ORDER_AND_MISSION' ? orderDateFrom : undefined,
        orderPreferredDateTo:
          rescheduleScope === 'ORDER_AND_MISSION' ? orderDateTo : undefined,
        orderStartTime:
          rescheduleScope === 'ORDER_AND_MISSION' ? orderTime.start : undefined,
        orderEndTime:
          rescheduleScope === 'ORDER_AND_MISSION' ? orderTime.end : undefined,
      })
      toast.success(t.rescheduled)
      setAction(null)
      onChanged()
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : t.updateFailed
      const failure = lang === 'vi' && /customer confirmation is required before rescheduling/i.test(detail)
        ? confirmationHelp
        : detail
      setError(failure)
      toast.error(failure)
    } finally {
      setBusy(false)
    }
  }

  async function submitRefundRequest() {
    setError('')
    if (!depositPaid) {
      setError(t.depositRequired)
      return
    }
    if (!actionNote.trim()) {
      setError(t.refundReasonRequired)
      return
    }
    setBusy(true)
    try {
      const created = await refundApi.requestForOrder(
        mission.orderId,
        actionNote.trim(),
      )
      setRefund(created)
      toast.success(t.refundRequested)
      setAction(null)
      onChanged()
    } catch (cause) {
      const failure = cause instanceof Error ? cause.message : t.updateFailed
      setError(failure)
      toast.error(failure)
    } finally {
      setBusy(false)
    }
  }

  async function submitCancellation() {
    const reason = actionNote.trim()
    if (!reason || !mission.orderId) return
    setBusy(true)
    setError('')
    try {
      await apiRequest(`/api/orders/${encodeURIComponent(mission.orderId)}/cancel`, {
        method: 'POST',
        body: { reason },
      })
      toast.success(lang === 'vi' ? 'Đã hủy đơn hàng.' : 'Order cancelled.')
      setAction(null)
      onChanged()
    } catch (cause) {
      const failure = cause instanceof Error ? cause.message : t.updateFailed
      setError(failure)
      toast.error(failure)
    } finally {
      setBusy(false)
    }
  }

  return (() => {
    const refundHold =
      refund != null &&
      ['REQUESTED', 'PROCESSING', 'COMPLETED'].includes(refund.status)
    const canUseRemediation = !cancelled && !readOnly && !refundHold && !executionStarted
    const canEditPermitActions = canUseRemediation && allStaffAccepted && mission.status !== 'PLANNING'
    const canReschedule = canUseRemediation &&
      ['PLANNING', 'PENDING_CONFIRMATION', 'READY'].includes(mission.status)
    const canCancelOrder = canUseRemediation && Boolean(mission.orderId) &&
      !refund &&
      !['COMPLETED', 'REJECTED'].includes(mission.orderStatus ?? '')
    const canRefund = canUseRemediation && canRequestDepositRefund &&
      !refund && refundLoaded && !refundLoadError
    const canEditPermitFile =
      !readOnly &&
      !executionStarted &&
      !cancelled &&
      !refundHold &&
      depositPaid &&
      allStaffAccepted &&
      mission.status !== 'PLANNING'

    return (
      <section
        className="odm-or-card odm-flight-permit"
        aria-label={t.ariaLabel(mission.missionCode)}
      >
        <header className="odm-or-card-head odm-flight-permit__head">
          <span className="odm-or-card-title">
            {t.title(mission.missionCode)}
          </span>
          <span
            className={`odm-or-pill ${status === 'APPROVED' ? 'odm-or-pill-green' : 'odm-or-pill-amber'}`}
          >
            {t.statuses[canRecordFiling ? 'NOT_REQUESTED' : status]}
          </span>
        </header>
        <div className="odm-or-card-body odm-flight-permit__body">
          <p className="odm-or-muted odm-flight-permit__intro">{t.intro}</p>
          {inheritedPermitNeedsUpload ? (
            <div className="odm-flight-permit__blocked" role="status"><strong>{t.missionPermitRequired}</strong></div>
          ) : mission.flightPermitReplacementRequired && !executionStarted ? (
            <div className="odm-flight-permit__blocked" role="status"><strong>{t.replacementRequired}</strong></div>
          ) : null}
          {cancelled ? (
            <div className="odm-flight-permit__blocked" role="status">
              <strong>{t.cancelledNotice}</strong>
            </div>
          ) : null}
          {refund ? (
            <div className="odm-flight-permit__blocked" role="status">
              <strong>{t.refundStatus[refund.status]}</strong>
              <span>
                {t.refundAmount(
                  refund.refundedAmount || refund.refundableAmount,
                )}
              </span>
            </div>
          ) : null}
          {refundLoadError ? (
            <p role="alert" className="odm-flight-permit__error">
              {t.refundStatusLoadError}
            </p>
          ) : null}
          {!cancelled && !depositPaid ? (
            <div className="odm-flight-permit__blocked" role="status">
              <strong>{t.permitDepositRequired}</strong>
            </div>
          ) : null}
          {status === 'REJECTED' && !cancelled ? (
            <div className="odm-flight-permit__blocked" role="status">
              <strong>{t.rejectedTitle}</strong>
              <span>{t.rejectedBody}</span>
              {mission.flightPermitNote?.trim() && (
                <span>{lang === 'vi' ? 'Lý do từ chối' : 'Rejection reason'}: {mission.flightPermitNote}</span>
              )}
              {mission.flightPermitResourceHoldUntil ? (
                <small>
                  {t.holdUntil(
                    new Date(
                      mission.flightPermitResourceHoldUntil,
                    ).toLocaleString(),
                  )}
                </small>
              ) : null}
              {mission.flightPermitResourcesReleasedAt ? (
                <small>{t.resourcesReleased}</small>
              ) : null}
            </div>
          ) : null}
          {!cancelled &&
          status !== 'APPROVED' &&
          status !== 'REJECTED' &&
          !allStaffAccepted ? (
            <div className="odm-flight-permit__blocked" role="status">
              <strong>
                {t.staffAcceptanceGate(
                  acceptedStaffCount,
                  assignedStaff.length,
                )}
              </strong>
            </div>
          ) : null}
          {showResources && <FlightPermitResources mission={mission} />}
          {(hasSavedPermitFile || canEditPermitFile) && (
            <div className="odm-flight-permit__actions">
              {hasSavedPermitFile && (
                <>
                  <Button disabled={openingDocument} onClick={() => void openSavedPermit(false)}>
                    {lang === 'vi' ? 'Xem giấy phép' : 'View permit'}
                  </Button>
                  <Button disabled={openingDocument} onClick={() => void openSavedPermit(true)}>
                    {lang === 'vi' ? 'Tải xuống' : 'Download'}
                  </Button>
                </>
              )}
              {canEditPermitFile && (
                <>
                  <input ref={permitFileInput} type="file" accept="application/pdf,image/*"
                    disabled={busy} aria-label={t.chooseFileAria} hidden
                    onChange={(event) => {
                      setFile(event.target.files?.[0] ?? null)
                      setError('')
                    }}
                  />
                  <Button disabled={busy} onClick={() => permitFileInput.current?.click()}>
                    {hasSavedPermitFile ? t.replaceFile : t.uploadPermitFile}
                  </Button>
                  {file && <span className="odm-flight-permit__file-name">{file.name}</span>}
                </>
              )}
            </div>
          )}
          <DocumentPreviewDialog
            open={Boolean(savedPreview)}
            title={lang === 'vi' ? 'Giấy phép bay' : 'Flight permit'}
            src={savedPreview?.url}
            image={savedPreview?.image}
            onClose={() => setSavedPreview(null)}
          />
          {previewUrl && previewKind === 'image' ? (
            <div
              style={{
                marginTop: 12,
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                overflow: 'hidden',
                background: '#f8fafc',
                padding: 8,
              }}
            >
              <img
                src={previewUrl}
                alt={file?.name ?? mission.flightPermitFileName ?? 'Flight permit'}
                style={{ display: 'block', maxWidth: '100%', maxHeight: 520, margin: '0 auto', borderRadius: 8 }}
              />
            </div>
          ) : null}
          {visibleError ? (
            <p role="alert" className="odm-flight-permit__error">
              {visibleError}
            </p>
          ) : null}
          {(canEditPermitActions || canReschedule || canCancelOrder || canRefund) && (
            <div className="odm-flight-permit__actions">
              {canEditPermitActions && (
                <>
                  {canRecordFiling && (
                    <Button
                      variant="primary"
                      disabled={busy || !depositPaid || refundHold || !!file}
                      onClick={() => save('PENDING')}
                    >
                      {t.markSubmitted}
                    </Button>
                  )}
                  {status === 'REJECTED' ? (
                    <>
                      <Button
                        variant="primary"
                        disabled={busy || !depositPaid || refundHold}
                        onClick={() => save('PENDING')}
                      >
                        {t.resubmit}
                      </Button>
                    </>
                  ) : null}
                  {status !== 'REJECTED' && (status !== 'APPROVED' || file !== null) ? (
                    <Button
                      className="odm-flight-permit__approve"
                      disabled={busy || !depositPaid || Boolean(refund)}
                      onClick={() => save('APPROVED')}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                      >
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                      {status === 'APPROVED'
                        ? (lang === 'vi' ? 'Cập nhật giấy phép' : 'Update permit')
                        : file
                          ? (lang === 'vi' ? 'Lưu hồ sơ và xác nhận cấp phép' : 'Save file and confirm permit')
                          : t.confirmApproved}
                    </Button>
                  ) : null}
                  {status !== 'REJECTED' && status !== 'APPROVED' ? (
                    <Button
                      className="odm-flight-permit__reject"
                      disabled={busy || !depositPaid || Boolean(refund)}
                      onClick={() => {
                        setError('')
                        setActionNote('')
                        setAction('rejectPermit')
                      }}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                      >
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                      {t.reject}
                    </Button>
                  ) : null}
                </>
              )}
              {canReschedule && (
                  <Button disabled={busy || !depositPaid} onClick={() => {
                    setAction('reschedule')
                    setActionNote('')
                  }}>
                    {t.reschedule}
                  </Button>
                )}
              {canCancelOrder && (
                <Button className="odm-flight-permit__reject" disabled={busy} onClick={() => {
                  setAction('cancelOrder')
                  setActionNote('')
                }}>
                  {lang === 'vi' ? 'Hủy đơn hàng' : 'Cancel order'}
                </Button>
              )}
              {canRefund ? (
                <Button
                  className="odm-flight-permit__reject"
                  disabled={busy}
                  onClick={() => {
                    setAction('refund')
                    setActionNote('')
                  }}
                >
                  {t.requestRefund}
                </Button>
              ) : null}
            </div>
          )}
          {canEditPermitActions && action === 'rejectPermit' &&
            status !== 'APPROVED' && status !== 'REJECTED' && (
              <div className="odm-flight-permit__remediation odm-flight-permit__remediation--danger">
                <label>
                  {lang === 'vi' ? 'Lý do từ chối giấy phép' : 'Permit rejection reason'}
                  <textarea rows={3} maxLength={1000} value={actionNote} required
                    disabled={busy} onChange={(event) => setActionNote(event.target.value)} />
                </label>
                <div className="odm-flight-permit__actions">
                  <Button className="odm-flight-permit__reject"
                    disabled={busy || !depositPaid || Boolean(refund) || !actionNote.trim()}
                    onClick={() => save('REJECTED')}>
                    {lang === 'vi' ? 'Xác nhận từ chối' : 'Confirm rejection'}
                  </Button>
                  <Button disabled={busy} onClick={() => setAction(null)}>{t.close}</Button>
                </div>
              </div>
            )}
          {canCancelOrder && action === 'cancelOrder' && (
              <div className="odm-flight-permit__remediation odm-flight-permit__remediation--danger">
                <strong>{lang === 'vi' ? 'Xác nhận hủy đơn hàng' : 'Confirm order cancellation'}</strong>
                {depositPaid && <p>{lang === 'vi' ? 'Hệ thống sẽ tạo yêu cầu hoàn tiền cọc sau khi hủy đơn.' : 'Cancelling the order will create a deposit refund request.'}</p>}
                <label>
                  {lang === 'vi' ? 'Lý do hủy' : 'Cancellation reason'}
                  <textarea rows={3} maxLength={1000} value={actionNote}
                    onChange={(event) => setActionNote(event.target.value)} />
                </label>
                <div className="odm-flight-permit__actions">
                  <Button className="odm-flight-permit__reject" disabled={busy || !actionNote.trim()} onClick={submitCancellation}>
                    {lang === 'vi' ? 'Xác nhận hủy đơn' : 'Confirm cancellation'}
                  </Button>
                  <Button disabled={busy} onClick={() => setAction(null)}>{t.cancel}</Button>
                </div>
              </div>
            )}
          {canReschedule && action === 'reschedule' ? (
            <div className="odm-flight-permit__remediation odm-flight-permit__remediation--reschedule">
              {status === 'APPROVED' && (
                <p>{lang === 'vi'
                  ? 'Nếu đổi lịch bay, cần xác nhận giấy phép cho lịch mới trước khi bắt đầu nhiệm vụ.'
                  : 'If the flight schedule changes, confirm a permit for the new schedule before starting the mission.'}</p>
              )}
              <fieldset className="odm-flight-permit__scope">
                <legend>{t.rescheduleScope}</legend>
                <label>
                  <input
                    type="radio"
                    name={`reschedule-scope-${mission.id}`}
                    value="MISSION_ONLY"
                    checked={rescheduleScope === 'MISSION_ONLY'}
                    onChange={() => setRescheduleScope('MISSION_ONLY')}
                  />
                  <span>
                    <strong>{t.missionOnly}</strong>
                    <small>{t.missionOnlyHelp}</small>
                  </span>
                </label>
                <label>
                  <input
                    type="radio"
                    name={`reschedule-scope-${mission.id}`}
                    value="ORDER_AND_MISSION"
                    checked={rescheduleScope === 'ORDER_AND_MISSION'}
                    onChange={() => setRescheduleScope('ORDER_AND_MISSION')}
                  />
                  <span>
                    <strong>{t.orderAndMission}</strong>
                    <small>{t.orderAndMissionHelp}</small>
                  </span>
                </label>
              </fieldset>
              <dl className="odm-flight-permit__summary">
                <div>
                  <dt>{t.currentMissionScheduleTitle}</dt>
                  <dd>
                    {formatMissionSchedule(
                      mission.scheduledStartAt,
                      mission.scheduledEndAt,
                      t.preferredScheduleMissing,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{t.preferredScheduleTitle}</dt>
                  <dd>
                    <span>
                      {formatPreferredDates(
                        mission.orderPreferredDateFrom,
                        mission.orderPreferredDateTo,
                        t.preferredScheduleMissing,
                      )}
                    </span>
                    <span>
                      {timeWindowLabel(mission.orderPreferredTimeStart, mission.orderPreferredTimeEnd) ||
                        t.preferredScheduleMissing}
                    </span>
                  </dd>
                </div>
              </dl>
              {rescheduleScope === 'ORDER_AND_MISSION' ? (
                <section className="odm-flight-permit__schedule-step">
                  <strong>
                    <i aria-hidden="true">1</i>
                    {t.orderScheduleStep}
                  </strong>
                  <div className="odm-flight-permit__schedule-grid">
                    <label>
                      {t.newOrderDateFrom}
                      <input
                        type="date"
                        value={orderDateFrom}
                        onChange={(event) =>
                          setOrderDateFrom(event.target.value)
                        }
                      />
                    </label>
                    <label>
                      {t.newOrderDateTo}
                      <input
                        type="date"
                        value={orderDateTo}
                        onChange={(event) => setOrderDateTo(event.target.value)}
                      />
                    </label>
                  </div>
                  <label>
                    {t.newOrderTime}
                    <select
                      value={selectedTimeOption}
                      onChange={(event) =>
                        setOrderPreferredTimeId(
                          event.target.value === 'CUSTOM'
                            ? 'CUSTOM:-'
                            : event.target.value,
                        )
                      }
                    >
                      <option value="">{t.selectPreferredTime}</option>
                      {preferredTimes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {localizeTimeslot(item.name)} (
                          {item.startTime.slice(0, 5)} –{' '}
                          {item.endTime.slice(0, 5)})
                        </option>
                      ))}
                      <option value="CUSTOM">{t.customTimeWindow}</option>
                    </select>
                  </label>
                  {selectedTimeOption === 'CUSTOM' ? (
                    <div className="odm-flight-permit__schedule-grid">
                      <label>
                        {t.orderStartTime}
                        <input
                          type="time"
                          value={orderTime.start}
                          onChange={(event) =>
                            setOrderPreferredTimeId(
                              `CUSTOM:${event.target.value}-${orderTime.end}`,
                            )
                          }
                        />
                      </label>
                      <label>
                        {t.orderEndTime}
                        <input
                          type="time"
                          value={orderTime.end}
                          onChange={(event) =>
                            setOrderPreferredTimeId(
                              `CUSTOM:${orderTime.start}-${event.target.value}`,
                            )
                          }
                        />
                      </label>
                    </div>
                  ) : null}
                </section>
              ) : null}
              <section className="odm-flight-permit__schedule-step">
                <strong>
                  {rescheduleScope === 'ORDER_AND_MISSION' ? <i aria-hidden="true">2</i> : null}
                  {t.missionScheduleStep}
                </strong>
                <label>
                  {lang === 'vi' ? 'Ngày bay mới' : 'New flight date'}
                  <input type="date" value={newDate}
                    min={(rescheduleScope === 'ORDER_AND_MISSION' ? orderDateFrom : mission.orderPreferredDateFrom) || undefined}
                    max={(rescheduleScope === 'ORDER_AND_MISSION' ? orderDateTo : mission.orderPreferredDateTo) || undefined}
                    onChange={(event) => setNewDate(event.target.value)} />
                </label>
                <div className="odm-flight-permit__schedule-grid">
                  <label>
                    {lang === 'vi' ? 'Giờ bắt đầu' : 'Start time'}
                    <input type="time" value={newStartTime}
                      onChange={(event) => setNewStartTime(event.target.value)} />
                  </label>
                  <label>
                    {lang === 'vi' ? 'Giờ kết thúc' : 'End time'}
                    <input type="time" value={newEndTime}
                      onChange={(event) => setNewEndTime(event.target.value)} />
                  </label>
                </div>
              </section>
              <label>
                {t.rescheduleNote}
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                />
              </label>
              {rescheduleScope === 'ORDER_AND_MISSION' && (
                <label className="odm-flight-permit__check">
                  <input
                    type="checkbox"
                    checked={customerConfirmed}
                    onChange={(e) => setCustomerConfirmed(e.target.checked)}
                  />
                  {t.customerConfirmed}
                </label>
              )}
              <div className="odm-flight-permit__actions">
                <Button
                  variant="primary"
                  disabled={busy || !depositPaid}
                  onClick={submitReschedule}
                >
                  {t.confirmReschedule}
                </Button>
                <Button disabled={busy} onClick={() => setAction(null)}>
                  {t.close}
                </Button>
              </div>
            </div>
          ) : null}
          {!cancelled &&
          !refundHold &&
          !refund &&
          !readOnly &&
          action === 'refund' ? (
            <div className="odm-flight-permit__remediation odm-flight-permit__remediation--danger">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={`refund-title-${mission.id}`}
              >
                <strong id={`refund-title-${mission.id}`}>
                  {t.refundDialogTitle}
                </strong>
                <p>{t.refundOrder(mission.orderCode ?? mission.orderId)}</p>
                <p>{t.refundWarning}</p>
                <label>
                  {t.refundReason}
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                  />
                </label>
                <div className="odm-flight-permit__actions">
                  <Button
                    className="odm-flight-permit__reject"
                    disabled={busy || !actionNote.trim()}
                    onClick={submitRefundRequest}
                  >
                    {busy ? t.requestingRefund : t.submitRefundRequest}
                  </Button>
                  <Button disabled={busy} onClick={() => setAction(null)}>
                    {t.cancel}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    )
  })()
}

function toLocalInput(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function formatPreferredDates(
  from?: string | null,
  to?: string | null,
  fallback = '—',
) {
  if (!from && !to) return fallback
  const format = (value: string) => {
    const [year, month, day] = value.split('-').map(Number)
    return new Intl.DateTimeFormat(
      getLanguage() === 'vi' ? 'vi-VN' : 'en-US',
    ).format(new Date(year, month - 1, day))
  }
  if (from && to && from !== to) return `${format(from)} – ${format(to)}`
  return format(from ?? to!)
}

function formatMissionSchedule(
  start?: string | null,
  end?: string | null,
  fallback = '—',
) {
  if (!start && !end) return fallback
  const formatter = new Intl.DateTimeFormat(
    getLanguage() === 'vi' ? 'vi-VN' : 'en-US',
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  )
  if (start && end)
    return `${formatter.format(new Date(start))} – ${formatter.format(new Date(end))}`
  return formatter.format(new Date(start ?? end!))
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () =>
      reject(new Error(flightPermitCardMessages[getLanguage()].readFailed))
    reader.readAsDataURL(file)
  })
}

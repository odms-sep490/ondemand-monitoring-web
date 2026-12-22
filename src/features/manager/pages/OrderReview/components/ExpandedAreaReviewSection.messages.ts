import { defineMessages } from '../../../../../shared/i18n'

export const expandedAreaReviewMessages = defineMessages({
  vi: {
    section: 'Duyệt pháp lý vùng giám sát',
    banner: 'Vùng giám sát đã mở rộng qua báo giá bổ sung — cần duyệt pháp lý trước khi lập/bắt đầu mission mới',
    permitTitle: 'Đang chờ xác minh giấy phép cho vùng giám sát',
    permitNote: 'Ghi chú xác minh',
    permitApprove: 'Xác nhận đã được cấp phép',
    permitReject: 'Giấy phép bị từ chối',
    confirmApproveTitle: 'Xác nhận đã được cấp phép?',
    confirmApproveBody: 'Vùng giám sát sẽ được ghi nhận là đã duyệt pháp lý.',
    confirmRejectTitle: 'Ghi nhận giấy phép bị từ chối?',
    confirmRejectBody: 'Đơn sẽ được đánh dấu khu vực không được cấp phép.',
    saved: 'Đã lưu kết quả xác minh giấy phép.',
    failed: 'Không lưu được kết quả xác minh. Vui lòng thử lại.',
    areaChange: (before: string, after: string) => `Diện tích cũ: ${before} ha → Diện tích mới: ${after} ha`,
  },
  en: {
    section: 'Monitoring area legal review',
    banner: 'The monitoring area was expanded by a supplementary quote — a legal review is required before planning or starting a new mission',
    permitTitle: 'Waiting for permit verification of the monitoring area',
    permitNote: 'Verification note',
    permitApprove: 'Confirm permit granted',
    permitReject: 'Permit refused',
    confirmApproveTitle: 'Confirm the permit was granted?',
    confirmApproveBody: 'The monitoring area will be recorded as legally approved.',
    confirmRejectTitle: 'Record the permit as refused?',
    confirmRejectBody: 'The Order will be marked as having an area without a permit.',
    saved: 'Permit verification saved.',
    failed: 'Could not save the verification. Please try again.',
    areaChange: (before: string, after: string) => `Previous area: ${before} ha → New area: ${after} ha`,
  },
})

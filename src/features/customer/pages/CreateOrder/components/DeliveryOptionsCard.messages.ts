import { defineMessages } from '../../../../../shared/i18n'

export const deliveryOptionsCardMessages = defineMessages({
  vi: {
    cardTitle: 'Nhận kết quả & cam kết',
    reviewTitle: 'Kết quả & phương thức nhận',
    cardSubtitle: 'Chọn cách nhận kết quả và xác nhận trước khi gửi.',
    formatsLabel: 'Định dạng kết quả',
    optionalFormatLabel: 'Định dạng bổ sung',
    formatsHint:
      'Ảnh và video tự động theo checklist; chỉ Báo cáo PDF có thể chọn.',
    formats: {
      PHOTO: 'Ảnh',
      VIDEO: 'Video',
      PDF_REPORT: 'Báo cáo PDF',
    },
    methodsLabel: 'Phương thức nhận',
    methods: {
      DOWNLOAD: 'Tải về',
      EMAIL: 'Email',
    },
    retentionLabel: 'Thời hạn lưu trữ dữ liệu',
    retentionHint: 'Tính từ mốc bàn giao đủ điều kiện của đơn hàng.',
    days: (n: number) => `${n} ngày`,
    termsHeading: 'Điều khoản & bảo mật',
    termsRequired: 'Bắt buộc',
    termsLabel:
      'Tôi xác nhận mục đích giám sát, đã đọc và đồng ý với điều khoản sử dụng và chính sách xử lý dữ liệu.',
    termsPrivacyNotice:
      'Ảnh/video kết quả có thời hạn truy cập 30 ngày từ mốc bàn giao đủ điều kiện của đơn hàng. Xem phạm vi và thời điểm xóa trong chính sách.',
  },
  en: {
    cardTitle: 'Result delivery & commitments',
    reviewTitle: 'Results & delivery method',
    cardSubtitle:
      'Choose how to receive the result and confirm before submitting.',
    formatsLabel: 'Result formats',
    optionalFormatLabel: 'Additional format',
    formatsHint:
      'Photos and video follow the checklist automatically; only the PDF report is optional.',
    formats: {
      PHOTO: 'Photos',
      VIDEO: 'Video',
      PDF_REPORT: 'PDF report',
    },
    methodsLabel: 'Delivery method',
    methods: {
      DOWNLOAD: 'Download',
      EMAIL: 'Email',
    },
    retentionLabel: 'Data retention period',
    retentionHint: 'From the eligible order handover timestamp.',
    days: (n: number) => `${n} days`,
    termsHeading: 'Terms & privacy',
    termsRequired: 'Required',
    termsLabel:
      'I confirm the monitoring purpose, have read and agree to the terms of service and data processing policy.',
    termsPrivacyNotice:
      'Result photos/videos are accessible for 30 days from the eligible order handover timestamp. See the policy for deletion scope and timing.',
  },
})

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
    retentionHint: 'Tính từ ngày bàn giao.',
    days: (n: number) => `${n} ngày`,
    termsHeading: 'Điều khoản & bảo mật',
    termsRequired: 'Bắt buộc',
    termsLabel:
      'Tôi xác nhận mục đích giám sát và đồng ý với chính sách xử lý dữ liệu.',
    termsPrivacyNotice:
      'Kết quả chỉ dùng cho đơn hàng này và được lưu 30 ngày kể từ ngày bàn giao.',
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
    retentionHint: 'Counted from the delivery date.',
    days: (n: number) => `${n} days`,
    termsHeading: 'Terms & privacy',
    termsRequired: 'Required',
    termsLabel:
      'I confirm the monitoring purpose and agree to the data processing policy.',
    termsPrivacyNotice:
      'Results are used only for this order and kept for 30 days from delivery.',
  },
})

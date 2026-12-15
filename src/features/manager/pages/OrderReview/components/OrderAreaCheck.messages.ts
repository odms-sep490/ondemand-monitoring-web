import { defineMessages } from '../../../../../shared/i18n'

export const orderAreaCheckMessages = defineMessages({
  vi: {
    title: 'Kiểm tra vùng giám sát',
    intro: 'Kết quả tham khảo, không tự động từ chối đơn.',
    resultTitle: 'Kết quả kiểm tra khu vực',
    checking: 'Đang kiểm tra…',
    recheck: 'Kiểm tra lại',
    missingCoords: 'Đơn chưa có đủ tọa độ hoặc ranh giới vùng giám sát để kiểm tra vùng.',
    analyzing: 'Đang phân tích vùng giám sát…',
  },
  en: {
    title: 'Monitoring area check',
    intro: 'For reference only. This result does not automatically reject the order.',
    resultTitle: 'Area check result',
    checking: 'Checking…',
    recheck: 'Check again',
    missingCoords:
      'The order does not have the coordinates or monitoring boundary needed to check the area.',
    analyzing: 'Analyzing the monitoring area…',
  },
})

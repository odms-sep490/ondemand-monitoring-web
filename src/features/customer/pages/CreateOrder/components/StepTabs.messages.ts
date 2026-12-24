import { defineMessages } from '../../../../../shared/i18n'

export const stepTabsMessages = defineMessages({
  vi: {
    ariaLabel: 'Các bước tạo yêu cầu',
    progress: (step: number, total: number) => `Bước ${step} / ${total}`,
    locked: 'Hoàn tất các bước trước để mở bước này.',
    stepState: {
      complete: 'đã hoàn tất',
      current: 'đang thực hiện',
      upcoming: 'chưa thực hiện',
    },
    shortTitles: {
      1: 'Mục tiêu',
      2: 'Khu vực & hạng mục',
      4: 'Hiện trường',
      5: 'Thời gian',
      6: 'Xem lại & hoá đơn',
    } as Record<1 | 2 | 3 | 4 | 5 | 6, string>,
    subtitles: {
      1: 'Mục đích bay và mô tả nhu cầu',
      2: 'Vẽ vùng, ghim hạng mục và xem báo giá',
      4: 'Bổ sung chi tiết và quyền giám sát',
      5: 'Chọn thời điểm thực hiện',
      6: 'Kiểm tra hoá đơn tạm tính và gửi',
    } as Record<1 | 2 | 3 | 4 | 5 | 6, string>,
  },
  en: {
    ariaLabel: 'Request creation steps',
    progress: (step: number, total: number) => `Step ${step} of ${total}`,
    locked: 'Finish the earlier steps to open this one.',
    stepState: {
      complete: 'completed',
      current: 'in progress',
      upcoming: 'not started',
    },
    shortTitles: {
      1: 'Goal',
      2: 'Area & items',
      4: 'Site details',
      5: 'Schedule',
      6: 'Review & invoice',
    } as Record<1 | 2 | 3 | 4 | 5 | 6, string>,
    subtitles: {
      1: 'Flight purpose and request details',
      2: 'Draw the area, pin items and see the quotation',
      4: 'Add site details and authorization',
      5: 'Choose when it happens',
      6: 'Check the estimated invoice and submit',
    } as Record<1 | 2 | 3 | 4 | 5 | 6, string>,
  },
})

import { defineMessages } from '../../../../../shared/i18n'

export const expandedAreaReviewMessages = defineMessages({
  vi: {
    section: 'Duyệt pháp lý vùng giám sát',
    banner: 'Vùng giám sát đã mở rộng qua báo giá bổ sung — cần duyệt pháp lý trước khi lập/bắt đầu mission mới',
    areaChange: (before: string, after: string) => `Diện tích cũ: ${before} ha → Diện tích mới: ${after} ha`,
  },
  en: {
    section: 'Monitoring area legal review',
    banner: 'The monitoring area was expanded by a supplementary quote — a legal review is required before planning or starting a new mission',
    areaChange: (before: string, after: string) => `Previous area: ${before} ha → New area: ${after} ha`,
  },
})

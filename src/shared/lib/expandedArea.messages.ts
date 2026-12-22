import { defineMessages } from '../i18n'

export const expandedAreaMessages = defineMessages({
  vi: {
    blocked: 'Vùng mở rộng chưa được duyệt pháp lý. Quản lý cần duyệt vùng giám sát mới trước khi lập hoặc bắt đầu mission.',
    permitPending: 'Vùng mở rộng đang chờ giấy phép bay. Chỉ lập hoặc bắt đầu mission được sau khi quản lý ghi nhận đã được cấp phép.',
    rejected: 'Vùng mở rộng bị từ chối — không thể lập mission cho vùng này.',
    link: 'Mở mục duyệt pháp lý',
  },
  en: {
    blocked: 'The expanded area has not passed legal review. A Manager must review the new monitoring area before a mission can be planned or started.',
    permitPending: 'The expanded area is waiting for a flight permit. A mission can be planned or started only after a Manager records that the permit was granted.',
    rejected: 'The expanded area was rejected — no mission can be planned for it.',
    link: 'Open the legal review',
  },
})

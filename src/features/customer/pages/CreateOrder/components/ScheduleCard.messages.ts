import { defineMessages } from '../../../../../shared/i18n'

export const scheduleCardMessages = defineMessages({
  vi: {
    cardTitle: 'Lịch bay mong muốn',
    advanceNoticeTitle: 'Lưu ý đặt lịch: ',
    advanceNoticeBody: (days: number) =>
      `Vui lòng đặt lịch trước ít nhất ${days} ngày để ODMS có thời gian chuẩn bị hồ sơ và thực hiện thủ tục xin phép bay.`,
    startDate: 'Ngày sớm nhất',
    endDate: 'Ngày muộn nhất',
    timeWindow: 'Khung giờ ưu tiên',
    customTimeWindow: 'Tự chọn khung giờ',
    customStart: 'Giờ bắt đầu',
    customEnd: 'Giờ kết thúc',
    customTimeError: 'Chọn giờ bắt đầu và kết thúc; giờ kết thúc phải muộn hơn giờ bắt đầu.',
    selectTimeWindow: 'Chọn khung giờ',
    noTimes: 'Chưa có khung giờ nào từ hệ thống.',
  },
  en: {
    cardTitle: 'Preferred flight schedule',
    advanceNoticeTitle: 'Scheduling note: ',
    advanceNoticeBody: (days: number) =>
      `Please schedule at least ${days} days in advance so ODMS has time to prepare the required documents and flight permit procedures.`,
    startDate: 'Earliest date',
    endDate: 'Latest date',
    timeWindow: 'Preferred time window',
    customTimeWindow: 'Choose a custom time window',
    customStart: 'Start time',
    customEnd: 'End time',
    customTimeError: 'Choose a start and end time; the end must be later than the start.',
    selectTimeWindow: 'Select a time window',
    noTimes: 'The system has no time windows yet.',
  },
})

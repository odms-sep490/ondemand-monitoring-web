import { defineMessages } from '../../../../shared/i18n'

export const auditLogPageMessages = defineMessages({
  vi: {
    exportCsv: 'Xuất CSV',
    exporting: 'Đang xuất...',
    exportFailed: 'Không xuất được nhật ký. Vui lòng thử lại.',
    title: 'Nhật ký hoạt động',
    subtitle: 'Mọi thao tác trên hệ thống, kể cả thao tác thất bại',
    totalRecords: 'Tổng bản ghi',
    refresh: 'Làm mới',
    refreshing: 'Đang tải...',
    emptyTitle: 'Chưa có hoạt động nào',
    emptyDescription: 'Các thay đổi nghiệp vụ sẽ xuất hiện tại đây.',
  },
  en: {
    exportCsv: 'Export CSV',
    exporting: 'Exporting...',
    exportFailed: 'Could not export the log. Please try again.',
    title: 'Activity log',
    subtitle: 'Every operation across the system, failures included',
    totalRecords: 'Total records',
    refresh: 'Refresh',
    refreshing: 'Loading...',
    emptyTitle: 'No activity yet',
    emptyDescription: 'Business changes will appear here.',
  },
})

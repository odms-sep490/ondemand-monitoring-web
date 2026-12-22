import { defineMessages } from '../../../../shared/i18n'

/** Page-level texts: header, step names, field validation and readiness notes. */
import { pricingConfigMessages } from '../../lib/createOrder/pricingConfig'

export const createOrderPageMessages = defineMessages({
  vi: {
    pageTitle: 'Tạo yêu cầu giám sát',
    pageSubtitle:
      'Nêu mục đích, xác định vùng giám sát, thêm hạng mục và xem báo giá, chọn thời gian rồi xác nhận kết quả bàn giao.',
    reviewTitle: 'Rà soát & gửi yêu cầu',
    reviewSubtitle: 'Kiểm tra thông tin trước khi gửi.',
    cancel: 'Tạo lại',
    restartConfirmTitle: 'Tạo lại yêu cầu?',
    restartConfirmSubtitle: 'Bản nháp hiện tại sẽ bị xóa.',
    restartConfirmBody: 'Bạn sẽ quay về bước đầu với một yêu cầu trống.',
    keepDraft: 'Tiếp tục tạo yêu cầu',
    restartRequest: 'Xóa và tạo lại',
    navigationLabel: 'Điều hướng tạo yêu cầu',
    blockedChecklist: 'Hãy sửa nội dung giám sát chưa hợp lệ để tiếp tục.',
    blockedItems: 'Thêm ít nhất một item hợp lệ (đủ loại, chiều cao, mô tả, có ghim hoặc vùng khoanh nằm trong khu vực) để tiếp tục.',
    blockedLoading: 'Đang tải dữ liệu…',
    blockedCatalogLoading: 'Đang tải bảng giá hạng mục, chưa thể kiểm tra các item…',
    blockedCatalogError: 'Không tải được bảng giá hạng mục nên chưa thể kiểm tra các item.',
    blockedNotConfigured: pricingConfigMessages.vi.notConfigured,
    blockedTooMany: 'Một đơn có tối đa 100 item. Hãy xoá bớt item.',
    blockedItemInvalid: (name: string, reason: string) => `${name}: ${reason}`,
    blockedQuotePending: 'Đang tính lại báo giá…',
    blockedQuoteError: 'Chưa tính được báo giá nên chưa thể tiếp tục.',
    retryQuote: 'Thử lại',
    areaSummaryLabel: 'Tóm tắt vị trí và vùng giám sát',
    areaSummaryValue: 'Khu vực:',
    stepLabels: {
      1: 'Dịch vụ & mục tiêu',
      2: 'Khu vực & hạng mục',
      4: 'Chi tiết & quyền giám sát',
      5: 'Thời gian',
      6: 'Kết quả bàn giao & xác nhận',
    } as Record<1 | 2 | 3 | 4 | 5 | 6, string>,
    metaErrorTitle: 'Không tải được dữ liệu tạo yêu cầu',
    validation: {
      address: 'Nhập địa chỉ/khu vực cần giám sát.',
      coverageArea: 'INVALID_COVERAGE_AREA',
      locationOutsideCoverage: 'Vùng khoanh phải bao quanh điểm giám sát đã chọn. Hãy di chuyển hoặc vẽ lại vùng.',
      latitude: 'Latitude không hợp lệ.',
      longitude: 'Longitude không hợp lệ.',
      locationUnconfirmed:
        'Xác nhận lại vị trí để đồng bộ địa chỉ, tọa độ và điểm trên bản đồ.',
      outsideZone:
        'Vui lòng chọn lại điểm trong vùng hoạt động.',
      serviceId: 'Chọn dịch vụ giám sát.',
      flightPurpose: 'Chọn mục đích chuyến bay.',
      otherFlightPurpose: 'Nhập mục đích chuyến bay cụ thể.',
      preferredDateFrom: 'Chọn ngày bắt đầu.',
      preferredDateTooSoon:
        'Ngày bay đã chọn quá sớm. Vui lòng chọn ngày từ mốc đặt lịch tối thiểu của hệ thống.',
      preferredDateTo: 'Chọn ngày kết thúc.',
      preferredDateOrder: 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.',
      preferredTimeId: 'Chọn khung giờ.',
      deliverableTypeId: 'Chọn kết quả bàn giao.',
      termsAccepted:
        'Bạn cần đồng ý điều khoản và cam kết bảo mật để gửi yêu cầu.',
      altitudeM: 'Độ cao giám sát mong muốn phải từ 10 đến 120 m.',
      siteContactPhone: 'Số điện thoại liên hệ không hợp lệ.',
      siteContactName: 'Nhập tên người liên hệ tại hiện trường.',
      siteContactPhoneRequired: 'Nhập số điện thoại liên hệ tại hiện trường.',
      accessNotes: 'Nhập điều kiện ra vào khu vực.',
      permitStatus: (zoneName: string) =>
        `Khu vực nằm trong vùng cần xin phép bay (${zoneName}). Hãy cho biết bạn đã có giấy phép hay cần hỗ trợ.`,
      permitNumber: 'Nhập số giấy phép bay.',
      permitDocuments: 'Đính kèm tệp giấy phép bay (PDF hoặc ảnh).',
      permitExpiresOn: 'Chọn ngày hết hạn của giấy phép.',
      permitExpired:
        'Giấy phép hết hạn trước ngày bay. Hãy dùng giấy phép còn hiệu lực đến hết ngày bay.',
      monitoringRelationship: 'Chọn quan hệ của bạn với khu vực giám sát.',
      otherMonitoringRelationship: 'Nhập quan hệ cụ thể của bạn với khu vực.',
      monitoringAuthorizationConfirmed:
        'Bạn cần xác nhận quyền yêu cầu giám sát trước khi gửi.',
      monitoringAuthorizationDocuments:
        'Hoàn tất tên và tệp đính kèm cho từng tài liệu đã thêm.',
    },
    scoreNotes: {
      missingAddress: 'Thiếu địa chỉ mô tả khu vực giám sát.',
      missingService: 'Chưa chọn dịch vụ giám sát.',
      missingDeliverable: 'Chưa chọn kết quả bàn giao.',
      missingSchedule: 'Thiếu ngày hoặc khung giờ bay.',
      largeRadius: 'Bán kính lớn, nên chia khu vực thành nhiều lượt bay.',
      allGood: 'Thông tin đủ để gửi yêu cầu cho bộ phận vận hành kiểm tra.',
    },
  },
  en: {
    pageTitle: 'Create Monitoring Request',
    pageSubtitle:
      'State the purpose, define the monitoring area, add items and see the quotation, pick a schedule, then confirm deliverables.',
    reviewTitle: 'Review & submit request',
    reviewSubtitle: 'Check your information before submitting.',
    cancel: 'Start over',
    restartConfirmTitle: 'Start over?',
    restartConfirmSubtitle: 'Your current draft will be deleted.',
    restartConfirmBody: 'You will return to the first step with a blank request.',
    keepDraft: 'Continue creating request',
    restartRequest: 'Clear and start over',
    navigationLabel: 'Request navigation',
    blockedChecklist: 'Fix the invalid monitoring content to continue.',
    blockedItems: 'Add at least one valid item (type, height, description and a pin or outline inside the area) to continue.',
    blockedLoading: 'Loading data…',
    blockedCatalogLoading: 'Loading the item price list, items cannot be checked yet…',
    blockedCatalogError: 'The item price list could not be loaded, so the items cannot be checked.',
    blockedNotConfigured: pricingConfigMessages.en.notConfigured,
    blockedTooMany: 'An order can have at most 100 items. Remove some items.',
    blockedItemInvalid: (name: string, reason: string) => `${name}: ${reason}`,
    blockedQuotePending: 'Recalculating the quotation…',
    blockedQuoteError: 'The quotation could not be calculated, so you cannot continue yet.',
    retryQuote: 'Retry',
    areaSummaryLabel: 'Location and monitoring area summary',
    areaSummaryValue: 'Area:',
    stepLabels: {
      1: 'Service & target',
      2: 'Area & items',
      4: 'Site details & authorization',
      5: 'Schedule',
      6: 'Deliverables & confirmation',
    } as Record<1 | 2 | 3 | 4 | 5 | 6, string>,
    metaErrorTitle: 'Unable to load data for creating this request',
    validation: {
      address: 'Enter the address/area to monitor.',
      coverageArea: 'INVALID_COVERAGE_AREA',
      locationOutsideCoverage: 'The drawn area must contain the selected monitoring point. Move or redraw the area.',
      latitude: 'Invalid latitude.',
      longitude: 'Invalid longitude.',
      locationUnconfirmed:
        'Confirm this location so the address, coordinates, and map point stay in sync.',
      outsideZone:
        'Please pick a point inside an operating area.',
      serviceId: 'Select a monitoring service.',
      flightPurpose: 'Select a flight purpose.',
      otherFlightPurpose: 'Enter the specific flight purpose.',
      preferredDateFrom: 'Select a start date.',
      preferredDateTooSoon:
        'The selected flight date is too early. Choose a date within the required advance notice period.',
      preferredDateTo: 'Select an end date.',
      preferredDateOrder: 'End date must be on or after the start date.',
      preferredTimeId: 'Select a time window.',
      deliverableTypeId: 'Select a deliverable.',
      termsAccepted:
        'You must accept the terms and the security commitment to submit.',
      altitudeM: 'Flight altitude must be between 10 and 120 m.',
      siteContactPhone: 'Invalid contact phone number.',
      siteContactName: 'Enter the on-site contact name.',
      siteContactPhoneRequired: 'Enter the on-site contact phone number.',
      accessNotes: 'Enter the access conditions.',
      permitStatus: (zoneName: string) =>
        `The area is inside airspace that needs a flight permit (${zoneName}). Tell us whether you hold a permit or need support.`,
      permitNumber: 'Enter the flight permit number.',
      permitDocuments: 'Attach the flight permit file (PDF or image).',
      permitExpiresOn: 'Choose the permit expiry date.',
      permitExpired:
        'The permit expires before the flight date. Use a permit valid through the flight date.',
      monitoringRelationship:
        'Select your relationship to the monitoring area.',
      otherMonitoringRelationship:
        'Enter your specific relationship to the monitoring area.',
      monitoringAuthorizationConfirmed:
        'Confirm your right to request monitoring before submitting.',
      monitoringAuthorizationDocuments:
        'Complete the name and attachment for every added document.',
    },
    scoreNotes: {
      missingAddress: 'Missing an address describing the monitoring area.',
      missingService: 'No monitoring service selected.',
      missingDeliverable: 'No deliverable selected.',
      missingSchedule: 'Missing flight date or time window.',
      largeRadius:
        'Large radius: consider splitting the area into multiple flights.',
      allGood:
        'Enough information to submit this request for operations review.',
    },
  },
})

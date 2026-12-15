import type { OrderPolicyCatalog } from '../../../api/orderPolicyApi'

export const orderPolicyFixture: OrderPolicyCatalog = {
  version: '2026-12-06',
  effectiveDate: '2026-12-06',
  retentionDays: 30,
  translations: {
    vi: {
      terms: {
        title: 'Điều khoản sử dụng dịch vụ',
        sections: [
          {
            heading: '1. Phạm vi dịch vụ',
            paragraphs: [
              'OnDemand Monitor hỗ trợ tiếp nhận yêu cầu giám sát bằng drone, lập và thực hiện nhiệm vụ, nghiệm thu và bàn giao kết quả theo đơn hàng. Phạm vi thực hiện được xác định bằng checklist, báo giá và hợp đồng của đơn hàng.',
            ],
          },
        ],
      },
      privacy: {
        title: 'Chính sách xử lý dữ liệu',
        sections: [
          {
            heading: '4. Thời hạn ảnh/video kết quả: 30 ngày',
            paragraphs: [
              'Thời hạn lưu ảnh/video kết quả là 30 ngày tính từ mốc bàn giao bản gốc đủ điều kiện được hệ thống ghi nhận cho đơn hàng, không tính từ ngày tạo đơn hoặc upload. Với đơn có nhiều nhiệm vụ, hệ thống chỉ thiết lập mốc khi các kết quả nhiệm vụ hiệu lực đã được nghiệm thu, được khách hàng chấp nhận và không còn yêu cầu làm lại đang mở, tại lần bàn giao bản gốc đủ điều kiện.',
              'Mốc hết hạn được lưu chung cho đơn hàng và không tự gia hạn theo từng lần tải, từng nhiệm vụ hoặc từng lần gửi lại kết quả. Kiểm tra thời điểm hết hạn hiển thị trên đơn và tải bản sao cần thiết trước thời điểm đó.',
            ],
          },
        ],
      },
    },
    en: {
      terms: {
        title: 'Terms of service',
        sections: [
          {
            heading: '1. Service scope',
            paragraphs: [
              'OnDemand Monitor supports drone monitoring requests, mission execution, acceptance and delivery. The order checklist, approved quotation and service contract define the agreed scope.',
            ],
          },
        ],
      },
      privacy: {
        title: 'Data processing policy',
        sections: [
          {
            heading: '4. Result-media retention: 30 days',
            paragraphs: [
              'Result photos/videos are retained for 30 days from the eligible original-file handover timestamp recorded for the order, not from creation or upload. For multiple missions, expiry is first established at an eligible original-file handover after all effective mission results are accepted and no active rework request remains.',
              'Expiry is shared by the order. Subsequent downloads, individual missions and repeat deliveries do not automatically renew it. Check the expiry shown on your order and download necessary copies beforehand.',
            ],
          },
        ],
      },
    },
  },
  contentHash:
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
}

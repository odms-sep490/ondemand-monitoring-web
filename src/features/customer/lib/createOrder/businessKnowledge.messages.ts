import { defineMessages } from '../../../../shared/i18n'

type Figures = {
  deployFee: string
  areaFreeHa: string
  areaStepHa: string
  areaStepPrice: string
  heightFreeM: string
  heightPricePerM: string
  heightMaxM: string
  photoPrice: string
  photoMin: string
  clipPrice: string
  clipBlockSeconds: string
  clipBlockPrice: string
}

/**
 * MiMi's explanation of the item-based pricing. Every figure is formatted from the admin-managed
 * catalog that the page passes in at runtime; this file contains no amounts.
 */
export const pricingKnowledgeMessages = defineMessages({
  vi: {
    catalogNotReady:
      'Bảng giá hạng mục chưa tải xong nên MiMi chưa giải thích được các con số. Bạn thử lại sau ít giây nhé.',
    title: 'Cách tính chi phí theo hạng mục (số liệu do quản trị cấu hình, lấy trực tiếp từ hệ thống):',
    deploy: (f: Figures) => `Phí triển khai ${f.deployFee}, chỉ tính một lần cho mỗi đơn.`,
    area: (f: Figures) =>
      `Diện tích: miễn phí đến ${f.areaFreeHa} ha; phần vượt tính ${f.areaStepPrice} cho mỗi ${f.areaStepHa} ha (làm tròn lên).`,
    base: (types: string) => `Giá nền mỗi hạng mục theo loại quan sát: ${types}.`,
    height: (f: Figures) =>
      `Chiều cao: miễn phí đến ${f.heightFreeM} m; phần vượt tính ${f.heightPricePerM} mỗi mét, tối đa ${f.heightMaxM} m.`,
    photos: (f: Figures) => `Ảnh: ${f.photoPrice} mỗi ảnh, tối thiểu ${f.photoMin} ảnh cho mỗi hạng mục.`,
    clips: (f: Figures) =>
      `Clip video: ${f.clipPrice} mỗi clip, cộng ${f.clipBlockPrice} cho mỗi ${f.clipBlockSeconds} giây quay (tổng thời lượng làm tròn lên).`,
    difficulty: (levels: string) =>
      `Hệ số độ khó${levels ? ` (${levels})` : ''} do Manager đặt sau khi xem xét hạng mục, không phải do khách hay MiMi chọn.`,
    vat: 'VAT chưa được xác nhận.',
    noHidden: 'Không có chi phí ẩn: mọi khoản đều hiện trong bảng báo giá bên cạnh các hạng mục.',
    noDefaultPrice:
      'Giá không còn tính theo gói dịch vụ hay checklist mà theo từng hạng mục bạn thêm; dịch vụ chỉ để chọn từ danh sách.',
    serviceChoice:
      'Giá không phụ thuộc vào việc chọn dịch vụ nào mà phụ thuộc vào các hạng mục bạn thêm, nên MiMi chưa thể chọn dịch vụ theo mức giá.',
  },
  en: {
    catalogNotReady:
      'The item price catalog has not loaded yet, so MiMi cannot explain the figures. Please try again in a few seconds.',
    title: 'How the cost is built per item (figures are configured by the admins and read live from the system):',
    deploy: (f: Figures) => `Deployment fee ${f.deployFee}, charged once per order.`,
    area: (f: Figures) =>
      `Area: free up to ${f.areaFreeHa} ha; beyond that ${f.areaStepPrice} per ${f.areaStepHa} ha (rounded up).`,
    base: (types: string) => `Base price per item by observation type: ${types}.`,
    height: (f: Figures) =>
      `Height: free up to ${f.heightFreeM} m; beyond that ${f.heightPricePerM} per metre, up to ${f.heightMaxM} m.`,
    photos: (f: Figures) => `Photos: ${f.photoPrice} each, minimum ${f.photoMin} per item.`,
    clips: (f: Figures) =>
      `Video clips: ${f.clipPrice} per clip, plus ${f.clipBlockPrice} for every ${f.clipBlockSeconds} seconds filmed (total duration rounded up).`,
    difficulty: (levels: string) =>
      `The difficulty coefficient${levels ? ` (${levels})` : ''} is set by the Manager after reviewing the items; neither you nor MiMi choose it.`,
    vat: 'VAT is not confirmed yet.',
    noHidden: 'There are no hidden costs: every charge appears in the price table next to the items.',
    noDefaultPrice:
      'Pricing no longer follows a service package or a checklist; it follows each item you add, and the service is only chosen from the list.',
    serviceChoice:
      'The price does not depend on which service you pick but on the items you add, so MiMi cannot choose a service by price.',
  },
})

import {
  CameraOutlined,
  EnvironmentOutlined,
  BuildOutlined,
  HomeOutlined,
  ApartmentOutlined,
  BankOutlined,
  SunOutlined,
  ClusterOutlined,
  CloudOutlined,
  ProductOutlined,
} from '@ant-design/icons'
import type { Tr } from '../objects/draft'

const examples: Record<string, [typeof CameraOutlined, string, string]> = {
  AREA_MONITORING: [
    CameraOutlined,
    'Chụp toàn cảnh khuôn viên và các lối ra vào.',
    'Photograph the whole site and its entrances.',
  ],
  EXTERIOR_INSPECTION: [
    BankOutlined,
    'Chụp cận cảnh chỗ bong sơn trên mặt ngoài tòa nhà.',
    'Photograph peeling paint on the building facade.',
  ],
  ROOF_INSPECTION: [
    HomeOutlined,
    'Quan sát các tấm tôn bị xô lệch sau mưa lớn.',
    'Look for displaced roof panels after heavy rain.',
  ],
  CONSTRUCTION_PROGRESS: [
    BuildOutlined,
    'Ghi lại phần móng và các tầng đã thi công trong tuần.',
    'Document foundations and floors built this week.',
  ],
  INFRASTRUCTURE_INSPECTION: [
    ApartmentOutlined,
    'Ghi hình mặt cầu, lan can và hai đầu cầu.',
    'Capture the bridge deck, railings and approaches.',
  ],
  LANDSCAPE_MONITORING: [
    SunOutlined,
    'Quan sát cây nghiêng và các mảng cỏ bị khô trong sân.',
    'Look for leaning trees and dry patches of grass.',
  ],
  FOREST_MONITORING: [
    ClusterOutlined,
    'Ghi nhận khoảng trống giữa các tán cây dọc bìa rừng.',
    'Document canopy gaps along the forest edge.',
  ],
  CROP_MONITORING: [
    ProductOutlined,
    'Tìm những luống cây vàng lá hoặc phát triển không đều.',
    'Look for yellowing or uneven growth across crop rows.',
  ],
  WATER_MONITORING: [
    CloudOutlined,
    'Ghi hình rác nổi và bèo tập trung ven hồ.',
    'Locate floating litter and weeds near the lakeshore.',
  ],
}
const areaExamples: Record<string, [string, string]> = {
  BUILDING: [
    'Chụp toàn cảnh tòa nhà, lối vào và khoảng sân phía trước.',
    'Capture the building, entrance and front yard.',
  ],
  SPORTS: [
    'Chụp trọn mặt sân, đường biên và khu vực khán đài.',
    'Capture the pitch, sidelines and stands.',
  ],
  CONSTRUCTION: [
    'Chụp toàn cảnh công trường, đường vào và bãi vật liệu.',
    'Capture the site, access road and materials yard.',
  ],
  INDUSTRIAL: [
    'Ghi hình các dãy nhà xưởng và đường xe tải ra vào.',
    'Capture workshop rows and truck access routes.',
  ],
  PARKING: [
    'Chụp bố trí các dãy đỗ xe và lối ra vào.',
    'Capture the parking rows and access lanes.',
  ],
  FOREST: [
    'Chụp ranh giới lô rừng và đường mòn xung quanh.',
    'Capture forest edges and nearby trails.',
  ],
  AGRICULTURE: [
    'Ghi hình ranh giới ruộng, đường đi và mương tưới.',
    'Capture field edges, paths and irrigation ditches.',
  ],
  GREEN_SPACE: [
    'Chụp toàn cảnh vườn, lối đi và khu vực nghỉ chân.',
    'Capture the garden, paths and seating areas.',
  ],
  LAND: [
    'Chụp toàn bộ lô đất, hàng rào và đường tiếp cận.',
    'Capture the plot, fence and access road.',
  ],
  WATER: [
    'Chụp toàn bộ vùng nước và đường bờ xung quanh.',
    'Capture the water and its shoreline.',
  ],
  INFRASTRUCTURE: [
    'Ghi hình toàn tuyến và các đường kết nối.',
    'Capture the route and its connecting roads.',
  ],
}
export function serviceExample(code: string, tr: Tr, type?: string) {
  const contextual =
    code === 'AREA_MONITORING' && type ? areaExamples[type] : undefined
  const entry = examples[code]
  return {
    Icon: entry?.[0] ?? EnvironmentOutlined,
    example: contextual
      ? tr(...contextual)
      : entry
        ? tr(entry[1], entry[2])
        : '',
  }
}

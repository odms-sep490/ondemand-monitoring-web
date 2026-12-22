import {
  HomeOutlined,
  BuildOutlined,
  ShopOutlined,
  TrophyOutlined,
  CarOutlined,
  SunOutlined,
  ClusterOutlined,
  ProductOutlined,
  CloudOutlined,
  BorderOutlined,
  ApartmentOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons'
import type { Tr } from './draft'

const examples: Record<string, [typeof HomeOutlined, string, string]> = {
  BUILDING: [
    HomeOutlined,
    'Tòa A cạnh cổng chính, cần quan sát mặt trước và mái.',
    'Building A by the main gate, focus on the front and roof.',
  ],
  CONSTRUCTION: [
    BuildOutlined,
    'Khối nhà đang xây phía đông, có cần cẩu gần cổng.',
    'East block under construction, crane near the entrance.',
  ],
  INDUSTRIAL: [
    ShopOutlined,
    'Xưởng số 2 có mái tôn và khu bốc dỡ ở phía sau.',
    'Workshop 2 with a metal roof and rear loading bay.',
  ],
  SPORTS: [
    TrophyOutlined,
    'Sân bóng cạnh nhà thi đấu, có lưới cao hai đầu sân.',
    'Football pitch beside the gym with high nets at both ends.',
  ],
  PARKING: [
    CarOutlined,
    'Bãi xe phía sau tòa A, có mái che ở dãy bên trái.',
    'Car park behind building A, covered bays on the left.',
  ],
  GREEN_SPACE: [
    SunOutlined,
    'Vườn cây cạnh thư viện, có lối đi và chòi nghỉ.',
    'Garden next to the library with paths and a gazebo.',
  ],
  FOREST: [
    ClusterOutlined,
    'Rừng keo ven suối, cây mọc dày ở phía bắc.',
    'Acacia forest along a stream, dense on the north side.',
  ],
  AGRICULTURE: [
    ProductOutlined,
    'Vườn xoài đang ra hoa, có lưới che ở góc phía tây.',
    'Mango orchard in bloom, netting at the west corner.',
  ],
  WATER: [
    CloudOutlined,
    'Hồ cảnh quan giữa khuôn viên, có cầu đi bộ bắc qua.',
    'Campus lake with a pedestrian bridge.',
  ],
  LAND: [
    BorderOutlined,
    'Lô đất cạnh đường D1, có hàng rào và một số cây cao.',
    'Plot beside D1 road with a fence and several tall trees.',
  ],
  INFRASTRUCTURE: [
    ApartmentOutlined,
    'Cầu qua kênh, cần quan sát mặt cầu và hai đầu cầu.',
    'Canal bridge, focus on the deck and both ends.',
  ],
  OTHER: [
    EnvironmentOutlined,
    'Cụm pin mặt trời sau nhà kho, cần kiểm tra bề mặt các tấm pin.',
    'Solar panels behind the warehouse, inspect the panel surfaces.',
  ],
}

export function exampleFor(code: string, tr: Tr) {
  const entry = examples[code]
  return {
    Icon: entry?.[0] ?? EnvironmentOutlined,
    description: entry
      ? tr('Ví dụ: ' + entry[1], 'Example: ' + entry[2])
      : tr(
          'Mô tả vị trí và đặc điểm dễ nhận biết',
          'Describe the location and distinguishing features',
        ),
  }
}

const hints: Record<string, [string, string]> = {
  TERRAIN: [
    'Chọn theo độ dốc của mặt đất. Nếu chưa chắc, bạn có thể chọn “Không rõ”.',
    'Consider the slope of the ground. Choose “Not sure” if uncertain.',
  ],
  FACILITY: [
    'Chọn công năng chính. Ví dụ, khối lớp học thuộc trường học.',
    'Choose the main purpose of the building.',
  ],
  FLOORS: [
    'Số tầng đã xây, kể cả tầng trệt.',
    'Count built floors, including the ground floor.',
  ],
  PLANNED_FLOORS: [
    'Tổng số tầng khi hoàn thành.',
    'Total floors when complete.',
  ],
  HEIGHT: [
    'Từ mặt đất đến điểm cao nhất.',
    'From the ground to the highest point.',
  ],
  ACTIVITY: [
    'Chọn theo tình trạng sử dụng hiện nay.',
    'Choose based on current use.',
  ],
  ROOF: [
    'Mái bằng như sân thượng, mái dốc như mái ngói.',
    'A terrace is flat, a pitched roof slopes.',
  ],
  NOTES: [
    'Ví dụ: Có ăng-ten hoặc bồn nước trên mái.',
    'Example: Antenna or water tank on the roof.',
  ],
  STAGE: [
    'Nếu đang dựng cột hoặc đổ sàn, chọn giai đoạn thi công kết cấu.',
    'Choose the current main construction activity.',
  ],
  HIGH_EQUIPMENT: [
    'Ví dụ: Cần cẩu, giàn giáo hoặc xe nâng.',
    'For example, cranes, scaffolding or lifts.',
  ],
  INDUSTRY: [
    'Nơi sản xuất là nhà xưởng. Nơi chủ yếu để chứa hàng là nhà kho.',
    'Choose the main activity at the facility.',
  ],
  RESTRICTED: [
    'Ví dụ: Phải xin phép mới được vào.',
    'For example, permission is required for entry.',
  ],
  SPORT: ['Chọn môn thể thao chính trên sân.', 'Choose the primary sport.'],
  SURFACE: [
    'Cỏ tự nhiên mọc trên đất. Cỏ nhân tạo thường có sợi đều và hạt cao su.',
    'Natural grass grows in soil. Artificial turf often has uniform blades and rubber granules.',
  ],
  SPACE: [
    'Sân có tường bao và mái kín là sân trong nhà.',
    'A court inside a gym is indoors.',
  ],
  STANDS: [
    'Dãy ghế hoặc bậc ngồi cho khán giả.',
    'Rows of seats or steps for spectators.',
  ],
  NETS: [
    'Ví dụ: Lưới chắn bóng hoặc cột chiếu sáng.',
    'For example, ball nets or floodlight poles.',
  ],
  VEHICLE: [
    'Có thể chọn nhiều loại xe thường đỗ tại đây.',
    'Select all vehicle types usually parked here.',
  ],
  PARKING_TYPE: [
    'Bãi ở tầng hầm thuộc loại trong nhà.',
    'An underground garage is indoors.',
  ],
  COVERED: ['Kể cả mái che một phần bãi xe.', 'Include partial shelters.'],
  GREEN_TYPE: [
    'Chọn phần chiếm nhiều diện tích nhất, chẳng hạn bãi cỏ giữa sân trường.',
    'Choose the largest part of the space.',
  ],
  VEGETATION: [
    'Chọn nhóm cây chiếm phần lớn diện tích.',
    'Choose trees for mostly woody vegetation.',
  ],
  TREE_HEIGHT: [
    'Ước lượng từ gốc đến ngọn cây điển hình.',
    'Estimate a typical tree from base to top.',
  ],
  DENSITY: [
    'Tán cây sát nhau là dày, cách xa nhau là thưa.',
    'Touching crowns are dense, wide gaps are sparse.',
  ],
  STRUCTURES: [
    'Ví dụ: Chòi nghỉ, nhà kính hoặc cầu nhỏ.',
    'Examples include gazebos, greenhouses or footbridges.',
  ],
  FOREST_TYPE: [
    'Rừng trồng thường có các hàng cây đều nhau.',
    'Planted forests often have regular rows.',
  ],
  TREE: [
    'Ví dụ: Keo, thông hoặc bạch đàn.',
    'Example: Acacia, pine or eucalyptus.',
  ],
  FARMING: [
    'Ví dụ: Vườn cây ăn trái hoặc ruộng lúa.',
    'Examples include orchards and rice fields.',
  ],
  CROP: ['Ví dụ: Xoài, lúa hoặc cà phê.', 'Example: Mango, rice or coffee.'],
  GROWTH: [
    'Nếu phần lớn cây đã nở hoa, chọn giai đoạn ra hoa.',
    'Choose the current stage of most plants.',
  ],
  GREENHOUSE: [
    'Kể cả lưới che một phần luống cây.',
    'Include partially covered beds.',
  ],
  WATER_TYPE: [
    'Ví dụ: Hồ cảnh quan hoặc ao nuôi cá.',
    'Examples include a lake or fish pond.',
  ],
  WATER_USE: [
    'Chọn mục đích sử dụng chính của nguồn nước.',
    'Choose the main use of the water.',
  ],
  FLOW: [
    'Nước hồ thường tĩnh, nước sông thường chảy.',
    'Lakes are usually still, rivers usually flow.',
  ],
  WATER_STRUCTURES: [
    'Ví dụ: Cầu, bè nổi hoặc bến tàu.',
    'Examples include bridges, rafts or piers.',
  ],
  BOATS: [
    'Ví dụ: Tàu, thuyền qua lại hằng ngày.',
    'For example, boats passing daily.',
  ],
  LAND_TYPE: [
    'Lô đất chưa xây nhà hoặc công trình có thể chọn đất trống.',
    'Use what is currently visible on the land.',
  ],
  LAND_USE: [
    'Ví dụ: Đất đang làm bãi tập kết là đang sử dụng.',
    'Land used for storage is in use.',
  ],
  OBSTACLES: [
    'Ví dụ: Cột điện, hàng rào hoặc đống vật liệu.',
    'Examples include poles, fences or material piles.',
  ],
  INFRA_TYPE: [
    'Nếu cần kiểm tra nhịp cầu bắc qua sông, chọn cầu.',
    'Choose the main structure to observe.',
  ],
  LENGTH: [
    'Ước lượng từ đầu đến cuối đoạn cần giám sát.',
    'Estimate the length of the section to monitor.',
  ],
  TRAFFIC: [
    'Ví dụ: Xe máy, ô tô thường xuyên đi qua.',
    'For example, regular car or motorcycle traffic.',
  ],
}
export function fieldHint(code: string, tr: Tr) {
  const hint = hints[code]
  return hint ? tr(...hint) : ''
}

import type { Tr } from '../objects/draft'

const services: Record<string, string> = {
  AGR: 'CROP_MONITORING',
  CON: 'CONSTRUCTION_PROGRESS',
  EXT: 'EXTERIOR_INSPECTION',
  FOR: 'FOREST_MONITORING',
  GEN: 'AREA_MONITORING',
  INF: 'INFRASTRUCTURE_INSPECTION',
  LAND: 'LANDSCAPE_MONITORING',
  ROOF: 'ROOF_INSPECTION',
  WAT: 'WATER_MONITORING',
}
const examples: Record<string, [string, string]> = {
  GEN01: [
    'Lấy trọn đối tượng cùng lối vào để dễ nhận ra vị trí.',
    'Frame the whole subject and its entrance for context.',
  ],
  GEN02: [
    'Nhìn từ trên cao để thấy ranh giới và các lối đi chính.',
    'Show the boundaries and main paths from above.',
  ],
  GEN03: [
    'Chụp riêng từng phân khu từ cùng một góc để dễ đối chiếu.',
    'Capture each section from the same angle for comparison.',
  ],
  GEN04: [
    'Đánh dấu cổng phụ trên bản đồ để người chụp biết đúng vị trí.',
    'Mark the side gate on the map to identify the exact spot.',
  ],
  GEN05: [
    'Quan sát khoảng hẹp phía sau nhà kho nếu có thể tiếp cận an toàn.',
    'Show the narrow space behind the warehouse if safely accessible.',
  ],
  GEN06: [
    'Chụp rõ dấu hiệu bất thường và giữ phần xung quanh để dễ định vị.',
    'Include nearby landmarks when capturing an anomaly.',
  ],
  GEN07: [
    'Ghi lại lối ra vào sau khi hoàn tất buổi giám sát.',
    'Show the entrance at the end of the visit.',
  ],
  GEN08: [
    'Quay liền mạch từ mặt trước qua hai bên và mặt sau.',
    'Record one continuous view of the front, sides and rear.',
  ],
  AGR01: [
    'Lấy trọn thửa ruộng, bờ bao và đường đi giữa các luống.',
    'Show the plot, banks and paths between rows.',
  ],
  AGR02: [
    'So sánh luống cây xanh tốt với luống có lá vàng hoặc mọc thưa.',
    'Compare healthy rows with yellow or sparse ones.',
  ],
  AGR03: [
    'Theo dõi mương từ đầu nguồn đến đoạn dẫn nước vào ruộng.',
    'Follow the irrigation ditch from the inlet to the field.',
  ],
  CON01: [
    'Lấy trọn khối nhà đang xây cùng giàn giáo xung quanh.',
    'Frame the building under construction and its scaffolding.',
  ],
  CON02: [
    'Ghi riêng phần móng đã đổ và khu vực đang dựng cột.',
    'Show completed foundations and columns being erected separately.',
  ],
  CON03: [
    'Ghi lại vị trí đặt thép, cát và lối vận chuyển vật liệu.',
    'Show the steel and sand storage areas and delivery route.',
  ],
  CON04: [
    'Quan sát cổng công trường và đoạn đường xe tải ra vào.',
    'Show the site gate and truck access road.',
  ],
  CON05: [
    'Dùng cùng góc nhìn với ảnh tuần trước để so sánh số tầng đã xây.',
    'Repeat last week’s view to compare completed floors.',
  ],
  EXT01: [
    'Chụp rõ mặt tiền và phần tường bên hông cần kiểm tra.',
    'Show the front and the side wall of interest.',
  ],
  EXT02: [
    'Ghi rõ vị trí bong sơn hoặc vệt ẩm bên dưới cửa sổ.',
    'Show peeling paint or damp marks below a window.',
  ],
  EXT03: [
    'Quan sát khung cửa, mái che và giá đỡ điều hòa bên ngoài.',
    'Show window frames, awnings and external AC brackets.',
  ],
  FOR01: [
    'Lấy trọn lô rừng và con đường chạy dọc bìa rừng.',
    'Show the forest plot and the road along its edge.',
  ],
  FOR02: [
    'Ghi lại khoảng trống giữa các tán cây gần suối.',
    'Show gaps in the canopy near the stream.',
  ],
  FOR03: [
    'Quan sát cụm cây đổi màu hoặc gãy đổ sau mưa.',
    'Show discoloured or fallen trees after rain.',
  ],
  FOR04: [
    'Ghi hình đường mòn cắt qua ranh giới lô rừng.',
    'Show the trail crossing the forest boundary.',
  ],
  INF01: [
    'Ghi nhận điểm đầu, điểm cuối và các nút giao trên tuyến.',
    'Cover the start, end and intersections along the route.',
  ],
  INF02: [
    'Quan sát ổ gà hoặc đoạn mặt đường bị lún gần giao lộ.',
    'Show potholes or sunken pavement near the junction.',
  ],
  INF03: [
    'Ghi cận cảnh chỗ tiếp giáp giữa trụ và dầm cầu.',
    'Show where the bridge pier meets the beam.',
  ],
  INF04: [
    'Ghi lại đoạn mương có lá cây hoặc đất đá chắn dòng nước.',
    'Show leaves or debris blocking a drain.',
  ],
  LAND01: [
    'Ghi lại vị trí bồn hoa và các dải cây dọc lối đi.',
    'Show flowerbeds and tree lines along the paths.',
  ],
  LAND02: [
    'Quan sát tán cây nghiêng về phía mái nhà hoặc đường đi.',
    'Show canopies leaning over roofs or paths.',
  ],
  LAND03: [
    'Ghi rõ mảng cỏ bị khô cạnh vòi tưới.',
    'Show dry grass near a sprinkler.',
  ],
  LAND04: [
    'Quan sát đoạn đường lát gạch bị kênh hoặc bị cây che khuất.',
    'Show uneven paving or paths obscured by plants.',
  ],
  ROOF01: [
    'Ghi rõ phần mái tôn bị xô lệch sau mưa lớn.',
    'Show displaced roof panels after heavy rain.',
  ],
  ROOF02: [
    'Quan sát chân bồn nước và khung đỡ pin mặt trời.',
    'Show water tank supports and solar panel mounts.',
  ],
  ROOF03: [
    'Ghi cận cảnh khe hở tại chỗ hai tấm tôn tiếp giáp.',
    'Show gaps where two roof panels meet.',
  ],
  ROOF04: [
    'Quan sát lá cây đọng trong máng gần ống thoát nước.',
    'Show leaves in the gutter near the downpipe.',
  ],
  WAT01: [
    'Ghi lại ranh giới mặt hồ và phần bờ tiếp giáp.',
    'Show the lake boundary and adjacent shoreline.',
  ],
  WAT02: [
    'Ghi rõ vị trí bèo hoặc rác nổi tập trung gần bến.',
    'Show weeds or floating litter near the pier.',
  ],
  WAT03: [
    'Quan sát đoạn bờ bị sạt hoặc lộ rễ cây sát mép nước.',
    'Show eroded banks or exposed roots at the waterline.',
  ],
}
const overview: Record<string, [string, string]> = {
  SPORTS: [
    'Chụp trọn mặt sân, đường biên và hai đầu sân.',
    'Frame the whole pitch, sidelines and both ends.',
  ],
  PARKING: [
    'Chụp các dãy đỗ xe và lối ra vào.',
    'Show the parking rows and entrances.',
  ],
  AGRICULTURE: examples.AGR01,
  WATER: examples.WAT01,
  FOREST: examples.FOR01,
  INFRASTRUCTURE: examples.INF01,
  GREEN_SPACE: examples.LAND01,
  LAND: [
    'Chụp trọn thửa đất và các mốc ranh giới.',
    'Show the plot and its boundary markers.',
  ],
  CONSTRUCTION: examples.CON01,
  INDUSTRIAL: [
    'Chụp toàn khu nhà xưởng và đường nội bộ.',
    'Show the plant and internal roads.',
  ],
  BUILDING: [
    'Chụp trọn tòa nhà và lối vào chính.',
    'Frame the building and main entrance.',
  ],
}

export function taskGuide(code: string, type: string, tr: Tr) {
  const text = examples[code]
  if (!text) return null
  const hint = code === 'GEN01' ? overview[type] : undefined
  return {
    service: services[code.replace(/\d+$/, '')],
    example: tr(...(hint ?? text)),
  }
}

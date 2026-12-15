import { defineMessages } from '../../i18n'

export const coverageMetricInfoMessages = defineMessages({
  vi: {
    area: 'Diện tích',
    perimeter: 'Chu vi',
    radius: 'Bán kính',
    areaInfo:
      'Diện tích bề mặt bên trong đường bao, tính theo hình dạng thực trên mặt cầu Trái Đất (1 ha = 10.000 m²).',
    perimeterInfo:
      'Tổng chiều dài đường bao: cộng khoảng cách thực trên mặt đất giữa các đỉnh liên tiếp.',
    radiusInfo:
      'Bán kính tương đương: bán kính của hình tròn có cùng diện tích với vùng đã khoanh (√(diện tích ÷ π)).',
    radiusInfoCircle: 'Bán kính đã chọn, tính từ tâm đến đường tròn.',
    explain: (label: string) => `Cách tính ${label.toLowerCase()}`,
  },
  en: {
    area: 'Area',
    perimeter: 'Perimeter',
    radius: 'Radius',
    areaInfo:
      'Surface area inside the boundary, measured on the Earth’s curved surface (1 ha = 10,000 m²).',
    perimeterInfo:
      'Total boundary length: the sum of ground distances between consecutive vertices.',
    radiusInfo:
      'Equivalent radius: the radius of a circle with the same area as the drawn zone (√(area ÷ π)).',
    radiusInfoCircle:
      'The selected radius, from the center to the circle edge.',
    explain: (label: string) => `How ${label.toLowerCase()} is calculated`,
  },
})

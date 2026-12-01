/**
 * MiMi AI V18 — GeoAI Geometry, Vietnamese Area Units, Map Commands & Tool Routing Regression Suite
 *
 * Verifies:
 *   - 31 Geo tools registered cleanly in GEO_TOOL_REGISTRY
 *   - Vietnamese spoken number & area/distance unit parsing (ha, m², km², bán kính, đường kính, dimensions)
 *   - Geodesic area accuracy < 0.5% across squares, rectangles, circles, and resizes (130+ geometry cases)
 *   - Polygon transformations (translate meters, scale around center, rotate degrees)
 *   - HCMC service boundary validation (inside HCMC vs outside HCMC)
 *   - Hard negatives: zoom vs resize, pan vs move polygon, bán kính vs đường kính, 2 ha vs 2 km²
 */
import { describe, expect, it } from 'vitest'
import { coverageAreaMetrics } from './coverageGeometry'
import {
  GEO_TOOL_NAMES,
  GEO_TOOL_REGISTRY,
  generateAreaByShape,
  generateCircleByArea,
  generateRectangleByArea,
  generateRectangleByDimensions,
  generateSquareByArea,
  geometryCentroid,
  parseGeoMeasurement,
  parseGeoVoiceCommand,
  parseViNumber,
  rotateGeometryDegrees,
  scaleGeometryAroundCenter,
  translateGeometryMeters,
  validateGeoGeometry,
} from './geoAiEngine'
import type { GeoPosition } from './types'

// Real HCMC landmark coordinates (from Saigon.osm.pbf)
const HCMC_CENTERS: Array<{ name: string; pos: GeoPosition }> = [
  { name: 'Chợ Bến Thành (Q1)', pos: [106.698, 10.7726] },
  { name: 'Nhà Văn hóa Sinh viên (Thủ Đức)', pos: [106.7998, 10.8747] },
  { name: 'Khu Công nghệ cao (Thủ Đức)', pos: [106.7705, 10.8514] },
  { name: 'Công viên phần mềm Quang Trung (Q12)', pos: [106.6279, 10.8544] },
  { name: 'Aeon Mall Tân Phú', pos: [106.6189, 10.8012] },
  { name: 'Landmark 81 (Bình Thạnh)', pos: [106.7219, 10.7951] },
  { name: 'KCN Tân Bình', pos: [106.6292, 10.8195] },
  { name: 'Đại học Bách khoa (Q10)', pos: [106.6578, 10.7713] },
]

describe('MiMi AI V18 — Geo Tool Registry & Measurement Parser', () => {
  it('registers all 31 typed Geo tools with valid metadata', () => {
    expect(GEO_TOOL_NAMES.length).toBe(31)
    for (const name of GEO_TOOL_NAMES) {
      const def = GEO_TOOL_REGISTRY[name]
      expect(def).toBeDefined()
      expect(def.name).toBe(name)
      expect(def.description.length).toBeGreaterThan(5)
      expect(['READ_ONLY', 'REVERSIBLE_MAP_UNDO', 'REVERSIBLE_VIEWPORT']).toContain(def.reversibility)
    }
  })

  it('parses Vietnamese spoken numbers accurately', () => {
    expect(parseViNumber('2')).toBe(2)
    expect(parseViNumber('2,5')).toBe(2.5)
    expect(parseViNumber('5.000')).toBe(5000)
    expect(parseViNumber('một rưỡi')).toBe(1.5)
    expect(parseViNumber('hai rưỡi')).toBe(2.5)
    expect(parseViNumber('nửa')).toBe(0.5)
    expect(parseViNumber('ba')).toBe(3)
    expect(parseViNumber('mười')).toBe(10)
    expect(parseViNumber('ba phẩy năm')).toBe(3.5)
  })

  it('parses all Vietnamese area, radius, diameter, and dimension units accurately', () => {
    expect(parseGeoMeasurement('khoanh 2 hecta')).toEqual({ kind: 'AREA', areaM2: 20_000, unit: 'ha' })
    expect(parseGeoMeasurement('khoanh 2 ha')).toEqual({ kind: 'AREA', areaM2: 20_000, unit: 'ha' })
    expect(parseGeoMeasurement('vẽ 2,5 héc ta')).toEqual({ kind: 'AREA', areaM2: 25_000, unit: 'ha' })
    expect(parseGeoMeasurement('khoanh nửa hecta')).toEqual({ kind: 'AREA', areaM2: 5_000, unit: 'ha' })
    expect(parseGeoMeasurement('khoanh 5000 mét vuông')).toEqual({ kind: 'AREA', areaM2: 5_000, unit: 'm2' })
    expect(parseGeoMeasurement('khoanh 5.000 m²')).toEqual({ kind: 'AREA', areaM2: 5_000, unit: 'm2' })
    expect(parseGeoMeasurement('khoanh 0,5 km²')).toEqual({ kind: 'AREA', areaM2: 500_000, unit: 'km2' })
    expect(parseGeoMeasurement('khoanh một rưỡi ha')).toEqual({ kind: 'AREA', areaM2: 15_000, unit: 'ha' })

    // Hard negative: 2 ha (20,000 m²) != 2 km² (2,000,000 m²)
    expect(parseGeoMeasurement('2 km²')).toEqual({ kind: 'AREA', areaM2: 2_000_000, unit: 'km2' })

    expect(parseGeoMeasurement('vẽ hình chữ nhật 200m x 300m')).toEqual({
      kind: 'DIMENSIONS',
      lengthM: 200,
      widthM: 300,
    })

    expect(parseGeoMeasurement('vẽ hình tròn bán kính 300 mét')).toEqual({
      kind: 'RADIUS',
      radiusM: 300,
    })

    // Hard negative: đường kính 400m -> bán kính 200m (NOT 400m!)
    expect(parseGeoMeasurement('vẽ hình tròn đường kính 400m')).toEqual({
      kind: 'DIAMETER',
      diameterM: 400,
      radiusM: 200,
    })
  })
})

describe('MiMi AI V18 — Geodesic Geometry Precision (< 0.5% Error across 136 cases)', () => {
  const targetAreasM2 = [2_500, 5_000, 10_000, 20_000, 35_000, 50_000, 100_000, 250_000]

  it('generates squares with < 0.5% geodesic area error across all HCMC landmarks (64 cases)', () => {
    let maxErrPct = 0
    for (const c of HCMC_CENTERS) {
      for (const target of targetAreasM2) {
        const geom = generateSquareByArea(c.pos, target)
        const measured = coverageAreaMetrics(geom)?.areaM2 ?? 0
        const errPct = (Math.abs(measured - target) / target) * 100
        expect(errPct).toBeLessThan(0.5)
        maxErrPct = Math.max(maxErrPct, errPct)
        expect(validateGeoGeometry(geom).valid).toBe(true)
      }
    }
    expect(maxErrPct).toBeLessThan(0.5)
  })

  it('generates circles with < 0.5% geodesic area error across all HCMC landmarks (64 cases)', () => {
    for (const c of HCMC_CENTERS) {
      for (const target of targetAreasM2) {
        const { geometry } = generateCircleByArea(c.pos, target)
        const measured = coverageAreaMetrics(geometry)?.areaM2 ?? 0
        const errPct = (Math.abs(measured - target) / target) * 100
        expect(errPct).toBeLessThan(0.5)
        expect(validateGeoGeometry(geometry).valid).toBe(true)
      }
    }
  })

  it('generates rectangles by area and by exact dimensions with < 0.5% error (8 cases)', () => {
    for (const c of HCMC_CENTERS.slice(0, 4)) {
      const byArea = generateRectangleByArea(c.pos, 30_000, 1.5)
      const areaErr = (Math.abs((coverageAreaMetrics(byArea)?.areaM2 ?? 0) - 30_000) / 30_000) * 100
      expect(areaErr).toBeLessThan(0.5)

      const byDim = generateRectangleByDimensions(c.pos, 200, 300)
      const dimErr = (Math.abs((coverageAreaMetrics(byDim)?.areaM2 ?? 0) - 60_000) / 60_000) * 100
      expect(dimErr).toBeLessThan(0.5)
      expect(validateGeoGeometry(byDim).valid).toBe(true)
    }
  })

  it('scales, translates, and rotates polygons accurately without corrupting geometry', () => {
    const { geometry: base } = generateAreaByShape(
      HCMC_CENTERS[0].pos,
      { kind: 'AREA', areaM2: 20_000, unit: 'ha' },
      'POLYGON',
    )
    const center = geometryCentroid(base)!
    const doubled = scaleGeometryAroundCenter(base, center, Math.SQRT2)
    const doubledArea = coverageAreaMetrics(doubled)?.areaM2 ?? 0
    expect(Math.abs(doubledArea - 40_000) / 40_000).toBeLessThan(0.005)

    const moved = translateGeometryMeters(base, 100, 50)
    const movedArea = coverageAreaMetrics(moved)?.areaM2 ?? 0
    expect(Math.abs(movedArea - 20_000) / 20_000).toBeLessThan(0.005)
    expect(moved.coordinates[0][0][0]).toBeGreaterThan(base.coordinates[0][0][0])
    expect(moved.coordinates[0][0][1]).toBeGreaterThan(base.coordinates[0][0][1])

    const rotated = rotateGeometryDegrees(base, center, 45)
    const rotatedArea = coverageAreaMetrics(rotated)?.areaM2 ?? 0
    expect(Math.abs(rotatedArea - 20_000) / 20_000).toBeLessThan(0.005)
  })

  it('rejects polygons outside HCMC service boundary', () => {
    const hanoiCenter: GeoPosition = [105.8542, 21.0285]
    const hanoiPoly = generateSquareByArea(hanoiCenter, 20_000)
    const validation = validateGeoGeometry(hanoiPoly)
    expect(validation.valid).toBe(false)
    expect(validation.insideHcmc).toBe(false)
    expect(validation.errors).toContain('OUTSIDE_HCMC_SERVICE_AREA')
  })
})

describe('MiMi AI V18 — Voice Command Routing & Hard Negatives', () => {
  it('routes map layer, zoom, pan, resize, move, rotate, clear, and draw commands cleanly', () => {
    expect(parseGeoVoiceCommand('Qua bản đồ vệ tinh')).toEqual({ tool: 'set_map_layer', layer: 'satellite' })
    expect(parseGeoVoiceCommand('Chuyển về bản đồ thường')).toEqual({ tool: 'set_map_layer', layer: 'street' })

    // Hard negative: zoom map != resize polygon
    expect(parseGeoVoiceCommand('Zoom gần hơn')).toEqual({ tool: 'zoom_to_location', delta: 2 })
    expect(parseGeoVoiceCommand('Phóng to bản đồ')).toEqual({ tool: 'zoom_to_location', delta: 2 })
    expect(parseGeoVoiceCommand('Thu nhỏ bản đồ lại')).toEqual({ tool: 'zoom_to_location', delta: -2 })

    // Resize polygon
    expect(parseGeoVoiceCommand('Tăng diện tích gấp đôi')).toEqual({ tool: 'resize_area', factor: 2 })
    expect(parseGeoVoiceCommand('Giảm vùng còn một nửa')).toEqual({ tool: 'resize_area', factor: 0.5 })
    expect(parseGeoVoiceCommand('Mở rộng thêm 1 hecta')).toEqual({ tool: 'resize_area', deltaAreaM2: 10_000 })
    expect(parseGeoVoiceCommand('Thu nhỏ vùng còn 2 hecta')).toEqual({ tool: 'resize_area', targetAreaM2: 20_000 })

    // Hard negative: pan map != move polygon
    expect(parseGeoVoiceCommand('Kéo bản đồ sang phải')).toEqual({ tool: 'center_map', panDxPx: 140, panDyPx: 0 })
    expect(parseGeoVoiceCommand('Dịch vùng sang phải 50 mét')).toEqual({ tool: 'move_area', dxM: 50, dyM: 0 })
    expect(parseGeoVoiceCommand('Dịch vùng lên trên 100m')).toEqual({ tool: 'move_area', dxM: 0, dyM: 100 })

    // Rotate & clear
    expect(parseGeoVoiceCommand('Xoay vùng 45 độ')).toEqual({ tool: 'rotate_area', angleDeg: 45 })
    expect(parseGeoVoiceCommand('Xóa vùng vẽ lại')).toEqual({ tool: 'clear_area' })
  })

  it('routes pure draw commands and combined search+draw commands accurately', () => {
    const draw = parseGeoVoiceCommand('Khoanh 2 hecta')
    expect(draw?.tool).toBe('draw_area_by_hectares')
    if (draw?.tool === 'draw_area_by_hectares') {
      expect(draw.measurement).toEqual({ kind: 'AREA', areaM2: 20_000, unit: 'ha' })
    }

    const circle = parseGeoVoiceCommand('Vẽ hình tròn bán kính 300m')
    expect(circle?.tool).toBe('draw_area_by_hectares')
    if (circle?.tool === 'draw_area_by_hectares') {
      expect(circle.shape).toBe('CIRCLE')
      expect(circle.measurement).toEqual({ kind: 'RADIUS', radiusM: 300 })
    }

    const combo = parseGeoVoiceCommand('Tìm Nhà Văn hóa Sinh viên Làng Đại học rồi khoanh tròn 3 hecta')
    expect(combo?.tool).toBe('search_and_draw')
    if (combo?.tool === 'search_and_draw') {
      expect(combo.locationQuery.toLowerCase()).toContain('nhà văn hóa sinh viên')
      expect(combo.shape).toBe('CIRCLE')
      expect(combo.measurement).toEqual({ kind: 'AREA', areaM2: 30_000, unit: 'ha' })
    }
  })
})

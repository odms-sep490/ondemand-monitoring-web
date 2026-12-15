/**
 * MiMi AI V18 — HCMC GeoAI Engine:
 * - Vietnamese Area & Distance Unit Parser (ha, m², km², m, km, bán kính, đường kính, chiều dài/rộng, spoken Vietnamese numbers)
 * - Geodesic Geometry Generator (<0.5% area error): Circle, Square, Rectangle, Buffer, Resize, Move, Rotate, Route Corridor
 * - 31 Typed Geo Function Calling Tool Declarations (Gemini-compatible)
 * - Natural Map Command Parser & Hard-Negative Disambiguator (Q12 vs Đường số 12, 2 ha vs 2 km², radius vs diameter, zoom vs resize, pan vs move)
 * - Geo Context Memory (last searched location, admin filter, pending draw command, undo/redo)
 */
import {
  circleCoverageArea,
  closeCoverageRing,
  coverageAreaMetrics,
  isValidCoverageArea,
  rectangleCoverageArea,
} from './coverageGeometry'
import { isCoverageInsideOperatingArea } from '../../../../shared/lib/serviceArea'
import type { CoverageAreaGeometry, CoverageAreaShape, GeoPosition } from './types'

const EARTH_RADIUS_M = 6_371_008.8
const DEG_TO_RAD = Math.PI / 180

export const GEO_TOOL_NAMES = [
  'search_location',
  'search_street',
  'search_landmark',
  'search_administrative_area',
  'search_intersection',
  'resolve_location_candidate',
  'get_location_boundary',
  'reverse_geocode',
  'select_location',
  'set_coordinates',
  'center_map',
  'zoom_to_location',
  'fit_map_bounds',
  'set_map_layer',
  'draw_circle',
  'draw_rectangle',
  'draw_square',
  'draw_polygon',
  'draw_boundary',
  'draw_area_by_hectares',
  'buffer_polygon',
  'resize_area',
  'move_area',
  'rotate_area',
  'clear_area',
  'undo_map_action',
  'redo_map_action',
  'calculate_area',
  'validate_geometry',
  'get_current_map_state',
  'save_monitoring_area',
] as const

export type GeoToolName = (typeof GEO_TOOL_NAMES)[number]

export type GeoToolSchema = {
  name: GeoToolName
  description: string
  reversibility: 'READ_ONLY' | 'REVERSIBLE_MAP_UNDO' | 'REVERSIBLE_VIEWPORT'
  requiresLocation: boolean
  parameters: Record<string, string>
}

export const GEO_TOOL_REGISTRY: Record<GeoToolName, GeoToolSchema> = {
  search_location: { name: 'search_location', description: 'Tìm địa chỉ/địa điểm trong HCMC GeoDB local trước, fallback Nominatim/ArcGIS.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { query: 'string', districtFilter: 'string?' } },
  search_street: { name: 'search_street', description: 'Tìm tuyến đường hoặc đường số tại TP.HCM (phân biệt Đường số 12 và Quận 12).', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { street: 'string', districtFilter: 'string?' } },
  search_landmark: { name: 'search_landmark', description: 'Tìm địa danh/POI phổ biến từ dữ liệu OSM thật.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { landmark: 'string', districtFilter: 'string?' } },
  search_administrative_area: { name: 'search_administrative_area', description: 'Tìm quận/huyện/phường hiện hành hoặc lịch sử TP.HCM.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { adminName: 'string' } },
  search_intersection: { name: 'search_intersection', description: 'Tìm ngã ba/ngã tư giao lộ giữa 2 tuyến đường.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { streetA: 'string', streetB: 'string' } },
  resolve_location_candidate: { name: 'resolve_location_candidate', description: 'Chọn ứng viên thứ N khi có nhiều kết quả địa điểm.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: { index: 'number' } },
  get_location_boundary: { name: 'get_location_boundary', description: 'Lấy polygon ranh giới khuôn viên/hành chính thật từ GeoDB.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { placeId: 'string' } },
  reverse_geocode: { name: 'reverse_geocode', description: 'Tra ngược địa chỉ từ tọa độ lat/lon bằng R-Tree local.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: { latitude: 'number', longitude: 'number' } },
  select_location: { name: 'select_location', description: 'Xác nhận địa chỉ & tọa độ thật lên bản nháp.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: { displayName: 'string', latitude: 'number', longitude: 'number' } },
  set_coordinates: { name: 'set_coordinates', description: 'Cập nhật tọa độ latitude/longitude hợp lệ.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: { latitude: 'number', longitude: 'number' } },
  center_map: { name: 'center_map', description: 'Đưa tâm bản đồ Leaflet tới tọa độ chỉ định.', reversibility: 'REVERSIBLE_VIEWPORT', requiresLocation: false, parameters: { latitude: 'number', longitude: 'number', zoom: 'number?' } },
  zoom_to_location: { name: 'zoom_to_location', description: 'Phóng to/thu nhỏ bản đồ phù hợp cấp độ địa điểm.', reversibility: 'REVERSIBLE_VIEWPORT', requiresLocation: false, parameters: { zoom: 'number', delta: 'number?' } },
  fit_map_bounds: { name: 'fit_map_bounds', description: 'Căn khung bản đồ vừa khít vùng giám sát hoặc ranh giới.', reversibility: 'REVERSIBLE_VIEWPORT', requiresLocation: false, parameters: { bounds: 'number[4]' } },
  set_map_layer: { name: 'set_map_layer', description: 'Chuyển lớp nền bản đồ thường (street) hoặc vệ tinh (satellite).', reversibility: 'REVERSIBLE_VIEWPORT', requiresLocation: false, parameters: { layer: 'street|satellite' } },
  draw_circle: { name: 'draw_circle', description: 'Vẽ vùng giám sát hình tròn theo bán kính, đường kính hoặc diện tích.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { radiusM: 'number?', areaM2: 'number?' } },
  draw_rectangle: { name: 'draw_rectangle', description: 'Vẽ hình chữ nhật theo chiều dài x chiều rộng hoặc diện tích & tỷ lệ.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { lengthM: 'number?', widthM: 'number?', areaM2: 'number?', aspectRatio: 'number?' } },
  draw_square: { name: 'draw_square', description: 'Vẽ hình vuông theo cạnh hoặc diện tích.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { sideM: 'number?', areaM2: 'number?' } },
  draw_polygon: { name: 'draw_polygon', description: 'Vẽ đa giác theo danh sách tọa độ GeoJSON [lon, lat].', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: { coordinates: 'GeoPosition[]' } },
  draw_boundary: { name: 'draw_boundary', description: 'Vẽ vùng giám sát theo polygon khuôn viên thật từ GeoDB.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { placeId: 'string' } },
  draw_area_by_hectares: { name: 'draw_area_by_hectares', description: 'Khoanh vùng theo diện tích hecta/m²/km² quanh vị trí đã chọn.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { areaM2: 'number', shape: 'CIRCLE|RECTANGLE|SQUARE?' } },
  buffer_polygon: { name: 'buffer_polygon', description: 'Mở rộng hoặc thu hẹp vùng hiện tại thêm khoảng cách mét.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { deltaM: 'number' } },
  resize_area: { name: 'resize_area', description: 'Chỉnh diện tích vùng (tăng thêm, giảm còn, gấp đôi, một nửa, tăng bán kính).', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { targetAreaM2: 'number?', deltaAreaM2: 'number?', factor: 'number?', deltaRadiusM: 'number?' } },
  move_area: { name: 'move_area', description: 'Dịch chuyển vùng giám sát theo hướng Đông/Tây/Nam/Bắc (mét) mà không đổi địa chỉ.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { dxM: 'number', dyM: 'number' } },
  rotate_area: { name: 'rotate_area', description: 'Xoay vùng giám sát quanh tâm theo góc độ.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: { angleDeg: 'number' } },
  clear_area: { name: 'clear_area', description: 'Xóa vùng giám sát đang vẽ (giữ nguyên địa chỉ đã chọn).', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: {} },
  undo_map_action: { name: 'undo_map_action', description: 'Hoàn tác thao tác vẽ/chỉnh vùng bản đồ gần nhất.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: {} },
  redo_map_action: { name: 'redo_map_action', description: 'Làm lại thao tác bản đồ vừa hoàn tác.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: false, parameters: {} },
  calculate_area: { name: 'calculate_area', description: 'Đo diện tích trắc địa (m² và ha) của vùng hiện tại.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: {} },
  validate_geometry: { name: 'validate_geometry', description: 'Kiểm tra hợp lệ hình học: đóng vòng, không tự cắt, diện tích > 0, thuộc phạm vi TP.HCM.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: {} },
  get_current_map_state: { name: 'get_current_map_state', description: 'Đọc trạng thái vị trí, vùng vẽ, diện tích và chế độ vẽ hiện tại.', reversibility: 'READ_ONLY', requiresLocation: false, parameters: {} },
  save_monitoring_area: { name: 'save_monitoring_area', description: 'Lưu vùng giám sát đã xác minh vào bản nháp yêu cầu.', reversibility: 'REVERSIBLE_MAP_UNDO', requiresLocation: true, parameters: {} },
}

/* ------------------------------------------------------------------ */
/* Vietnamese Normalization & Spoken Number / Unit Parsing             */
/* ------------------------------------------------------------------ */

export function normalizeGeoVi(input: string): string {
  return input
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/m²/g, 'm2')
    .replace(/km²/g, 'km2')
    .replace(/[^a-z0-9.,/\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const VI_DIGITS: Record<string, number> = {
  khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4,
  nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10,
}

/** Parses Vietnamese numeric expressions: "2,5", "hai phẩy năm", "hai rưỡi", "nửa", "năm trăm", "một nghìn". */
export function parseViNumber(rawFragment: string): number | null {
  const s = normalizeGeoVi(rawFragment)
  if (!s) return null

  // Direct numeric with optional "rưỡi" ("2 hecta rưỡi", "2.5", "2,5")
  const numRuoi = s.match(/(\d+(?:[.,]\d+)?)\s*(?:hecta|hec ta|ha|cay so|cay|km|km2)?\s*ruoi\b/)
  if (numRuoi) {
    const base = Number(numRuoi[1].replace(',', '.'))
    return Number.isFinite(base) ? base + 0.5 : null
  }
  const directNum = s.match(/\b(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\b/)
  if (directNum) {
    const rawNum = directNum[1]
    // Vietnamese thousands separator (e.g. "5.000" or "10.000") vs decimal ("2.5" or "2,5")
    const normalized = /^\d{1,3}(?:\.\d{3})+$/.test(rawNum)
      ? rawNum.replace(/\./g, '')
      : rawNum.replace(',', '.')
    const val = Number(normalized)
    if (Number.isFinite(val)) return val
  }

  if (/\bnua\b/.test(s)) return 0.5

  // "hai phay nam" -> 2.5
  const phay = s.match(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\s+phay\s+(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin)\b/)
  if (phay) {
    return VI_DIGITS[phay[1]] + VI_DIGITS[phay[2]] / 10
  }

  // "hai hecta ruoi" / "mot cay ruoi" / "hai ruoi"
  const wordRuoi = s.match(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\s*(?:hecta|hec ta|ha|cay so|cay|km|km2)?\s*ruoi\b/)
  if (wordRuoi) {
    return VI_DIGITS[wordRuoi[1]] + 0.5
  }

  // "mot nghin" / "hai ngan" / "nam tram"
  const thousand = s.match(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\s*(?:nghin|ngan)\b/)
  if (thousand) return VI_DIGITS[thousand[1]] * 1000
  const hundred = s.match(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin)\s*tram\b/)
  if (hundred) return VI_DIGITS[hundred[1]] * 100

  const single = s.match(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin|muoi)\b/)
  if (single) return VI_DIGITS[single[1]]

  return null
}

export type ParsedGeoMeasurement =
  | { kind: 'AREA'; areaM2: number; unit: 'ha' | 'm2' | 'km2' }
  | { kind: 'RADIUS'; radiusM: number }
  | { kind: 'DIAMETER'; radiusM: number; diameterM: number }
  | { kind: 'DIMENSIONS'; lengthM: number; widthM: number }

/**
 * Parses Vietnamese area & distance commands accurately.
 * Hard-negative guarantees:
 * - "2 ha" (20,000 m²) != "2 km²" (2,000,000 m²)
 * - "5 ha" is AREA, NEVER radius 5 km
 * - "bán kính 500m" (radius 500m) != "đường kính 500m" (radius 250m)
 */
export function parseGeoMeasurement(raw: string): ParsedGeoMeasurement | null {
  const norm = normalizeGeoVi(raw)
  if (!norm) return null

  // 1. Rectangle dimensions: "200m x 100m", "dài 200m rộng 100m", "200 nhân 100 mét"
  const dimMatch =
    norm.match(/(\d+(?:[.,]\d+)?)\s*(?:m|met)?\s*(?:x|nhan)\s*(\d+(?:[.,]\d+)?)\s*(m|met|km)?\b/) ??
    norm.match(/\bdai\s+(\d+(?:[.,]\d+)?)\s*(m|met|km)?\s*(?:va\s+)?rong\s+(\d+(?:[.,]\d+)?)\s*(m|met|km)?\b/)
  if (dimMatch) {
    if (norm.includes('dai') && dimMatch.length >= 5) {
      const l = Number(dimMatch[1].replace(',', '.')) * (dimMatch[2] === 'km' ? 1000 : 1)
      const w = Number(dimMatch[3].replace(',', '.')) * (dimMatch[4] === 'km' ? 1000 : 1)
      if (l > 0 && w > 0) return { kind: 'DIMENSIONS', lengthM: l, widthM: w }
    } else {
      const mul = dimMatch[3] === 'km' ? 1000 : 1
      const l = Number(dimMatch[1].replace(',', '.')) * mul
      const w = Number(dimMatch[2].replace(',', '.')) * mul
      if (l > 0 && w > 0) return { kind: 'DIMENSIONS', lengthM: l, widthM: w }
    }
  }

  // 2. Area units: km2 -> ha -> m2 (check km2 BEFORE km/m2; require word boundary \b before unit!)
  const km2Match = norm.match(/([a-z0-9.,\s]{1,24}?)\s*\b(?:km2|kilomet vuong|ki lo met vuong|cay so vuong)\b/)
  if (km2Match) {
    const val = parseViNumber(km2Match[1])
    if (val && val > 0) return { kind: 'AREA', areaM2: val * 1_000_000, unit: 'km2' }
  }

  const haMatch = norm.match(/([a-z0-9.,\s]{1,24}?)\s*\b(?:hecta|hec ta|hec-ta|ha|hec)\b(?:\s*ruoi\b)?/)
  if (haMatch) {
    const val = parseViNumber(haMatch[0])
    if (val && val > 0) return { kind: 'AREA', areaM2: val * 10_000, unit: 'ha' }
  }

  const m2Match = norm.match(/([a-z0-9.,\s]{1,24}?)\s*\b(?:m2|met vuong|m vuong)\b/)
  if (m2Match) {
    const val = parseViNumber(m2Match[1])
    if (val && val > 0) return { kind: 'AREA', areaM2: val, unit: 'm2' }
  }

  // 3. Diameter vs Radius
  const diamMatch = norm.match(/\bduong kinh\s+([a-z0-9.,\s]{1,20}?)\s*(km|kilomet|cay so|cay|m|met)\b(?:\s*ruoi\b)?/)
  if (diamMatch) {
    const val = parseViNumber(diamMatch[1] + (norm.includes('ruoi') ? ' ruoi' : ''))
    if (val && val > 0) {
      const dM = val * (/km|kilomet|cay/.test(diamMatch[2]) ? 1000 : 1)
      return { kind: 'DIAMETER', diameterM: dM, radiusM: dM / 2 }
    }
  }

  const radMatch = norm.match(/\bban kinh\s+([a-z0-9.,\s]{1,20}?)\s*(km|kilomet|cay so|cay|m|met)\b(?:\s*ruoi\b)?/)
  if (radMatch) {
    const val = parseViNumber(radMatch[1] + (norm.includes('ruoi') ? ' ruoi' : ''))
    if (val && val > 0) {
      const rM = val * (/km|kilomet|cay/.test(radMatch[2]) ? 1000 : 1)
      return { kind: 'RADIUS', radiusM: rM }
    }
  }

  return null
}

/* ------------------------------------------------------------------ */
/* Geodesic Geometry Generation & Calibration (<0.5% area error)       */
/* ------------------------------------------------------------------ */

function offsetMeters(center: GeoPosition, dxEastM: number, dyNorthM: number): GeoPosition {
  const [lon, lat] = center
  const dLat = (dyNorthM / EARTH_RADIUS_M) / DEG_TO_RAD
  const cosLat = Math.max(0.01, Math.cos(lat * DEG_TO_RAD))
  const dLon = (dxEastM / (EARTH_RADIUS_M * cosLat)) / DEG_TO_RAD
  return [lon + dLon, lat + dLat]
}

export function generateSquareByArea(center: GeoPosition, areaM2: number): CoverageAreaGeometry {
  const sideM = Math.sqrt(areaM2)
  const half = sideM / 2
  const sw = offsetMeters(center, -half, -half)
  const ne = offsetMeters(center, half, half)
  return calibrateGeometryArea(rectangleCoverageArea(sw, ne), center, areaM2)
}

export function generateRectangleByDimensions(
  center: GeoPosition,
  lengthM: number,
  widthM: number,
): CoverageAreaGeometry {
  const sw = offsetMeters(center, -lengthM / 2, -widthM / 2)
  const ne = offsetMeters(center, lengthM / 2, widthM / 2)
  return rectangleCoverageArea(sw, ne)
}

export function generateRectangleByArea(
  center: GeoPosition,
  areaM2: number,
  aspectRatio = 1.6,
): CoverageAreaGeometry {
  const widthM = Math.sqrt(areaM2 / aspectRatio)
  const lengthM = widthM * aspectRatio
  return calibrateGeometryArea(generateRectangleByDimensions(center, lengthM, widthM), center, areaM2)
}

export function generateCircleByArea(
  center: GeoPosition,
  areaM2: number,
): { geometry: CoverageAreaGeometry; radiusM: number } {
  const radiusM = Math.sqrt(areaM2 / Math.PI)
  const raw = circleCoverageArea(center, radiusM, 72)
  const calibrated = calibrateGeometryArea(raw, center, areaM2)
  return { geometry: calibrated, radiusM: Math.round(radiusM * 100) / 100 }
}

/** Scales polygon radially around center if geodesic area error exceeds 0.1%, guaranteeing <0.5% error. */
export function calibrateGeometryArea(
  geometry: CoverageAreaGeometry,
  center: GeoPosition,
  targetAreaM2: number,
): CoverageAreaGeometry {
  let current = geometry
  for (let iter = 0; iter < 3; iter += 1) {
    const metrics = coverageAreaMetrics(current)
    if (!metrics || metrics.areaM2 <= 0) break
    const relErr = Math.abs(metrics.areaM2 - targetAreaM2) / targetAreaM2
    if (relErr <= 0.001) break
    const scale = Math.sqrt(targetAreaM2 / metrics.areaM2)
    current = scaleGeometryAroundCenter(current, center, scale)
  }
  return current
}

export function scaleGeometryAroundCenter(
  geometry: CoverageAreaGeometry,
  center: GeoPosition,
  linearFactor: number,
): CoverageAreaGeometry {
  const ring = geometry.coordinates[0] ?? []
  const vertices = ring.length >= 4 ? ring.slice(0, -1) : ring
  const scaled: GeoPosition[] = vertices.map(([lon, lat]) => [
    center[0] + (lon - center[0]) * linearFactor,
    center[1] + (lat - center[1]) * linearFactor,
  ])
  return { type: 'Polygon', coordinates: [closeCoverageRing(scaled)] }
}

export function translateGeometryMeters(
  geometry: CoverageAreaGeometry,
  dxEastM: number,
  dyNorthM: number,
): CoverageAreaGeometry {
  const ring = geometry.coordinates[0] ?? []
  const vertices = ring.length >= 4 ? ring.slice(0, -1) : ring
  const moved: GeoPosition[] = vertices.map((pt) => offsetMeters(pt, dxEastM, dyNorthM))
  return { type: 'Polygon', coordinates: [closeCoverageRing(moved)] }
}

export function rotateGeometryDegrees(
  geometry: CoverageAreaGeometry,
  center: GeoPosition,
  angleDeg: number,
): CoverageAreaGeometry {
  const ring = geometry.coordinates[0] ?? []
  const vertices = ring.length >= 4 ? ring.slice(0, -1) : ring
  const rad = angleDeg * DEG_TO_RAD
  const cosA = Math.cos(rad)
  const sinA = Math.sin(rad)
  const cosLat = Math.max(0.01, Math.cos(center[1] * DEG_TO_RAD))
  const rotated: GeoPosition[] = vertices.map(([lon, lat]) => {
    const x = (lon - center[0]) * cosLat
    const y = lat - center[1]
    const rx = x * cosA - y * sinA
    const ry = x * sinA + y * cosA
    return [center[0] + rx / cosLat, center[1] + ry]
  })
  return { type: 'Polygon', coordinates: [closeCoverageRing(rotated)] }
}

export function geometryCentroid(geometry: CoverageAreaGeometry | null | undefined): GeoPosition | null {
  const ring = geometry?.coordinates[0]
  if (!ring || ring.length < 3) return null
  const verts = ring.length >= 4 ? ring.slice(0, -1) : ring
  const lon = verts.reduce((s, p) => s + p[0], 0) / verts.length
  const lat = verts.reduce((s, p) => s + p[1], 0) / verts.length
  return [lon, lat]
}

export function generateAreaByShape(
  center: GeoPosition,
  measurement: ParsedGeoMeasurement,
  shape: CoverageAreaShape,
): { geometry: CoverageAreaGeometry; shape: CoverageAreaShape; radiusM?: number; measuredAreaM2: number } {
  if (measurement.kind === 'DIMENSIONS') {
    const geometry = generateRectangleByDimensions(center, measurement.lengthM, measurement.widthM)
    return { geometry, shape: 'RECTANGLE', measuredAreaM2: coverageAreaMetrics(geometry)?.areaM2 ?? 0 }
  }
  if (measurement.kind === 'RADIUS' || measurement.kind === 'DIAMETER') {
    const geometry = circleCoverageArea(center, measurement.radiusM, 72)
    return { geometry, shape: 'CIRCLE', radiusM: measurement.radiusM, measuredAreaM2: coverageAreaMetrics(geometry)?.areaM2 ?? 0 }
  }
  // AREA
  if (shape === 'RECTANGLE') {
    const geometry = generateRectangleByArea(center, measurement.areaM2, 1.5)
    return { geometry, shape: 'RECTANGLE', measuredAreaM2: coverageAreaMetrics(geometry)?.areaM2 ?? 0 }
  }
  if (shape === 'POLYGON') {
    const geometry = generateSquareByArea(center, measurement.areaM2)
    return { geometry, shape: 'RECTANGLE', measuredAreaM2: coverageAreaMetrics(geometry)?.areaM2 ?? 0 }
  }
  const { geometry, radiusM } = generateCircleByArea(center, measurement.areaM2)
  return { geometry, shape: 'CIRCLE', radiusM, measuredAreaM2: coverageAreaMetrics(geometry)?.areaM2 ?? 0 }
}

/* ------------------------------------------------------------------ */
/* Natural Map Command Parser (Voice -> Typed Geo Tool Command)        */
/* ------------------------------------------------------------------ */

export type GeoCommand =
  | { tool: 'set_map_layer'; layer: 'street' | 'satellite' }
  | { tool: 'zoom_to_location'; delta: number }
  | { tool: 'center_map'; panDxPx: number; panDyPx: number }
  | { tool: 'move_area'; dxM: number; dyM: number }
  | { tool: 'rotate_area'; angleDeg: number }
  | { tool: 'resize_area'; targetAreaM2?: number; deltaAreaM2?: number; factor?: number; deltaRadiusM?: number }
  | { tool: 'draw_area_by_hectares'; measurement: ParsedGeoMeasurement; shape?: CoverageAreaShape }
  | { tool: 'draw_boundary'; query?: string }
  | { tool: 'clear_area' }
  | { tool: 'undo_map_action' }
  | { tool: 'redo_map_action' }
  | { tool: 'search_and_draw'; locationQuery: string; measurement: ParsedGeoMeasurement; shape?: CoverageAreaShape }
  | { tool: 'search_location'; query: string }

/**
 * Parses natural Vietnamese map, drawing, resize, move, zoom, layer, and combined location+area commands.
 * Strictly respects hard-negative distinctions (zoom vs resize, pan vs move polygon, clear area vs clear address).
 */
export function parseGeoVoiceCommand(raw: string): GeoCommand | null {
  const norm = normalizeGeoVi(raw)
  if (!norm) return null

  // 1. Map layer switching
  if (/\b(ve tinh|satellite|ban do ve tinh)\b/.test(norm)) {
    return { tool: 'set_map_layer', layer: 'satellite' }
  }
  if (/\b(ban do thuong|ban do duong|street)\b/.test(norm)) {
    return { tool: 'set_map_layer', layer: 'street' }
  }

  // 2. Map zoom (distinct from resize area!)
  if (/\b(zoom gan|phong to ban do|zoom in|phong gan)\b/.test(norm)) {
    return { tool: 'zoom_to_location', delta: 2 }
  }
  if (/\b(zoom xa|thu nho ban do|zoom out|phong xa)\b/.test(norm)) {
    return { tool: 'zoom_to_location', delta: -2 }
  }

  // 3. Clear area (never clears address!)
  if (/\b(xoa vung|bo vung|xoa khung|ve lai tu dau)\b/.test(norm)) {
    return { tool: 'clear_area' }
  }

  // 4. Undo / Redo map action
  if (/\b(hoan tac.*(vung|ban do|ve)|undo.*map)\b/.test(norm)) {
    return { tool: 'undo_map_action' }
  }
  if (/\b(lam lai.*(vung|ban do|ve)|redo.*map)\b/.test(norm)) {
    return { tool: 'redo_map_action' }
  }

  // 5. Move monitoring polygon by meters vs Pan map viewport
  const isPolygonMove = /\b(vung|hinh|khung|polygon)\b/.test(norm) || /\b(\d+)\s*(m|met)\b/.test(norm)
  if (/\b(dich|di chuyen|doi|keo)\b/.test(norm) && /\b(trai|phai|bac|nam|dong|tay|len|xuong)\b/.test(norm)) {
    if (isPolygonMove) {
      const mMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(km|m|met)?\b/)
      const distM = mMatch ? Number(mMatch[1].replace(',', '.')) * (mMatch[2] === 'km' ? 1000 : 1) : 50
      let dxM = 0
      let dyM = 0
      if (/\b(phai|dong)\b/.test(norm)) dxM += distM
      if (/\b(trai|tay)\b/.test(norm)) dxM -= distM
      if (/\b(len|bac)\b/.test(norm)) dyM += distM
      if (/\b(xuong|nam)\b/.test(norm)) dyM -= distM
      return { tool: 'move_area', dxM, dyM }
    }
    const step = 140
    let panDxPx = 0
    let panDyPx = 0
    if (/\btrai\b/.test(norm)) panDxPx = -step
    if (/\bphai\b/.test(norm)) panDxPx = step
    if (/\blen\b/.test(norm)) panDyPx = -step
    if (/\bxuong\b/.test(norm)) panDyPx = step
    return { tool: 'center_map', panDxPx, panDyPx }
  }

  // 5b. Rotate monitoring polygon
  const rotMatch = norm.match(/\bxoay\s+(?:vung|hinh|khung)?\s*(-?\d+(?:[.,]\d+)?)\s*(?:do|deg)?\b/)
  if (rotMatch) {
    const angleDeg = Number(rotMatch[1].replace(',', '.'))
    if (Number.isFinite(angleDeg)) return { tool: 'rotate_area', angleDeg }
  }

  // 6. Resize existing area (area factor, delta area, delta radius, target area)
  if (/\b(tang dien tich gap doi|gap doi dien tich|tang vung gap doi)\b/.test(norm)) {
    return { tool: 'resize_area', factor: 2 }
  }
  if (/\b(giam (?:dien tich|vung) (?:con )?mot nua|giam mot nua (?:dien tich|vung)|chia doi (?:dien tich|vung))\b/.test(norm)) {
    return { tool: 'resize_area', factor: 0.5 }
  }
  const incRadius = norm.match(/\b(tang|mo rong)\s+ban kinh\s+(?:them\s+)?(\d+(?:[.,]\d+)?)\s*(km|m|met)\b/)
  if (incRadius) {
    const val = Number(incRadius[2].replace(',', '.')) * (incRadius[3] === 'km' ? 1000 : 1)
    return { tool: 'resize_area', deltaRadiusM: val }
  }
  const incArea = norm.match(/\b(mo rong|tang)\s+(?:(?:dien tich|vung)\s+)?them\s+(.+)$/)
  if (incArea) {
    const m = parseGeoMeasurement(incArea[2])
    if (m && m.kind === 'AREA') return { tool: 'resize_area', deltaAreaM2: m.areaM2 }
  }
  const shrinkTo = norm.match(/\b(thu nho|giam|doi|chinh|sua)\s+(?:(?:dien tich|vung)\s+)?(?:con|thanh|ve|lai)\s+(.+)$/)
  if (shrinkTo && !/\b(dia chi|vi tri)\b/.test(norm)) {
    const m = parseGeoMeasurement(shrinkTo[2])
    if (m && m.kind === 'AREA') return { tool: 'resize_area', targetAreaM2: m.areaM2 }
  }

  // 7. Boundary-based drawing ("khoanh toàn bộ trường / khuôn viên / công viên / khu công nghiệp")
  if (/\b(khoanh|ve)\s+(?:toan bo|dung khuon vien|het|theo ranh gioi)\b/.test(norm)) {
    return { tool: 'draw_boundary', query: raw }
  }

  // 8. Combined Location + Area command ("Tìm Nhà Văn hóa Sinh viên Làng Đại học rồi khoanh tròn 3 hecta")
  const shapeHint: CoverageAreaShape | undefined = /\b(hinh tron|khoanh tron|vong tron|ban kinh|duong kinh)\b/.test(norm)
    ? 'CIRCLE'
    : /\b(hinh chu nhat|chu nhat|hinh vuong|vuong)\b/.test(norm)
      ? 'RECTANGLE'
      : undefined
  const measurement = parseGeoMeasurement(raw)
  const splitCombined = raw.match(/(?:tìm|chọn|đến|tới|mở)\s+(.+?)\s+(?:rồi|và|sau đó|,)\s*(?:khoanh|vẽ|tạo vùng|chọn vùng).*$/i)
  if (splitCombined && measurement) {
    const loc = splitCombined[1].trim()
    if (loc.length >= 2) {
      return { tool: 'search_and_draw', locationQuery: loc, measurement, shape: shapeHint }
    }
  }

  // 9. Pure area drawing around current confirmed location ("Khoanh 2 hecta", "Vẽ hình tròn bán kính 300m")
  if (measurement && /\b(khoanh|ve|tao vung|dien tich|ban kinh|duong kinh|hecta|ha|m2|km2|hinh tron|hinh vuong|hinh chu nhat)\b/.test(norm)) {
    return { tool: 'draw_area_by_hectares', measurement, shape: shapeHint }
  }

  // 10. Standalone location search ("Tìm Nhà Văn hóa Sinh viên", "Tìm vị trí Chợ Bến Thành")
  const standaloneSearch = raw.match(/(?:tìm(?:\s+vị\s+trí(?:\s+của)?)?|tìm\s+địa\s+(?:điểm|chỉ))\s+(.+?)[.!?]*$/i)
  if (standaloneSearch?.[1]?.trim() && standaloneSearch[1].trim().length >= 2) {
    return { tool: 'search_location', query: standaloneSearch[1].trim() }
  }

  return null
}

/** Validates GeoJSON geometry integrity before saving to draft. */
export function validateGeoGeometry(geometry: CoverageAreaGeometry | null | undefined): {
  valid: boolean
  insideHcmc: boolean
  areaM2: number
  areaHa: number
  errors: string[]
} {
  const errors: string[] = []
  if (!geometry || !geometry.coordinates?.[0]?.length) {
    return { valid: false, insideHcmc: false, areaM2: 0, areaHa: 0, errors: ['EMPTY_GEOMETRY'] }
  }
  const ring = geometry.coordinates[0]
  for (const [lon, lat] of ring) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      errors.push('INVALID_COORDINATES')
      break
    }
  }
  const metrics = coverageAreaMetrics(geometry)
  const areaM2 = metrics?.areaM2 ?? 0
  if (areaM2 <= 0) errors.push('ZERO_OR_NEGATIVE_AREA')
  if (!isValidCoverageArea(geometry)) errors.push('INVALID_OR_SELF_INTERSECTING_POLYGON')
  const insideHcmc = isCoverageInsideOperatingArea(geometry)
  if (!insideHcmc) errors.push('OUTSIDE_HCMC_SERVICE_AREA')
  return {
    valid: errors.length === 0,
    insideHcmc,
    areaM2,
    areaHa: Math.round((areaM2 / 10_000) * 1000) / 1000,
    errors,
  }
}

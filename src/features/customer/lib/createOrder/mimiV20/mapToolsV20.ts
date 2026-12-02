/**
 * MIMI AI V20 — Typed Map & Geometry Tools.
 *
 * Uses real geodesic calculations from `coverageGeometry.ts` and real service-area
 * validation from `serviceArea.ts`. Never reports success unless the resulting
 * geometry actually passes `evaluateMapGeometryV20`.
 */

import type { CoverageAreaGeometry, CoverageAreaShape, FormState, GeoPosition } from '../types'
import { circleCoverageArea, closeCoverageRing, coverageAreaMetrics, rectangleCoverageArea } from '../coverageGeometry'
import { evaluateMapGeometryV20, type MapGeometrySnapshotV20 } from './workflowRegistryV20'

const DEG_LAT_PER_M = 1 / 111_320

export type MapToolNameV20 =
  | 'get_map_state'
  | 'search_location'
  | 'select_location'
  | 'set_coordinates'
  | 'center_map'
  | 'zoom_to_location'
  | 'select_geometry_type'
  | 'draw_circle'
  | 'draw_rectangle'
  | 'draw_polygon'
  | 'update_geometry'
  | 'calculate_area'
  | 'validate_geometry'
  | 'clear_geometry'
  | 'undo_geometry'
  | 'redo_geometry'

export interface MapGeometryHistoryState {
  undoStack: Array<{ shape: CoverageAreaShape; geometry: CoverageAreaGeometry | null; center: GeoPosition | null; radiusM: number }>
  redoStack: Array<{ shape: CoverageAreaShape; geometry: CoverageAreaGeometry | null; center: GeoPosition | null; radiusM: number }>
}

export function createMapHistory(): MapGeometryHistoryState {
  return { undoStack: [], redoStack: [] }
}

export interface MapToolResultV20 {
  ok: boolean
  tool: MapToolNameV20
  nextForm: FormState
  mapState: MapGeometrySnapshotV20
  requiresConfirmation?: boolean
  confirmationReason?: string
  message: string
  data?: Record<string, unknown>
}

/** Exact radius (meters) for a circle of area `hectares` ha: r = sqrt(A / pi). */
export function radiusMetersFromHectares(hectares: number): number {
  const areaM2 = Math.max(100, hectares * 10_000)
  return Math.sqrt(areaM2 / Math.PI)
}

/** Builds a rectangle GeoJSON polygon centered at `[lon, lat]` with given widthM x heightM. */
export function buildCenteredRectangle(center: GeoPosition, widthM: number, heightM: number): CoverageAreaGeometry {
  const [lon, lat] = center
  const halfLat = (heightM / 2) * DEG_LAT_PER_M
  const metersPerDegLon = 111_320 * Math.max(0.1, Math.cos((lat * Math.PI) / 180))
  const halfLon = (widthM / 2) / metersPerDegLon
  return rectangleCoverageArea([lon - halfLon, lat - halfLat], [lon + halfLon, lat + halfLat])
}

function resolveCenter(form: FormState): GeoPosition | null {
  if (form.coverageAreaCenter) return form.coverageAreaCenter
  const lat = Number(form.latitude)
  const lon = Number(form.longitude)
  if (form.latitude.trim() && form.longitude.trim() && Number.isFinite(lat) && Number.isFinite(lon)) {
    return [lon, lat]
  }
  return null
}

function pushUndo(history: MapGeometryHistoryState, form: FormState) {
  history.undoStack.push({
    shape: form.coverageAreaShape,
    geometry: form.coverageArea,
    center: form.coverageAreaCenter,
    radiusM: form.radiusM,
  })
  if (history.undoStack.length > 20) history.undoStack.shift()
  history.redoStack = []
}

export function executeMapToolV20(
  tool: MapToolNameV20,
  args: Record<string, unknown>,
  form: FormState,
  history: MapGeometryHistoryState = createMapHistory(),
): MapToolResultV20 {
  let nextForm: FormState = { ...form }

  switch (tool) {
    case 'get_map_state': {
      const mapState = evaluateMapGeometryV20(form)
      return {
        ok: true,
        tool,
        nextForm,
        mapState,
        message: mapState.valid ? `Vùng giám sát hợp lệ (${mapState.areaHa} ha).` : 'Chưa có vùng giám sát hợp lệ.',
        data: { address: form.address, locationStatus: form.locationStatus, mapState },
      }
    }

    case 'search_location': {
      const query = String(args.query ?? '').trim()
      if (!query) {
        return { ok: false, tool, nextForm, mapState: evaluateMapGeometryV20(form), message: 'Chưa có từ khóa địa điểm.' }
      }
      return {
        ok: true,
        tool,
        nextForm,
        mapState: evaluateMapGeometryV20(form),
        message: `Đang tìm vị trí "${query}" trên bản đồ.`,
        data: { query },
      }
    }

    case 'select_location':
    case 'set_coordinates': {
      const address = typeof args.address === 'string' ? args.address.trim() : form.address
      const lat = Number(args.latitude)
      const lon = Number(args.longitude)
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Tọa độ vị trí không hợp lệ.',
        }
      }
      nextForm = {
        ...form,
        address: address || form.address,
        normalizedAddress: address || form.normalizedAddress,
        latitude: String(lat),
        longitude: String(lon),
        locationStatus: 'confirmed',
        locationSource: 'search',
        locationConfirmedAt: new Date().toISOString(),
        coverageAreaCenter: [lon, lat],
      }
      return {
        ok: true,
        tool,
        nextForm,
        mapState: evaluateMapGeometryV20(nextForm),
        message: `Đã xác nhận vị trí ${nextForm.address || `${lat}, ${lon}`}.`,
      }
    }

    case 'center_map':
    case 'zoom_to_location': {
      const center = resolveCenter(form)
      return {
        ok: Boolean(center),
        tool,
        nextForm,
        mapState: evaluateMapGeometryV20(form),
        message: center ? 'Đã căn giữa bản đồ tại vị trí đã chọn.' : 'Chưa có tọa độ để căn giữa bản đồ.',
        data: center ? { center, zoom: Number(args.zoom ?? 16) } : undefined,
      }
    }

    case 'select_geometry_type': {
      const shape = String(args.shape ?? '').toUpperCase() as CoverageAreaShape
      if (!['CIRCLE', 'RECTANGLE', 'POLYGON', 'FREEHAND'].includes(shape)) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Loại hình khoanh vùng không hợp lệ.',
        }
      }
      pushUndo(history, form)
      nextForm = {
        ...form,
        coverageAreaShape: shape,
        // Changing shape clears mismatched old geometry until params/drawing complete
        coverageArea: form.coverageAreaShape === shape ? form.coverageArea : null,
      }
      return {
        ok: true,
        tool,
        nextForm,
        mapState: evaluateMapGeometryV20(nextForm),
        message: `Đã chuyển công cụ khoanh vùng sang ${shape}.`,
      }
    }

    case 'draw_circle': {
      const center = resolveCenter(form)
      if (!center) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Cần xác định vị trí trên bản đồ trước khi khoanh hình tròn.',
        }
      }
      const hectares = typeof args.hectares === 'number' && args.hectares > 0 ? args.hectares : undefined
      const explicitRadius = typeof args.radiusM === 'number' && args.radiusM > 0 ? args.radiusM : undefined
      if (!hectares && !explicitRadius) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Cần biết diện tích (hecta) hoặc bán kính (mét) để khoanh hình tròn.',
        }
      }
      // Anomaly / STT guard (e.g., "2 ha" misheard as "20 ha" -> ask confirmation unless confirmed)
      if (hectares && hectares >= 15 && !args.confirmed) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          requiresConfirmation: true,
          confirmationReason: 'ANOMALOUS_AREA_SIZE',
          message: `Diện tích ${hectares} hecta khá lớn á, bạn xác nhận lại là ${hectares} hecta hay 2 hecta giúp MiMi nha?`,
        }
      }
      const radiusM = explicitRadius ?? radiusMetersFromHectares(hectares!)
      const geometry = circleCoverageArea(center, radiusM)
      pushUndo(history, form)
      nextForm = {
        ...form,
        coverageAreaShape: 'CIRCLE',
        coverageArea: geometry,
        coverageAreaCenter: center,
        radiusM: Math.round(radiusM),
      }
      const mapState = evaluateMapGeometryV20(nextForm)
      if (!mapState.valid) {
        return {
          ok: false,
          tool,
          nextForm: form,
          mapState,
          message: 'Vùng hình tròn vừa tạo không nằm trong phạm vi phục vụ hợp lệ.',
        }
      }
      return {
        ok: true,
        tool,
        nextForm,
        mapState,
        message: `Đã khoanh vùng hình tròn bán kính ${Math.round(radiusM)}m (~${mapState.areaHa} ha) trên bản đồ.`,
        data: { radiusM: Math.round(radiusM), areaHa: mapState.areaHa },
      }
    }

    case 'draw_rectangle': {
      const center = resolveCenter(form)
      if (!center) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Cần xác định vị trí trên bản đồ trước khi khoanh hình chữ nhật.',
        }
      }
      const hectares = typeof args.hectares === 'number' && args.hectares > 0 ? args.hectares : undefined
      let widthM = typeof args.widthM === 'number' && args.widthM > 0 ? args.widthM : undefined
      let heightM = typeof args.heightM === 'number' && args.heightM > 0 ? args.heightM : undefined
      if (hectares && (!widthM || !heightM)) {
        const side = Math.sqrt(hectares * 10_000)
        widthM = side
        heightM = side
      }
      if (!widthM || !heightM) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Cần chiều dài, chiều rộng hoặc diện tích (hecta) để khoanh hình chữ nhật.',
        }
      }
      const geometry = buildCenteredRectangle(center, widthM, heightM)
      pushUndo(history, form)
      nextForm = {
        ...form,
        coverageAreaShape: 'RECTANGLE',
        coverageArea: geometry,
        coverageAreaCenter: center,
      }
      const mapState = evaluateMapGeometryV20(nextForm)
      if (!mapState.valid) {
        return {
          ok: false,
          tool,
          nextForm: form,
          mapState,
          message: 'Vùng hình chữ nhật vừa tạo chưa hợp lệ hoặc vượt phạm vi phục vụ.',
        }
      }
      return {
        ok: true,
        tool,
        nextForm,
        mapState,
        message: `Đã khoanh vùng hình chữ nhật ~${mapState.areaHa} ha trên bản đồ.`,
      }
    }

    case 'draw_polygon':
    case 'update_geometry': {
      const pts = Array.isArray(args.points) ? (args.points as GeoPosition[]) : []
      if (pts.length < 3) {
        return {
          ok: false,
          tool,
          nextForm,
          mapState: evaluateMapGeometryV20(form),
          message: 'Đa giác cần ít nhất 3 điểm tọa độ.',
        }
      }
      const geometry: CoverageAreaGeometry = { type: 'Polygon', coordinates: [closeCoverageRing(pts)] }
      pushUndo(history, form)
      nextForm = {
        ...form,
        coverageAreaShape: 'POLYGON',
        coverageArea: geometry,
      }
      const mapState = evaluateMapGeometryV20(nextForm)
      return {
        ok: mapState.valid,
        tool,
        nextForm: mapState.valid ? nextForm : form,
        mapState,
        message: mapState.valid ? `Đã tạo đa giác ~${mapState.areaHa} ha trên bản đồ.` : 'Đa giác không hợp lệ.',
      }
    }

    case 'calculate_area': {
      const metrics = coverageAreaMetrics(form.coverageArea)
      const mapState = evaluateMapGeometryV20(form)
      return {
        ok: Boolean(metrics),
        tool,
        nextForm,
        mapState,
        message: metrics ? `Diện tích vùng hiện tại là ${(metrics.areaM2 / 10_000).toFixed(2)} ha.` : 'Chưa có vùng để tính diện tích.',
        data: metrics ? { areaM2: metrics.areaM2, areaHa: mapState.areaHa } : undefined,
      }
    }

    case 'validate_geometry': {
      const mapState = evaluateMapGeometryV20(form)
      return {
        ok: mapState.valid,
        tool,
        nextForm,
        mapState,
        message: mapState.valid ? 'Vùng giám sát hợp lệ.' : `Vùng giám sát chưa hợp lệ (${mapState.reason ?? 'UNKNOWN'}).`,
      }
    }

    case 'clear_geometry': {
      pushUndo(history, form)
      nextForm = { ...form, coverageArea: null, coverageAreaShape: '' }
      return {
        ok: true,
        tool,
        nextForm,
        mapState: evaluateMapGeometryV20(nextForm),
        message: 'Đã xóa vùng khoanh trên bản đồ.',
      }
    }

    case 'undo_geometry': {
      const prev = history.undoStack.pop()
      if (!prev) {
        return { ok: false, tool, nextForm, mapState: evaluateMapGeometryV20(form), message: 'Chưa có thao tác vùng nào để hoàn tác.' }
      }
      history.redoStack.push({
        shape: form.coverageAreaShape,
        geometry: form.coverageArea,
        center: form.coverageAreaCenter,
        radiusM: form.radiusM,
      })
      nextForm = { ...form, coverageAreaShape: prev.shape, coverageArea: prev.geometry, coverageAreaCenter: prev.center, radiusM: prev.radiusM }
      return { ok: true, tool, nextForm, mapState: evaluateMapGeometryV20(nextForm), message: 'Đã hoàn tác vùng khoanh trước đó.' }
    }

    case 'redo_geometry': {
      const next = history.redoStack.pop()
      if (!next) {
        return { ok: false, tool, nextForm, mapState: evaluateMapGeometryV20(form), message: 'Không có thao tác nào để làm lại.' }
      }
      history.undoStack.push({
        shape: form.coverageAreaShape,
        geometry: form.coverageArea,
        center: form.coverageAreaCenter,
        radiusM: form.radiusM,
      })
      nextForm = { ...form, coverageAreaShape: next.shape, coverageArea: next.geometry, coverageAreaCenter: next.center, radiusM: next.radiusM }
      return { ok: true, tool, nextForm, mapState: evaluateMapGeometryV20(nextForm), message: 'Đã khôi phục lại vùng khoanh.' }
    }
  }
}

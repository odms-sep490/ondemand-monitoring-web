/**
 * MiMi AI V18 — Autonomous GeoAI Voice Command Executor
 *
 * Bridges natural Vietnamese voice/text commands (`parseGeoVoiceCommand`) with:
 *   1. Real backend HCMC GeoDB (`GET /api/geocoding/candidates`)
 *   2. Real CreateOrder `FormState` (single source of truth: address, lat/lng, coverageArea)
 *   3. Existing Leaflet map (`MonitoringAreaMap.tsx`) via `mimi:map-command` CustomEvent
 *   4. Multi-turn disambiguation for ambiguous HCMC locations
 */
import { apiRequest } from '../../../../shared/api/httpClient'
import { circleCoverageArea, coverageAreaMetrics } from './coverageGeometry'
import {
  generateAreaByShape,
  geometryCentroid,
  parseGeoVoiceCommand,
  rotateGeometryDegrees,
  scaleGeometryAroundCenter,
  translateGeometryMeters,
  validateGeoGeometry,
  type ParsedGeoMeasurement,
} from './geoAiEngine'
import type { CoverageAreaGeometry, CoverageAreaShape, FormState, GeoPosition, Step } from './types'

export interface GeoCandidate {
  placeId?: string
  officialName: string
  displayName: string
  category?: string
  districtLegacy?: string
  latitude: number
  longitude: number
  geometry?: CoverageAreaGeometry | null
  geometryType?: string
  score?: number
}

export interface PendingGeoDisambiguation {
  query: string
  candidates: GeoCandidate[]
  pendingMeasurement?: ParsedGeoMeasurement
  pendingShape?: CoverageAreaShape
  preferBoundary?: boolean
}

export interface GeoExecutionResult {
  handled: boolean
  mutated: boolean
  nextForm: FormState
  nextStep: Step
  reply: string
  pendingDisambiguation?: PendingGeoDisambiguation | null
}

function dispatchMapCommand(detail: Record<string, unknown>) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('mimi:map-command', { detail }))
}

function formatAreaVi(areaM2: number): string {
  const ha = areaM2 / 10_000
  if (ha >= 0.1) {
    return `${ha.toFixed(2)} ha (${Math.round(areaM2).toLocaleString('vi-VN')} m²)`
  }
  return `${Math.round(areaM2).toLocaleString('vi-VN')} m²`
}

function applyCandidateToForm(
  form: FormState,
  candidate: GeoCandidate,
  opts: {
    measurement?: ParsedGeoMeasurement
    shape?: CoverageAreaShape
    preferBoundary?: boolean
  },
): { nextForm: FormState; reply: string } {
  const center: GeoPosition = [candidate.longitude, candidate.latitude]
  let nextForm: FormState = {
    ...form,
    address: candidate.displayName || candidate.officialName,
    normalizedAddress: candidate.displayName || candidate.officialName,
    latitude: candidate.latitude.toFixed(6),
    longitude: candidate.longitude.toFixed(6),
    locationStatus: 'confirmed',
    locationSource: 'search',
    locationConfirmedAt: new Date().toISOString(),
  }

  // A boundary drawn around the previous place must never be submitted for the new one.
  const oldCenter = form.coverageArea ? (form.coverageAreaCenter ?? geometryCentroid(form.coverageArea)) : null
  const movedM = oldCenter
    ? Math.hypot((oldCenter[0] - center[0]) * 109_300, (oldCenter[1] - center[1]) * 110_600)
    : 0
  const droppedArea = movedM > 100
  if (droppedArea) nextForm = { ...nextForm, coverageArea: null, coverageAreaCenter: null }

  let geometry: CoverageAreaGeometry | null = null
  let radiusM = nextForm.radiusM
  let shape: CoverageAreaShape = nextForm.coverageAreaShape

  if (opts.preferBoundary && candidate.geometry?.type === 'Polygon' && candidate.geometry.coordinates?.[0]?.length >= 4) {
    geometry = candidate.geometry
    shape = 'POLYGON'
  } else if (opts.measurement) {
    const built = generateAreaByShape(center, opts.measurement, opts.shape ?? 'CIRCLE')
    geometry = built.geometry
    shape = built.shape
    if (built.radiusM) radiusM = Math.round(built.radiusM)
  }

  if (geometry) {
    const validation = validateGeoGeometry(geometry)
    if (!validation.valid) {
      dispatchMapCommand({ type: 'focus_coords', latitude: candidate.latitude, longitude: candidate.longitude, zoom: 16 })
      return {
        nextForm,
        reply: `MiMi đã tìm thấy ${candidate.displayName}, nhưng vùng khoanh chưa hợp lệ (${validation.errors[0]}). Bạn điều chỉnh lại giúp MiMi nha!`,
      }
    }
    nextForm = {
      ...nextForm,
      coverageArea: geometry,
      coverageAreaShape: shape,
      coverageAreaCenter: center,
      radiusM,
    }
    dispatchMapCommand({ type: 'fit_area' })
    return {
      nextForm,
      reply: `MiMi đã chọn ${candidate.displayName} và khoanh vùng giám sát ${formatAreaVi(validation.areaM2)} xong rồi nè! Bạn muốn chỉnh vùng thêm hay nói "tiếp tục" để sang bước kế tiếp nha?`,
    }
  }

  dispatchMapCommand({ type: 'focus_coords', latitude: candidate.latitude, longitude: candidate.longitude, zoom: 16 })
  return {
    nextForm,
    reply: `MiMi đã tìm và ghim vị trí ${candidate.displayName} trên bản đồ rồi nè!${droppedArea ? ' Vùng khoanh ở vị trí cũ không còn phù hợp nên MiMi đã bỏ.' : ''} Bạn muốn khoanh bao nhiêu hecta (ví dụ "khoanh 2 hecta" hoặc "vẽ hình tròn bán kính 200m")?`,
  }
}

export async function executeGeoVoiceCommand(
  spoken: string,
  ctx: {
    form: FormState
    step: Step
    pendingDisambiguation: PendingGeoDisambiguation | null
  },
): Promise<GeoExecutionResult> {
  const { form, step, pendingDisambiguation } = ctx

  // 1. Handle multi-turn disambiguation selection ("chọn cái thứ 1", "kết quả 2", "cái đầu tiên")
  if (pendingDisambiguation && pendingDisambiguation.candidates.length > 0) {
    const low = spoken.toLowerCase()
    const ordinalMap: Array<[RegExp, number]> = [
      [/\b(1|mot|một|dau tien|đầu tiên|thu nhat|thứ nhất)\b/, 0],
      [/\b(2|hai|thu hai|thứ hai)\b/, 1],
      [/\b(3|ba|thu ba|thứ ba)\b/, 2],
      [/\b(4|bon|bốn|tu|tư|thu tu|thứ tư)\b/, 3],
      [/\b(5|nam|năm|thu nam|thứ năm)\b/, 4],
    ]
    for (const [rx, idx] of ordinalMap) {
      if (rx.test(low) && idx < pendingDisambiguation.candidates.length) {
        const picked = pendingDisambiguation.candidates[idx]
        const applied = applyCandidateToForm(form, picked, {
          measurement: pendingDisambiguation.pendingMeasurement,
          shape: pendingDisambiguation.pendingShape,
          preferBoundary: pendingDisambiguation.preferBoundary,
        })
        return {
          handled: true,
          mutated: true,
          nextForm: applied.nextForm,
          nextStep: 2,
          reply: applied.reply,
          pendingDisambiguation: null,
        }
      }
    }
  }

  const cmd = parseGeoVoiceCommand(spoken)
  if (!cmd) {
    return { handled: false, mutated: false, nextForm: form, nextStep: step, reply: '' }
  }

  // 2. Pure Map View Commands (do NOT mutate polygon)
  if (cmd.tool === 'set_map_layer') {
    dispatchMapCommand({ type: 'set_map_layer', layer: cmd.layer })
    return {
      handled: true,
      mutated: false,
      nextForm: form,
      nextStep: step,
      reply: cmd.layer === 'satellite'
        ? 'MiMi đã chuyển bản đồ sang chế độ vệ tinh rồi nè!'
        : 'MiMi đã chuyển về bản đồ đường phố thường rồi nè!',
    }
  }

  if (cmd.tool === 'zoom_to_location') {
    dispatchMapCommand({ type: 'zoom_delta', delta: cmd.delta })
    return {
      handled: true,
      mutated: false,
      nextForm: form,
      nextStep: step,
      reply: cmd.delta > 0 ? 'MiMi đã phóng to bản đồ gần hơn rồi nè!' : 'MiMi đã thu nhỏ góc nhìn bản đồ lại rồi nha!',
    }
  }

  if (cmd.tool === 'center_map') {
    dispatchMapCommand({ type: 'pan_by', dx: cmd.panDxPx, dy: cmd.panDyPx })
    return {
      handled: true,
      mutated: false,
      nextForm: form,
      nextStep: step,
      reply: 'MiMi đã kéo góc nhìn bản đồ theo hướng bạn yêu cầu rồi nè!',
    }
  }

  // 3. Clear area
  if (cmd.tool === 'clear_area') {
    return {
      handled: true,
      mutated: true,
      nextForm: { ...form, coverageArea: null, coverageAreaCenter: null },
      nextStep: 2,
      reply: 'MiMi đã xóa vùng khoanh hiện tại rồi nè! Bạn muốn vẽ lại bao nhiêu hecta?',
    }
  }

  // 4. Resize / Move / Rotate existing polygon
  if (cmd.tool === 'resize_area') {
    if (!form.coverageArea) {
      return {
        handled: true,
        mutated: false,
        nextForm: form,
        nextStep: 2,
        reply: 'Hiện chưa có vùng khoanh nào để đổi kích thước á. Bạn nói diện tích muốn vẽ (ví dụ "khoanh 2 hecta") để MiMi vẽ ngay nha!',
      }
    }
    const center = form.coverageAreaCenter ?? geometryCentroid(form.coverageArea)
    const currentArea = coverageAreaMetrics(form.coverageArea)?.areaM2 ?? 0
    if (!center || currentArea <= 0) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: 'Không đo được vùng hiện tại để đổi kích thước.' }
    }

    let resized: CoverageAreaGeometry
    let nextRadiusM = form.radiusM
    if (cmd.deltaRadiusM && form.coverageAreaShape === 'CIRCLE') {
      nextRadiusM = Math.max(20, Math.round(form.radiusM + cmd.deltaRadiusM))
      resized = circleCoverageArea(center, nextRadiusM, 72)
    } else {
      const targetArea = cmd.targetAreaM2
        ? cmd.targetAreaM2
        : cmd.deltaAreaM2
          ? currentArea + cmd.deltaAreaM2
          : cmd.factor
            ? currentArea * cmd.factor
            : currentArea
      const linearScale = Math.sqrt(Math.max(100, targetArea) / currentArea)
      resized = scaleGeometryAroundCenter(form.coverageArea, center, linearScale)
    }

    const validation = validateGeoGeometry(resized)
    if (!validation.valid) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: `Không đổi kích thước được vì: ${validation.errors[0]}` }
    }
    dispatchMapCommand({ type: 'fit_area' })
    return {
      handled: true,
      mutated: true,
      nextForm: { ...form, coverageArea: resized, radiusM: nextRadiusM },
      nextStep: 2,
      reply: `MiMi đã chỉnh vùng giám sát thành ${formatAreaVi(validation.areaM2)} rồi nè!`,
    }
  }

  if (cmd.tool === 'move_area') {
    if (!form.coverageArea) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: 'Chưa có vùng khoanh nào trên bản đồ để dịch chuyển á. Bạn khoanh vùng trước nha!' }
    }
    const moved = translateGeometryMeters(form.coverageArea, cmd.dxM, cmd.dyM)
    const validation = validateGeoGeometry(moved)
    if (!validation.valid) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: `Không dịch vùng được vì: ${validation.errors[0]}` }
    }
    dispatchMapCommand({ type: 'fit_area' })
    return {
      handled: true,
      mutated: true,
      nextForm: { ...form, coverageArea: moved, coverageAreaCenter: geometryCentroid(moved) },
      nextStep: 2,
      reply: `MiMi đã dịch vùng giám sát theo yêu cầu của bạn rồi nè!`,
    }
  }

  if (cmd.tool === 'rotate_area') {
    if (!form.coverageArea) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: 'Chưa có vùng khoanh nào để xoay á. Bạn khoanh vùng trước nha!' }
    }
    const center = form.coverageAreaCenter ?? geometryCentroid(form.coverageArea)
    if (!center) return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: 'Không xác định được tâm vùng để xoay.' }
    const rotated = rotateGeometryDegrees(form.coverageArea, center, cmd.angleDeg)
    const validation = validateGeoGeometry(rotated)
    if (!validation.valid) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: `Không xoay vùng được vì: ${validation.errors[0]}` }
    }
    return {
      handled: true,
      mutated: true,
      nextForm: { ...form, coverageArea: rotated },
      nextStep: 2,
      reply: `MiMi đã xoay vùng giám sát ${cmd.angleDeg} độ rồi nè!`,
    }
  }

  // 5. Draw area at currently selected location ("Khoanh 2 hecta", "Vẽ hình tròn bán kính 300m")
  if (cmd.tool === 'draw_area_by_hectares') {
    const lat = Number(form.latitude)
    const lng = Number(form.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || form.locationStatus !== 'confirmed') {
      return {
        handled: true,
        mutated: false,
        nextForm: form,
        nextStep: 2,
        reply: 'Bạn cho MiMi biết địa chỉ hoặc địa điểm tại TP.HCM trước để MiMi khoanh vùng chính xác vào vị trí đó nha!',
      }
    }
    const center: GeoPosition = [lng, lat]
    const built = generateAreaByShape(center, cmd.measurement, cmd.shape ?? 'CIRCLE')
    const validation = validateGeoGeometry(built.geometry)
    if (!validation.valid) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: `Vùng khoanh chưa hợp lệ: ${validation.errors[0]}` }
    }
    const nextForm: FormState = {
      ...form,
      coverageArea: built.geometry,
      coverageAreaShape: built.shape,
      coverageAreaCenter: center,
      radiusM: built.radiusM ? Math.round(built.radiusM) : form.radiusM,
    }
    dispatchMapCommand({ type: 'fit_area' })
    return {
      handled: true,
      mutated: true,
      nextForm,
      nextStep: 2,
      reply: `MiMi đã khoanh vùng giám sát ${formatAreaVi(validation.areaM2)} ngay tại ${form.address || 'vị trí đã chọn'} rồi nè! Bạn muốn chỉnh sửa hay nói "tiếp tục" để qua bước tiếp theo nha?`,
    }
  }

  // 6. Search / Geocode (optionally combined with drawing or boundary polygon)
  if (cmd.tool === 'search_and_draw' || cmd.tool === 'draw_boundary' || cmd.tool === 'search_location') {
    const query =
      cmd.tool === 'search_and_draw'
        ? cmd.locationQuery
        : cmd.tool === 'search_location'
          ? cmd.query
          : (cmd.query || form.address || '').trim()
    if (!query) {
      return { handled: true, mutated: false, nextForm: form, nextStep: 2, reply: 'Bạn nói tên địa điểm hoặc địa chỉ tại TP.HCM để MiMi tìm trên bản đồ nha!' }
    }
    try {
      const response = await apiRequest<{
        query?: string
        ambiguous?: boolean
        candidates?: GeoCandidate[]
      }>(`/api/geocoding/candidates?q=${encodeURIComponent(query)}&limit=5`)
      const candidates = response.candidates ?? []
      if (candidates.length === 0) {
        return {
          handled: true,
          mutated: false,
          nextForm: form,
          nextStep: 2,
          reply: `MiMi chưa tìm thấy "${query}" trong bản đồ TP.HCM. Bạn đọc thêm tên đường hoặc quận/huyện giúp MiMi nha!`,
        }
      }

      if (response.ambiguous && candidates.length >= 2) {
        const list = candidates.slice(0, 3).map((c, idx) => `${idx + 1}. ${c.displayName}`).join('; ')
        return {
          handled: true,
          mutated: false,
          nextForm: form,
          nextStep: 2,
          reply: `MiMi thấy có mấy địa điểm trùng tên "${query}": ${list}. Bạn muốn chọn kết quả số mấy nè?`,
          pendingDisambiguation: {
            query,
            candidates: candidates.slice(0, 5),
            pendingMeasurement: cmd.tool === 'search_and_draw' ? cmd.measurement : undefined,
            pendingShape: cmd.tool === 'search_and_draw' ? cmd.shape : undefined,
            preferBoundary: cmd.tool === 'draw_boundary',
          },
        }
      }

      const applied = applyCandidateToForm(form, candidates[0], {
        measurement: cmd.tool === 'search_and_draw' ? cmd.measurement : undefined,
        shape: cmd.tool === 'search_and_draw' ? cmd.shape : undefined,
        preferBoundary: cmd.tool === 'draw_boundary',
      })
      return {
        handled: true,
        mutated: true,
        nextForm: applied.nextForm,
        nextStep: 2,
        reply: applied.reply,
        pendingDisambiguation: null,
      }
    } catch {
      return {
        handled: true,
        mutated: false,
        nextForm: form,
        nextStep: 2,
        reply: `Hiện dịch vụ tìm địa chỉ đang tạm gián đoạn khi tìm "${query}". Bạn có thể chấm trực tiếp trên bản đồ hoặc thử lại sau vài giây nha!`,
      }
    }
  }

  return { handled: false, mutated: false, nextForm: form, nextStep: step, reply: '' }
}

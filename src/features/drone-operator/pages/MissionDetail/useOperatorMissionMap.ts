import type { OperatorMission } from '../../types/mission'
import { useCallback, useRef, useEffect } from 'react'
import L from 'leaflet'
import { missionTargetGps, routeMarkerIcon } from './missionGeo'
import type { GpsPoint } from './types'
import { coverageAreaToLatLngRings } from '../../../../shared/lib/coverageArea'
import { HCMC_SERVICE_CENTER } from '../../../../shared/lib/serviceArea'
import { polygons } from '../../../customer/pages/CreateOrder/objects/draft'

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const DEFAULT_OBJECT_STYLE: L.PathOptions = {
  color: '#0d9488',
  fillColor: '#14b8a6',
  fillOpacity: 0.36,
  weight: 2.5,
}

const DIMMED_OBJECT_STYLE: L.PathOptions = {
  color: '#0d9488',
  fillColor: '#14b8a6',
  fillOpacity: 0.14,
  weight: 1.5,
}

const FOCUSED_OBJECT_STYLE: L.PathOptions = {
  color: '#facc15',
  fillColor: '#38bdf8',
  fillOpacity: 0.44,
  weight: 3.5,
}

export function useOperatorMissionMap(
  mission: OperatorMission,
  viewMode: 'area' | 'route' = 'area',
  onSelectObject?: (objectId: string) => void,
) {
  const onSelectObjectRef = useRef(onSelectObject)
  onSelectObjectRef.current = onSelectObject
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const circle = useRef<L.Circle | null>(null)
  const polygon = useRef<L.Polygon | null>(null)
  const homeMarker = useRef<L.Marker | null>(null)
  const targetMarker = useRef<L.Marker | null>(null)
  const routeLine = useRef<L.Polyline | null>(null)
  const objectLayers = useRef<L.LayerGroup | null>(null)
  const objectPolygons = useRef<Map<string, L.Polygon[]>>(new Map())
  const target = missionTargetGps(mission)
  const targetLat = target?.latitude
  const targetLon = target?.longitude
  const homePoint: GpsPoint = {
    latitude: HCMC_SERVICE_CENTER.latitude,
    longitude: HCMC_SERVICE_CENTER.longitude,
  }
  const home: L.LatLngExpression = [homePoint.latitude, homePoint.longitude]

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return
    if (!container.current || map.current) return
    const initialCenter: L.LatLngExpression = target
      ? [target.latitude, target.longitude]
      : [HCMC_SERVICE_CENTER.latitude, HCMC_SERVICE_CENTER.longitude]
    const instance = L.map(container.current, {
      zoomControl: false,
      attributionControl: true,
    }).setView(initialCenter, target ? 16 : 11)

    L.control
      .zoom({
        zoomInTitle: 'Phóng to bản đồ',
        zoomOutTitle: 'Thu nhỏ bản đồ',
      })
      .addTo(instance)

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
        crossOrigin: true,
      },
    ).addTo(instance)

    map.current = instance
    const resizeObserver = new ResizeObserver(() => {
      instance.invalidateSize({ pan: false })
    })
    resizeObserver.observe(container.current)
    const frame = window.requestAnimationFrame(() => {
      instance.invalidateSize({ pan: false })
    })
    return () => {
      resizeObserver.disconnect()
      window.cancelAnimationFrame(frame)
      instance.remove()
      map.current = null
      circle.current = null
      polygon.current = null
      homeMarker.current = null
      targetMarker.current = null
      routeLine.current = null
      objectLayers.current = null
      objectPolygons.current.clear()
    }
  }, [targetLat, targetLon])

  useEffect(() => {
    if (!map.current) return
    const point: L.LatLngExpression | null = target
      ? [target.latitude, target.longitude]
      : null

    if (!target || !point) return
    const targetPoint: GpsPoint = {
      latitude: target.latitude,
      longitude: target.longitude,
    }
    const route = [homePoint, targetPoint]
    const routeLatLngs = route.map(
      (routePoint) =>
        [routePoint.latitude, routePoint.longitude] as L.LatLngExpression,
    )

    if (homeMarker.current) {
      homeMarker.current.setLatLng(home)
    } else {
      homeMarker.current = L.marker(home, {
        icon: routeMarkerIcon('XUẤT PHÁT', '#16a34a'),
        keyboard: true,
        alt: 'Điểm xuất phát',
      })
        .addTo(map.current)
        .bindTooltip('Điểm xuất phát')
    }

    const monitoringObjects = mission.monitoringObjects ?? []
    const hasObjects = monitoringObjects.some(
      (obj) =>
        polygons((obj.geometry ?? null) as Parameters<typeof polygons>[0])
          .length > 0,
    )

    if (targetMarker.current) {
      targetMarker.current.setLatLng(point)
      targetMarker.current.unbindTooltip()
    } else {
      targetMarker.current = L.marker(point, {
        keyboard: true,
        alt: 'Điểm giám sát',
      }).addTo(map.current)
    }
    targetMarker.current.bindTooltip('Điểm giám sát', {
      permanent: !hasObjects,
      direction: 'right',
      offset: [10, -24],
    })

    if (routeLine.current) {
      routeLine.current.setLatLngs(routeLatLngs)
    } else {
      routeLine.current = L.polyline(routeLatLngs, {
        color: '#2563eb',
        weight: 4,
        opacity: 0.95,
        dashArray: '8 8',
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map.current)
    }

    targetMarker.current.addTo(map.current)

    const areaRings = coverageAreaToLatLngRings(mission.coverageArea)
    if (areaRings) {
      if (circle.current) {
        circle.current.remove()
        circle.current = null
      }
      const areaStyle: L.PathOptions = hasObjects
        ? {
            color: '#1677ff',
            fillColor: '#4096ff',
            fillOpacity: 0.08,
            weight: 2,
            dashArray: '6 4',
          }
        : {
            color: '#1677ff',
            fillColor: '#4096ff',
            fillOpacity: 0.16,
            weight: 2.5,
            dashArray: undefined,
          }
      if (polygon.current) {
        polygon.current.setLatLngs(areaRings)
        polygon.current.setStyle(areaStyle)
      } else {
        polygon.current = L.polygon(areaRings, areaStyle)
          .addTo(map.current)
          .bindTooltip('Vùng khoanh giám sát')
      }
    } else {
      if (polygon.current) {
        polygon.current.remove()
        polygon.current = null
      }
      if (mission.radiusMeters && mission.radiusMeters > 0) {
        if (circle.current) {
          circle.current.setLatLng(point).setRadius(mission.radiusMeters)
          circle.current.setStyle({ fillOpacity: hasObjects ? 0.08 : 0.16 })
        } else {
          circle.current = L.circle(point, {
            radius: mission.radiusMeters,
            color: '#1677ff',
            fillColor: '#1677ff',
            fillOpacity: hasObjects ? 0.08 : 0.16,
            weight: 2.5,
          })
            .addTo(map.current)
            .bindTooltip('Vùng giám sát')
        }
      } else if (circle.current) {
        circle.current.remove()
        circle.current = null
      }
    }

    if (objectLayers.current) {
      objectLayers.current.clearLayers()
    } else {
      objectLayers.current = L.layerGroup().addTo(map.current)
    }
    objectPolygons.current.clear()

    const combinedObjectBounds = L.latLngBounds([])
    const focusedRef = { id: null as string | null }
    for (const obj of monitoringObjects) {
      const rings = polygons(
        (obj.geometry ?? null) as Parameters<typeof polygons>[0],
      )
      if (!rings.length) continue
      const mediaParts: string[] = []
      if (obj.imageCount > 0) mediaParts.push(`${obj.imageCount} ảnh`)
      if (obj.videoCount > 0) mediaParts.push(`${obj.videoCount} video`)
      const meta = [`${obj.checklistCount} hạng mục`, ...mediaParts].join(' · ')
      const tooltipText = `<strong>${escapeHtml(obj.name)}</strong><br/><span>${escapeHtml(meta)}</span>`
      const itemPolys: L.Polygon[] = []
      for (const ring of rings) {
        const latLngs = coverageAreaToLatLngRings(ring)
        if (!latLngs) continue
        const poly = L.polygon(latLngs, DEFAULT_OBJECT_STYLE).bindTooltip(
          tooltipText,
          { sticky: true, className: 'mds-map-tooltip' },
        )
        poly.on('mouseover', () => {
          if (focusedRef.id !== obj.id) {
            poly.setStyle({ weight: 3.5, fillOpacity: 0.5 })
          }
        })
        poly.on('mouseout', () => {
          if (focusedRef.id === obj.id) {
            poly.setStyle(FOCUSED_OBJECT_STYLE)
          } else if (focusedRef.id) {
            poly.setStyle(DIMMED_OBJECT_STYLE)
          } else {
            poly.setStyle(DEFAULT_OBJECT_STYLE)
          }
        })
        poly.on('click', () => {
          focusedRef.id = obj.id
          objectPolygons.current.forEach((polys, id) => {
            const style =
              id === obj.id ? FOCUSED_OBJECT_STYLE : DIMMED_OBJECT_STYLE
            polys.forEach((p) => p.setStyle(style))
          })
          onSelectObjectRef.current?.(obj.id)
        })
        poly.addTo(objectLayers.current)
        itemPolys.push(poly)
        const polyBounds = poly.getBounds()
        if (polyBounds.isValid()) combinedObjectBounds.extend(polyBounds)
      }
      if (itemPolys.length) {
        objectPolygons.current.set(obj.id, itemPolys)
      }
    }

    if (viewMode === 'route') {
      homeMarker.current.addTo(map.current)
      routeLine.current.addTo(map.current)
      const routeBounds = L.latLngBounds([home, point])
      if (polygon.current) routeBounds.extend(polygon.current.getBounds())
      if (circle.current) routeBounds.extend(circle.current.getBounds())
      if (combinedObjectBounds.isValid()) routeBounds.extend(combinedObjectBounds)
      map.current.fitBounds(routeBounds, {
        paddingTopLeft: [40, 40],
        paddingBottomRight: [40, 40],
        maxZoom: 15,
      })
    } else {
      homeMarker.current.remove()
      routeLine.current.remove()
      const areaBounds =
        polygon.current?.getBounds() ?? circle.current?.getBounds()
      const fitTarget =
        areaBounds && areaBounds.isValid()
          ? combinedObjectBounds.isValid()
            ? areaBounds.extend(combinedObjectBounds)
            : areaBounds
          : combinedObjectBounds.isValid()
            ? combinedObjectBounds
            : null
      if (fitTarget?.isValid()) {
        map.current.fitBounds(fitTarget, {
          padding: [52, 52],
          maxZoom: 18,
        })
      } else {
        map.current.setView(point, 16)
      }
    }
  }, [
    targetLat,
    targetLon,
    mission.radiusMeters,
    mission.coverageArea,
    mission.monitoringObjects,
    viewMode,
  ])

  const focusObject = useCallback(
    (objectId?: string) => {
      if (!map.current) return
      if (!objectId) {
        map.current.closePopup()
        objectPolygons.current.forEach((polys) => {
          polys.forEach((poly) => poly.setStyle(DEFAULT_OBJECT_STYLE))
        })
        const areaBounds =
          polygon.current?.getBounds() ?? circle.current?.getBounds()
        const combined = areaBounds?.isValid()
          ? L.latLngBounds(areaBounds.getSouthWest(), areaBounds.getNorthEast())
          : L.latLngBounds([])
        objectPolygons.current.forEach((polys) => {
          polys.forEach((poly) => {
            const b = poly.getBounds()
            if (b.isValid()) combined.extend(b)
          })
        })
        if (combined.isValid()) {
          map.current.fitBounds(combined, { padding: [52, 52], maxZoom: 18 })
        } else if (target) {
          map.current.setView([target.latitude, target.longitude], 16)
        }
        return
      }
      const selectedPolys = objectPolygons.current.get(objectId)
      if (!selectedPolys?.length) return
      objectPolygons.current.forEach((polys, id) => {
        const style =
          id === objectId ? FOCUSED_OBJECT_STYLE : DIMMED_OBJECT_STYLE
        polys.forEach((poly) => poly.setStyle(style))
      })
      const bounds = L.latLngBounds([])
      selectedPolys.forEach((poly) => {
        const b = poly.getBounds()
        if (b.isValid()) bounds.extend(b)
      })
      if (bounds.isValid()) {
        map.current.fitBounds(bounds, { padding: [64, 64], maxZoom: 18 })
      }
    },
    [target],
  )

  return { container, target, focusObject }
}

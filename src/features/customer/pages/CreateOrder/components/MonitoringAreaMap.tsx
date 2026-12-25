import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { DeleteOutlined, RedoOutlined, UndoOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import {
  HCMC_SERVICE_CENTER,
  operatingAreaPolygonLatLngs,
} from '../../../../../shared/lib/serviceArea'
import type {
  CoverageAreaGeometry,
  CoverageAreaShape,
  GeoPosition,
} from '../../../lib/createOrder/types'
import {
  closeCoverageRing,
  circleCoverageArea,
  rectangleCoverageArea,
} from '../../../lib/createOrder/coverageGeometry'

export type MapInteractionMode = 'location' | 'area' | 'pin' | 'footprint'

/** One monitoring item as the map draws it: numbered pin and/or footprint outline with its live area label. */
export type MapItemMarker = {
  id: string
  index: number
  label: string
  pin: GeoPosition | null
  footprint: CoverageAreaGeometry | null
  pinInvalid: boolean
  footprintInvalid: boolean
  /** Formatted footprint area (m² below 10,000, else ha). */
  areaLabel: string
}

export type MapItemLayer = {
  items: MapItemMarker[]
  selectedId: string | null
  /** Vertices clicked so far while outlining a footprint. */
  draftVertices: GeoPosition[]
  draftAreaLabel: string
  onPickPin: (position: GeoPosition) => void
  onDraftVertex: (position: GeoPosition) => void
  onCloseDraft: () => void
  onSelectItem: (id: string) => void
}

/** A named OpenStreetMap object inside the area, offered as a ready-made item. */
export type MapSuggestion = {
  key: string
  name: string
  footprint: CoverageAreaGeometry | null
  pin: GeoPosition | null
  /** Already added as an item: drawn muted and not clickable. */
  taken: boolean
}

export type MapSuggestionLayer = {
  items: MapSuggestion[]
  /** Show every name on the map; with many objects only the hovered one is labelled. */
  permanentLabels: boolean
  onPick: (key: string) => void
}

function isPolygonShape(shape: CoverageAreaShape) {
  return shape === 'POLYGON' || shape === 'FREEHAND'
}

type Props = {
  latitude: string
  longitude: string
  locationSelected: boolean
  areaShape: CoverageAreaShape
  area: CoverageAreaGeometry | null
  circleCenter: GeoPosition | null
  radiusM: number
  interactionMode: MapInteractionMode
  addVertexMode: boolean
  selectedVertex: number | null
  label: string
  streetLabel: string
  satelliteLabel: string
  tileErrorLabel: string
  tileLoadingLabel: string
  attributionLabel: string
  undoLabel: string
  redoLabel: string
  deleteAreaLabel: string
  canUndo: boolean
  canRedo: boolean
  canDeleteArea: boolean
  onPickLocation: (latitude: number, longitude: number) => void
  onAreaChange: (
    area: CoverageAreaGeometry | null,
    circleCenter?: GeoPosition | null,
  ) => void
  onSelectVertex: (index: number | null) => void
  onAddVertex: (position: GeoPosition) => void
  onUndo: () => void
  onRedo: () => void
  onDeleteArea: () => void
  /** When given, the edit tools stay clickable and report why they cannot act instead of being disabled. */
  onUnavailableTool?: (tool: 'undo' | 'redo' | 'delete') => void
  /** Merged area + items step: pins, footprints and the pin/footprint click modes. */
  itemLayer?: MapItemLayer
  suggestionLayer?: MapSuggestionLayer
  /** Dashed, non-interactive outline for comparison. */
  referenceArea?: CoverageAreaGeometry | null
}

const polygonStyle: L.PathOptions = {
  color: '#1262ed',
  weight: 3,
  opacity: 0.96,
  fillColor: '#1976ff',
  fillOpacity: 0.2,
}
const handleIcon = (selected: boolean) =>
  L.divIcon({
    className: `co-area-handle${selected ? ' is-selected' : ''}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
const circleCenterIcon = L.divIcon({
  className: 'co-area-center-handle',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

function isClosed(positions: GeoPosition[]) {
  const first = positions[0]
  const last = positions.at(-1)
  return Boolean(
    positions.length >= 4 &&
    first &&
    last &&
    Math.abs(first[0] - last[0]) < 1e-8 &&
    Math.abs(first[1] - last[1]) < 1e-8,
  )
}

function uniqueVertices(area: CoverageAreaGeometry | null) {
  const positions = area?.coordinates[0] ?? []
  return isClosed(positions) ? positions.slice(0, -1) : positions
}

function toLatLngs(positions: GeoPosition[]): L.LatLngExpression[] {
  return positions.map(([longitude, latitude]) => [latitude, longitude])
}

function cleanPolygon(positions: GeoPosition[]): CoverageAreaGeometry {
  const ring = [...positions]
  const first = ring[0]
  const last = ring.at(-1)
  if (first && last && (first[0] !== last[0] || first[1] !== last[1])) {
    ring.push([first[0], first[1]])
  }
  return { type: 'Polygon', coordinates: [ring] }
}

function selectedCenter(area: CoverageAreaGeometry | null): GeoPosition | null {
  const points = uniqueVertices(area)
  if (!points.length) return null
  return [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ]
}

function stopMapEvent(event: L.LeafletMouseEvent) {
  L.DomEvent.stopPropagation(event.originalEvent)
}

export function MonitoringAreaMap(props: Props) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const overlayGroup = useRef<L.LayerGroup | null>(null)
  const itemGroup = useRef<L.LayerGroup | null>(null)
  const suggestionGroup = useRef<L.LayerGroup | null>(null)
  const rectangleStart = useRef<GeoPosition | null>(null)
  const rectanglePointerId = useRef<number | null>(null)
  const rectanglePreview = useRef<L.Rectangle | null>(null)
  const rectangleResizeTimers = useRef<number[]>([])
  const baseLayers = useRef<{ street: L.Layer; satellite: L.Layer } | null>(
    null,
  )
  const layersControl = useRef<L.Control.Layers | null>(null)
  const lastCenteredLocationKey = useRef<string | null>(null)
  const lastCenteredAreaKey = useRef<string | null>(null)
  const propsRef = useRef(props)
  const loadedTileCount = useRef(0)
  const [mapReady, setMapReady] = useState(false)
  const [tilesLoaded, setTilesLoaded] = useState(false)
  const [tilesFailed, setTilesFailed] = useState(false)
  const [attributionOpen, setAttributionOpen] = useState(true)
  propsRef.current = props

  function pickMapPoint(latlng: L.LatLng) {
    const current = propsRef.current
    if (current.interactionMode === 'location') {
      current.onPickLocation(latlng.lat, latlng.lng)
      return
    }
    if (current.interactionMode === 'pin') {
      current.itemLayer?.onPickPin([latlng.lng, latlng.lat])
      return
    }
    if (current.interactionMode === 'footprint') {
      const layer = current.itemLayer
      if (!layer) return
      const [first] = layer.draftVertices
      if (first && layer.draftVertices.length >= 3 && map.current) {
        const start = map.current.latLngToContainerPoint([first[1], first[0]])
        if (start.distanceTo(map.current.latLngToContainerPoint(latlng)) <= 18) {
          layer.onCloseDraft()
          return
        }
      }
      layer.onDraftVertex([latlng.lng, latlng.lat])
      return
    }

    if (current.areaShape === 'CIRCLE') {
      const center: GeoPosition = [latlng.lng, latlng.lat]
      current.onAreaChange(circleCoverageArea(center, current.radiusM), center)
      return
    }

    if (!isPolygonShape(current.areaShape)) return
    const position: GeoPosition = [latlng.lng, latlng.lat]
    if (current.addVertexMode && current.area) {
      current.onAddVertex(position)
      return
    }

    const vertices = uniqueVertices(current.area)
    if (isClosed(current.area?.coordinates[0] ?? [])) return
    if (vertices.length >= 3 && map.current) {
      const first = map.current.latLngToContainerPoint([
        vertices[0][1],
        vertices[0][0],
      ])
      const clicked = map.current.latLngToContainerPoint(latlng)
      if (first.distanceTo(clicked) <= 36) {
        current.onAreaChange(cleanPolygon(vertices))
        return
      }
    }
    current.onAreaChange({
      type: 'Polygon',
      coordinates: [[...vertices, position]],
    })
  }

  function handleMapClick(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (
      target.closest(
        '.leaflet-control, .leaflet-marker-icon, .co-area-map-edit-tools, .co-area-map-attribution-toggle',
      )
    ) {
      return
    }
    // Selecting an existing outline must not move the location or add an area vertex.
    const mode = propsRef.current.interactionMode
    if ((mode === 'location' || mode === 'area') && target.closest('.ms-footprint')) {
      return
    }
    const instance = map.current
    if (!instance) return
    const mapElement = container.current
    if (!mapElement) return
    const bounds = mapElement.getBoundingClientRect()
    const latlng = instance.containerPointToLatLng(
      L.point(event.clientX - bounds.left, event.clientY - bounds.top),
    )
    pickMapPoint(latlng)
  }

  useEffect(() => {
    if (!attributionOpen) return
    const timeout = window.setTimeout(() => setAttributionOpen(false), 5000)
    return () => window.clearTimeout(timeout)
  }, [attributionOpen])

  useLayoutEffect(() => {
    if (!container.current) return

    const instance = L.map(container.current, {
      zoomControl: true,
      attributionControl: false,
      doubleClickZoom: false,
      layers: [],
    }).setView(
      [HCMC_SERVICE_CENTER.latitude, HCMC_SERVICE_CENTER.longitude],
      12,
    )
    L.control.attribution({ prefix: false }).addTo(instance)

    const markTileLoaded = () => {
      loadedTileCount.current += 1
      setTilesLoaded(true)
      setTilesFailed(false)
    }
    const markTileFailed = () => {
      if (loadedTileCount.current === 0) setTilesFailed(true)
    }
    const streetFallback = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution:
          'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>',
        crossOrigin: true,
      },
    )
      .on('tileload', markTileLoaded)
      .on('tileerror', markTileFailed)
    const street = L.layerGroup([
      streetFallback,
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
        crossOrigin: true,
      })
        .on('tileload', markTileLoaded)
        .on('tileerror', markTileFailed),
    ])
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution:
          'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>',
        crossOrigin: true,
      },
    )
      .on('tileload', markTileLoaded)
      .on('tileerror', markTileFailed)

    street.addTo(instance)
    baseLayers.current = { street, satellite }
    L.polygon(operatingAreaPolygonLatLngs(), {
      color: '#16a34a',
      fillColor: '#22c55e',
      fillOpacity: 0.035,
      weight: 1.5,
      interactive: false,
    }).addTo(instance)

    const overlays = L.layerGroup().addTo(instance)
    overlayGroup.current = overlays
    suggestionGroup.current = L.layerGroup().addTo(instance)
    itemGroup.current = L.layerGroup().addTo(instance)

    const onPointerDown = (event: PointerEvent) => {
      const current = propsRef.current
      if (
        current.interactionMode !== 'area' ||
        current.areaShape !== 'RECTANGLE' ||
        event.shiftKey ||
        event.button !== 0 ||
        rectangleStart.current ||
        (event.target as HTMLElement | null)?.closest('.leaflet-marker-icon')
      ) {
        return
      }
      const start = instance.mouseEventToLatLng(event)
      rectanglePointerId.current = event.pointerId
      rectangleStart.current = [start.lng, start.lat]
      rectanglePreview.current?.remove()
      rectanglePreview.current = L.rectangle(
        [
          [start.lat, start.lng],
          [start.lat, start.lng],
        ],
        { ...polygonStyle, fillOpacity: 0.1, dashArray: '6 5' },
      ).addTo(instance)
      if (instance.dragging.enabled()) instance.dragging.disable()
      container.current?.setPointerCapture(event.pointerId)
      event.preventDefault()
    }
    const onPointerMove = (event: PointerEvent) => {
      if (
        !rectangleStart.current ||
        !rectanglePreview.current ||
        rectanglePointerId.current !== event.pointerId
      )
        return
      const end = instance.mouseEventToLatLng(event)
      rectanglePreview.current.setBounds(
        L.latLngBounds(
          [rectangleStart.current[1], rectangleStart.current[0]],
          end,
        ),
      )
    }
    const onPointerUp = (event: PointerEvent) => {
      const start = rectangleStart.current
      if (!start || rectanglePointerId.current !== event.pointerId) return
      rectangleStart.current = null
      rectanglePointerId.current = null
      rectanglePreview.current?.remove()
      rectanglePreview.current = null
      if (!instance.dragging.enabled()) instance.dragging.enable()
      const endLatLng = instance.mouseEventToLatLng(event)
      const end: GeoPosition = [endLatLng.lng, endLatLng.lat]
      const next = rectangleCoverageArea(start, end)
      const points = next.coordinates[0]
      if (
        propsRef.current.interactionMode === 'area' &&
        propsRef.current.areaShape === 'RECTANGLE' &&
        points.length >= 5 &&
        Math.abs(start[0] - end[0]) + Math.abs(start[1] - end[1]) > 1e-7
      ) {
        propsRef.current.onAreaChange(next)
      }
    }
    const onPointerCancel = () => {
      rectangleStart.current = null
      rectanglePointerId.current = null
      rectanglePreview.current?.remove()
      rectanglePreview.current = null
      if (!instance.dragging.enabled()) instance.dragging.enable()
    }

    container.current.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    instance.on('baselayerchange', () => {
      loadedTileCount.current = 0
      setTilesLoaded(false)
      setTilesFailed(false)
    })
    map.current = instance
    setMapReady(true)

    const refreshMapSize = () => {
      if (!container.current || container.current.clientWidth === 0) return
      instance.invalidateSize({ animate: false, pan: false })
    }
    rectangleResizeTimers.current = [0, 100, 350, 800].map((delay) =>
      window.setTimeout(refreshMapSize, delay),
    )
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => window.requestAnimationFrame(refreshMapSize))
    resizeObserver?.observe(container.current)
    window.addEventListener('resize', refreshMapSize)

    return () => {
      rectangleResizeTimers.current.forEach((timer) =>
        window.clearTimeout(timer),
      )
      resizeObserver?.disconnect()
      window.removeEventListener('resize', refreshMapSize)
      container.current?.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      rectanglePreview.current?.remove()
      instance.remove()
      overlayGroup.current = null
      itemGroup.current = null
      suggestionGroup.current = null
      map.current = null
      setMapReady(false)
      baseLayers.current = null
      layersControl.current = null
    }
  }, [])

  useEffect(() => {
    if (!mapReady || !map.current || !baseLayers.current) return
    layersControl.current?.remove()
    layersControl.current = L.control
      .layers(
        {
          [props.streetLabel]: baseLayers.current.street,
          [props.satelliteLabel]: baseLayers.current.satellite,
        },
        undefined,
        { position: 'topright', collapsed: false },
      )
      .addTo(map.current)
  }, [mapReady, props.streetLabel, props.satelliteLabel])

  useEffect(() => {
    if (!mapReady || !map.current) return
    const instance = map.current
    if (!instance.dragging.enabled()) {
      instance.dragging.enable()
    }
  }, [mapReady, props.interactionMode, props.areaShape])

  useEffect(() => {
    if (!mapReady || !map.current || !overlayGroup.current) return
    const overlays = overlayGroup.current
    overlays.clearLayers()
    const instance = map.current
    const lat = Number(props.latitude)
    const lng = Number(props.longitude)
    const validLocation =
      props.locationSelected &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180

    if (validLocation) {
      L.marker([lat, lng], {
        icon: L.divIcon({
          className: 'co-area-location-marker',
          iconSize: [30, 38],
          iconAnchor: [15, 38],
        }),
        keyboard: true,
        title: 'Selected monitoring location',
      }).addTo(overlays)
    }

    if (props.referenceArea) {
      L.polygon(toLatLngs(props.referenceArea.coordinates[0]), {
        color: '#64748b',
        weight: 2,
        dashArray: '6 5',
        fill: false,
        interactive: false,
      }).addTo(overlays)
    }

    const ring = props.area?.coordinates[0] ?? []
    const closed = isClosed(ring)
    const vertices = uniqueVertices(props.area)
    let areaLayer: L.Polygon | null = null
    if (ring.length >= 2) {
      if (closed && vertices.length >= 3) {
        areaLayer = L.polygon(toLatLngs(ring), polygonStyle).addTo(overlays)
      } else {
        L.polyline(toLatLngs(ring), { ...polygonStyle, fill: false }).addTo(
          overlays,
        )
      }
    }

    if (props.interactionMode === 'area' && isPolygonShape(props.areaShape)) {
      vertices.forEach(([longitude, latitude], index) => {
        const handle = L.marker([latitude, longitude], {
          icon: handleIcon(props.selectedVertex === index),
          draggable: closed,
          keyboard: true,
          title: `Vertex ${index + 1}`,
          zIndexOffset: 900,
        }).addTo(overlays)
        handle.on('click', (event) => {
          stopMapEvent(event)
          if (!closed && index === 0 && vertices.length >= 3) {
            propsRef.current.onAreaChange({
              type: 'Polygon',
              coordinates: [closeCoverageRing(vertices)],
            })
            return
          }
          propsRef.current.onSelectVertex(index)
        })
        if (closed) {
          handle.on('drag', () => {
            const point = handle.getLatLng()
            const updated = vertices.map((entry, pointIndex) =>
              pointIndex === index ? ([point.lng, point.lat] as GeoPosition) : entry,
            )
            areaLayer?.setLatLngs(toLatLngs(updated))
          })
          handle.on('dragend', () => {
            const point = handle.getLatLng()
            const updated = vertices.map((entry, pointIndex) =>
              pointIndex === index
                ? ([point.lng, point.lat] as GeoPosition)
                : entry,
            )
            propsRef.current.onAreaChange(cleanPolygon(updated))
          })
        }
      })
    }

    if (
      props.interactionMode === 'area' &&
      props.areaShape === 'RECTANGLE' &&
      closed
    ) {
      const center = L.polygon(toLatLngs(ring)).getBounds().getCenter()
      const centerHandle = L.marker(center, {
        icon: circleCenterIcon,
        draggable: true,
        title: 'Move rectangle',
        zIndexOffset: 1000,
      }).addTo(overlays)
      centerHandle.on('click', stopMapEvent)
      const cornerHandles: L.Marker[] = []
      centerHandle.on('drag', () => {
        const moved = centerHandle.getLatLng()
        const dx = moved.lng - center.lng
        const dy = moved.lat - center.lat
        const next = vertices.map(([x, y]) => [x + dx, y + dy] as GeoPosition)
        areaLayer?.setLatLngs(toLatLngs(next))
        cornerHandles.forEach((handle, index) => handle.setLatLng([next[index][1], next[index][0]]))
      })
      centerHandle.on('dragend', () => {
        const moved = centerHandle.getLatLng()
        const dx = moved.lng - center.lng
        const dy = moved.lat - center.lat
        propsRef.current.onAreaChange(
          cleanPolygon(vertices.map(([x, y]) => [x + dx, y + dy])),
        )
      })
      vertices.forEach(([longitude, latitude], index) => {
        const handle = L.marker([latitude, longitude], {
          icon: handleIcon(props.selectedVertex === index),
          draggable: true,
          title: `Resize rectangle corner ${index + 1}`,
          zIndexOffset: 900,
        }).addTo(overlays)
        cornerHandles.push(handle)
        handle.on('click', stopMapEvent)
        handle.on('click', () => propsRef.current.onSelectVertex(index))
        const resizedArea = () => {
          const point = handle.getLatLng()
          return rectangleCoverageArea(vertices[(index + 2) % vertices.length], [point.lng, point.lat])
        }
        handle.on('drag', () => {
          const next = resizedArea()
          areaLayer?.setLatLngs(toLatLngs(next.coordinates[0]))
          centerHandle.setLatLng(L.latLngBounds(toLatLngs(next.coordinates[0])).getCenter())
          // Adjacent handles stay aligned with the rectangle while dragging.
          const point = handle.getLatLng()
          cornerHandles.forEach((corner, cornerIndex) => {
            if (cornerIndex === index) return
            const original = vertices[cornerIndex]
            corner.setLatLng([
              original[1] === vertices[index][1] ? point.lat : original[1],
              original[0] === vertices[index][0] ? point.lng : original[0],
            ])
          })
        })
        handle.on('dragend', () => {
          propsRef.current.onAreaChange(resizedArea())
        })
      })
    }

    if (props.interactionMode === 'area' && props.areaShape === 'CIRCLE') {
      const center = props.circleCenter ?? selectedCenter(props.area)
      if (center) {
        const centerHandle = L.marker([center[1], center[0]], {
          icon: circleCenterIcon,
          draggable: true,
          title: 'Move circle center',
          zIndexOffset: 1000,
        }).addTo(overlays)
        centerHandle.on('click', (event) => {
          stopMapEvent(event)
          propsRef.current.onSelectVertex(0)
        })
        centerHandle.on('drag', () => {
          const moved = centerHandle.getLatLng()
          areaLayer?.setLatLngs(toLatLngs(circleCoverageArea([moved.lng, moved.lat], propsRef.current.radiusM).coordinates[0]))
        })
        centerHandle.on('dragend', () => {
          const moved = centerHandle.getLatLng()
          const nextCenter: GeoPosition = [moved.lng, moved.lat]
          propsRef.current.onAreaChange(
            circleCoverageArea(nextCenter, propsRef.current.radiusM),
            nextCenter,
          )
        })
      }
    }

    // Auto-zoom & center whenever a NEW location is geocoded/selected OR a NEW closed area is drawn.
    // Fixes the legacy bug where `hasCenteredOnSelection` stayed `true` forever after the first search.
    const locationKey = validLocation ? `${lat.toFixed(6)},${lng.toFixed(6)}` : null
    const areaKey =
      props.area && closed && ring.length >= 4
        ? `${ring.length}:${ring[0][0].toFixed(5)},${ring[0][1].toFixed(5)}:${ring[Math.floor(ring.length / 2)][0].toFixed(5)},${ring[Math.floor(ring.length / 2)][1].toFixed(5)}`
        : null

    const areaChanged = Boolean(areaKey && areaKey !== lastCenteredAreaKey.current)
    const locationChanged = Boolean(locationKey && locationKey !== lastCenteredLocationKey.current)

    if (areaChanged && props.area && closed && ring.length >= 4) {
      const bounds = L.latLngBounds(toLatLngs(ring))
      if (bounds.isValid()) {
        instance.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 })
      }
      lastCenteredAreaKey.current = areaKey
      if (locationKey) lastCenteredLocationKey.current = locationKey
    } else if (locationChanged && validLocation) {
      if (props.area && closed && ring.length >= 4) {
        const bounds = L.latLngBounds(toLatLngs(ring))
        if (bounds.isValid()) instance.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 })
        else instance.setView([lat, lng], 16)
      } else {
        instance.setView([lat, lng], 16)
      }
      lastCenteredLocationKey.current = locationKey
    }
  }, [
    mapReady,
    props.latitude,
    props.longitude,
    props.locationSelected,
    props.areaShape,
    props.area,
    props.referenceArea,
    props.circleCenter,
    props.radiusM,
    props.interactionMode,
    props.selectedVertex,
  ])

  const itemLayer = props.itemLayer
  const itemLayerKey = itemLayer
    ? JSON.stringify([
        itemLayer.items.map((item) => [
          item.id,
          item.index,
          item.pin,
          item.footprint?.coordinates,
          item.pinInvalid,
          item.footprintInvalid,
          item.areaLabel,
        ]),
        itemLayer.selectedId,
        itemLayer.draftVertices,
        itemLayer.draftAreaLabel,
      ])
    : ''

  useEffect(() => {
    const group = itemGroup.current
    const layer = propsRef.current.itemLayer
    if (!mapReady || !group) return
    group.clearLayers()
    if (!layer) return
    for (const item of layer.items) {
      const selected = item.id === layer.selectedId
      const color = item.footprintInvalid ? '#d92d20' : selected ? '#1565e8' : '#f97316'
      if (item.footprint) {
        const outline = L.polygon(toLatLngs(item.footprint.coordinates[0]), {
          color,
          weight: selected ? 4 : 3,
          fillColor: color,
          fillOpacity: selected ? 0.3 : 0.2,
          className: 'ms-footprint',
        }).addTo(group)
        outline.bindTooltip(`${item.index}. ${item.areaLabel}`, {
          permanent: true,
          direction: 'center',
          className: 'ms-area-label',
        })
        outline.on('click', (event) => {
          if (propsRef.current.interactionMode === 'footprint' || propsRef.current.interactionMode === 'pin') return
          stopMapEvent(event)
          propsRef.current.itemLayer?.onSelectItem(item.id)
        })
      }
      if (item.pin) {
        const marker = L.marker([item.pin[1], item.pin[0]], {
          icon: L.divIcon({
            className: `iq-pin${selected ? ' is-selected' : ''}${item.pinInvalid ? ' is-invalid' : ''}`,
            html: `<span><b>${item.index}</b></span>`,
            iconSize: [30, 38],
            iconAnchor: [15, 38],
          }),
          title: item.label,
          keyboard: true,
          zIndexOffset: selected ? 1200 : 800,
        }).addTo(group)
        marker.on('click', (event) => {
          stopMapEvent(event)
          propsRef.current.itemLayer?.onSelectItem(item.id)
        })
      }
    }
    const draft = layer.draftVertices
    if (draft.length > 0) {
      const latLngs = toLatLngs(draft)
      if (draft.length >= 3) {
        L.polygon(latLngs, {
          color: '#1565e8',
          weight: 3,
          dashArray: '6 5',
          fillColor: '#1565e8',
          fillOpacity: 0.12,
          interactive: false,
        })
          .bindTooltip(layer.draftAreaLabel, {
            permanent: true,
            direction: 'center',
            className: 'ms-area-label is-draft',
          })
          .addTo(group)
      } else {
        L.polyline(latLngs, { color: '#1565e8', weight: 3, dashArray: '6 5', interactive: false }).addTo(group)
      }
      draft.forEach(([lng, lat], index) =>
        L.circleMarker([lat, lng], {
          radius: index === 0 && draft.length >= 3 ? 9 : 5,
          color: '#fff',
          weight: 2,
          fillColor: index === 0 ? '#16a34a' : '#1565e8',
          fillOpacity: 1,
          interactive: false,
        }).addTo(group),
      )
    }
  }, [mapReady, itemLayerKey])

  const suggestionLayer = props.suggestionLayer
  const suggestionKey = suggestionLayer
    ? JSON.stringify([
        suggestionLayer.permanentLabels,
        suggestionLayer.items.map((s) => [s.key, s.name, s.taken, s.pin, s.footprint?.coordinates]),
      ])
    : ''

  useEffect(() => {
    const group = suggestionGroup.current
    const layer = propsRef.current.suggestionLayer
    if (!mapReady || !group) return
    group.clearLayers()
    if (!layer) return
    const pick = (suggestion: MapSuggestion) => (event: L.LeafletMouseEvent) => {
      // While drawing an outline or placing a pin, clicks belong to that tool.
      const mode = propsRef.current.interactionMode
      if (suggestion.taken || mode === 'footprint' || mode === 'area') return
      stopMapEvent(event)
      propsRef.current.suggestionLayer?.onPick(suggestion.key)
    }
    for (const suggestion of layer.items) {
      const color = suggestion.taken ? '#94a3b8' : '#0f766e'
      const tooltip = { permanent: layer.permanentLabels, direction: 'center' as const, className: 'ms-suggestion-label' }
      if (suggestion.footprint) {
        L.polygon(toLatLngs(suggestion.footprint.coordinates[0]), {
          color,
          weight: 2,
          dashArray: '5 4',
          fillColor: color,
          fillOpacity: suggestion.taken ? 0.04 : 0.1,
          className: `ms-suggestion${suggestion.taken ? ' is-taken' : ''}`,
          interactive: !suggestion.taken,
        })
          .bindTooltip(suggestion.name, tooltip)
          .on('click', pick(suggestion))
          .addTo(group)
      } else if (suggestion.pin) {
        L.circleMarker([suggestion.pin[1], suggestion.pin[0]], {
          radius: 7,
          color: '#fff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.9,
          className: `ms-suggestion${suggestion.taken ? ' is-taken' : ''}`,
          interactive: !suggestion.taken,
        })
          .bindTooltip(suggestion.name, { ...tooltip, direction: 'top' })
          .on('click', pick(suggestion))
          .addTo(group)
      }
    }
  }, [mapReady, suggestionKey])

  // Bridge for MiMi GeoAI autonomous map commands (layer switch, zoom, pan, fitBounds)
  // Operates directly on the existing Leaflet map instance without creating any second map UI.
  useEffect(() => {
    if (!mapReady) return
    const handleMapCommand = (rawEvent: Event) => {
      const detail = (rawEvent as CustomEvent<{
        type?: string
        layer?: 'street' | 'satellite'
        delta?: number
        dx?: number
        dy?: number
        latitude?: number
        longitude?: number
        zoom?: number
      }>).detail
      const instance = map.current
      if (!instance || !detail?.type) return

      if (detail.type === 'set_map_layer' && baseLayers.current) {
        const { street, satellite } = baseLayers.current
        if (detail.layer === 'satellite') {
          if (instance.hasLayer(street)) instance.removeLayer(street)
          if (!instance.hasLayer(satellite)) satellite.addTo(instance)
        } else {
          if (instance.hasLayer(satellite)) instance.removeLayer(satellite)
          if (!instance.hasLayer(street)) street.addTo(instance)
        }
        return
      }

      if (detail.type === 'zoom_delta' && typeof detail.delta === 'number') {
        const nextZoom = Math.max(10, Math.min(19, instance.getZoom() + detail.delta))
        instance.setZoom(nextZoom, { animate: true })
        return
      }

      if (detail.type === 'pan_by') {
        instance.panBy([detail.dx ?? 0, detail.dy ?? 0], { animate: true })
        return
      }

      if (detail.type === 'focus_coords' && typeof detail.latitude === 'number' && typeof detail.longitude === 'number') {
        instance.setView([detail.latitude, detail.longitude], detail.zoom ?? 16, { animate: true })
        return
      }

      if (detail.type === 'fit_area') {
        const current = propsRef.current
        const ring = current.area?.coordinates[0] ?? []
        if (ring.length >= 4) {
          const bounds = L.latLngBounds(toLatLngs(ring))
          if (bounds.isValid()) {
            instance.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 })
            return
          }
        }
        const lat = Number(current.latitude)
        const lng = Number(current.longitude)
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          instance.setView([lat, lng], 16, { animate: true })
        }
      }
    }

    window.addEventListener('mimi:map-command', handleMapCommand)
    return () => window.removeEventListener('mimi:map-command', handleMapCommand)
  }, [mapReady])

  return (
    <div className="co-area-map-shell" onClickCapture={handleMapClick}>
      <div
        ref={container}
        className={[
          'co-area-map',
          props.interactionMode === 'area' ||
          props.interactionMode === 'pin' ||
          props.interactionMode === 'footprint'
            ? 'is-drawing'
            : '',
          props.interactionMode === 'area' && props.areaShape === 'RECTANGLE'
            ? 'is-rectangle-drawing'
            : '',
          tilesFailed ? 'has-tile-error' : '',
          attributionOpen ? 'has-attribution-open' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        role="region"
        aria-label={props.label}
      />
      <button
        type="button"
        className="co-area-map-attribution-toggle"
        aria-label={props.attributionLabel}
        aria-expanded={attributionOpen}
        title={props.attributionLabel}
        onClick={() => setAttributionOpen((open) => !open)}
      >
        <span aria-hidden="true">ⓘ</span>
      </button>
      {props.interactionMode === 'area' && (
        <div
          className="co-area-map-edit-tools"
          role="group"
          aria-label={props.label}
        >
          <Button
            icon={<UndoOutlined />}
            aria-label={props.undoLabel}
            title={props.undoLabel}
            disabled={!props.canUndo && !props.onUnavailableTool}
            onClick={() => (props.canUndo ? props.onUndo() : props.onUnavailableTool?.('undo'))}
          />
          <Button
            icon={<RedoOutlined />}
            aria-label={props.redoLabel}
            title={props.redoLabel}
            disabled={!props.canRedo && !props.onUnavailableTool}
            onClick={() => (props.canRedo ? props.onRedo() : props.onUnavailableTool?.('redo'))}
          />
          <Button
            danger
            icon={<DeleteOutlined />}
            aria-label={props.deleteAreaLabel}
            title={props.deleteAreaLabel}
            disabled={!props.canDeleteArea && !props.onUnavailableTool}
            onClick={() => (props.canDeleteArea ? props.onDeleteArea() : props.onUnavailableTool?.('delete'))}
          />
        </div>
      )}
      {tilesFailed && (
        <div className="co-area-map-error" role="status">
          {props.tileErrorLabel}
        </div>
      )}
      {mapReady && !tilesLoaded && !tilesFailed && (
        <div className="co-area-map-loading" role="status">
          {props.tileLoadingLabel}
        </div>
      )}
    </div>
  )
}

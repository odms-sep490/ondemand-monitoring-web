import { useRef, useState } from 'react'

import { env } from '../../../../../config/env'
import { useI18n } from '../../../../../shared/i18n'
import { isLocationInsideCoverageArea } from '../../../../../shared/lib/serviceArea'
import {
  circleCoverageArea,
  closeCoverageRing,
  coverageAreaMetrics,
  isValidCoverageArea,
  rectangleCoverageArea,
} from '../../../lib/createOrder/coverageGeometry'
import type {
  CoverageAreaGeometry,
  CoverageAreaShape,
  FormState,
  GeoPosition,
  UpdateField,
} from '../../../lib/createOrder/types'
import { monitoringAreaMessages } from '../components/MonitoringArea.messages'
import type { MapInteractionMode } from '../components/MonitoringAreaMap'

type GeocodeResult = {
  latitude: number
  longitude: number
  displayName?: string
}

type ApiResponse<T> = {
  success?: boolean
  message?: string
  data?: T
}

function isPolygonShape(shape: CoverageAreaShape) {
  return shape === 'POLYGON' || shape === 'FREEHAND'
}

export type AreaSnapshot = {
  shape: CoverageAreaShape
  area: CoverageAreaGeometry | null
  center: GeoPosition | null
  radiusM: number
}

/**
 * Location search, reverse geocoding and monitoring-area editing (shape, vertices, undo/redo) shared by the
 * area-only editors (legacy request form, location correction) and the merged area + items step.
 */
export function useLocationEditor(form: FormState, update: UpdateField) {
  const { t } = useI18n(monitoringAreaMessages)
  const [locatingAddress, setLocatingAddress] = useState(false)
  const [locatingDevice, setLocatingDevice] = useState(false)
  const [addressLookupError, setAddressLookupError] = useState<string | null>(
    null,
  )
  const [interactionMode, setInteractionMode] =
    useState<MapInteractionMode>('location')
  const [addVertexMode, setAddVertexMode] = useState(false)
  const [selectedVertex, setSelectedVertex] = useState<number | null>(null)
  const reverseLookupId = useRef(0)
  const history = useRef<{
    undo: AreaSnapshot[]
    redo: AreaSnapshot[]
  }>({ undo: [], redo: [] })

  const latitude = Number(form.latitude)
  const longitude = Number(form.longitude)
  const validCoordinates =
    form.latitude.trim() !== '' &&
    form.longitude.trim() !== '' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  const locationSelected =
    validCoordinates &&
    form.locationStatus === 'confirmed' &&
    Boolean(form.locationConfirmedAt)
  const coordinateLabel = validCoordinates
    ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
    : ''
  const selectedLocationLabel =
    form.normalizedAddress.trim() ||
    (locationSelected ? `${t.coordinatesLabel}: ${coordinateLabel}` : '')
  const metrics = coverageAreaMetrics(form.coverageArea)
  const areaValid = isValidCoverageArea(form.coverageArea)
  const locationOutsideArea =
    areaValid &&
    validCoordinates &&
    locationSelected &&
    !isLocationInsideCoverageArea({ latitude, longitude }, form.coverageArea)
  const hasClosedArea = (() => {
    const ring = form.coverageArea?.coordinates[0]
    const first = ring?.[0]
    const last = ring?.at(-1)
    return Boolean(
      first &&
      last &&
      Math.abs(first[0] - last[0]) < 1e-8 &&
      Math.abs(first[1] - last[1]) < 1e-8,
    )
  })()
  const circleCenter = form.coverageAreaCenter

  function snapshot(): AreaSnapshot {
    return {
      shape: form.coverageAreaShape,
      area: form.coverageArea,
      center: form.coverageAreaCenter,
      radiusM: form.radiusM,
    }
  }

  function applyArea(next: AreaSnapshot) {
    update('coverageAreaShape', next.shape)
    update('coverageArea', next.area)
    update('coverageAreaCenter', next.center)
    update('radiusM', next.radiusM)
    setSelectedVertex(null)
  }

  function commitArea(next: AreaSnapshot) {
    const current = snapshot()
    if (JSON.stringify(current) === JSON.stringify(next)) return
    history.current.undo = [...history.current.undo.slice(-29), current]
    history.current.redo = []
    applyArea(next)
  }

  function undoArea() {
    const previous = history.current.undo.pop()
    if (!previous) return
    history.current.redo.push(snapshot())
    applyArea(previous)
  }

  function redoArea() {
    const next = history.current.redo.pop()
    if (!next) return
    history.current.undo.push(snapshot())
    applyArea(next)
  }

  async function reverseGeocode(latitudeValue: number, longitudeValue: number) {
    const lookupId = reverseLookupId.current + 1
    reverseLookupId.current = lookupId
    update('latitude', latitudeValue.toFixed(7))
    update('longitude', longitudeValue.toFixed(7))
    update('address', '')
    update('normalizedAddress', '')
    update('locationSource', 'map')
    update('locationConfirmedAt', '')
    update('locationStatus', 'resolving')
    setAddressLookupError(null)

    const confirmCoordinateFallback = () => {
      update('address', '')
      update('normalizedAddress', '')
      update('locationConfirmedAt', new Date().toISOString())
      update('locationStatus', 'confirmed')
      setAddressLookupError(t.reverseFallback)
    }

    try {
      const params = new URLSearchParams({
        latitude: latitudeValue.toFixed(7),
        longitude: longitudeValue.toFixed(7),
      })
      const response = await fetch(
        `${env.apiBaseUrl}/api/geocoding/reverse?${params.toString()}`,
        {
          headers: { Accept: 'application/json' },
          credentials: 'include',
        },
      )
      const payload = (await response
        .json()
        .catch(() => null)) as ApiResponse<GeocodeResult> | null
      if (lookupId !== reverseLookupId.current) return
      if (!response.ok || payload?.success === false) {
        confirmCoordinateFallback()
        return
      }
      const address = payload?.data?.displayName?.trim()
      if (address) {
        update('address', address)
        update('normalizedAddress', address)
        update('locationConfirmedAt', new Date().toISOString())
        update('locationStatus', 'confirmed')
      } else {
        confirmCoordinateFallback()
      }
    } catch (error) {
      if (lookupId !== reverseLookupId.current) return
      console.error('[CreateRequestMap] Reverse geocoding failed', error)
      confirmCoordinateFallback()
    }
  }

  async function locateAddress() {
    const query = form.address.trim()
    if (!query || locatingAddress) return
    setLocatingAddress(true)
    setAddressLookupError(null)
    update('locationSource', 'search')
    update('locationStatus', 'resolving')
    update('locationConfirmedAt', '')
    try {
      const params = new URLSearchParams({ q: query })
      const response = await fetch(
        `${env.apiBaseUrl}/api/geocoding/search?${params.toString()}`,
        {
          headers: { Accept: 'application/json' },
          credentials: 'include',
        },
      )
      const payload = (await response
        .json()
        .catch(() => null)) as ApiResponse<GeocodeResult> | null
      if (!response.ok || payload?.success === false || !payload?.data) {
        if (response.status === 404 || payload?.success === false) {
          setAddressLookupError(t.notFound)
          update('locationStatus', 'error')
          return
        }
        throw new Error(payload?.message ?? `HTTP ${response.status}`)
      }
      const lat = Number(payload.data.latitude)
      const lng = Number(payload.data.longitude)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setAddressLookupError(t.notFound)
        update('locationStatus', 'error')
        return
      }
      const resolvedAddress = payload.data.displayName?.trim() ?? ''
      update('latitude', lat.toFixed(7))
      update('longitude', lng.toFixed(7))
      update('address', resolvedAddress)
      update('normalizedAddress', resolvedAddress)
      update('locationSource', 'search')
      update('locationConfirmedAt', new Date().toISOString())
      update('locationStatus', 'confirmed')
      setAddressLookupError(resolvedAddress ? null : t.reverseFallback)
    } catch (error) {
      console.error('[CreateRequestMap] Address geocoding failed', error)
      setAddressLookupError(
        error instanceof Error ? error.message : t.addressLookupFailed,
      )
      update('locationStatus', 'error')
    } finally {
      setLocatingAddress(false)
    }
  }

  function chooseDeviceLocation() {
    if (!navigator.geolocation) {
      setAddressLookupError(t.geolocationUnavailable)
      return
    }
    setLocatingDevice(true)
    setAddressLookupError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocatingDevice(false)
        setInteractionMode('location')
        void reverseGeocode(position.coords.latitude, position.coords.longitude)
      },
      () => {
        setLocatingDevice(false)
        setAddressLookupError(t.geolocationFailed)
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    )
  }

  function confirmManualCoordinates() {
    if (!validCoordinates) return
    setInteractionMode('location')
    void reverseGeocode(latitude, longitude)
  }

  function selectShape(shape: Exclude<CoverageAreaShape, ''>) {
    setInteractionMode('area')
    setAddVertexMode(false)
    setAddressLookupError(null)
    if (shape !== form.coverageAreaShape) {
      commitArea({ shape, area: null, center: null, radiusM: form.radiusM })
    }
  }

  function changeRadius(radius: number) {
    const nextRadius = Math.min(1500, Math.max(100, radius))
    const nextArea = circleCenter
      ? circleCoverageArea(circleCenter, nextRadius)
      : form.coverageArea
    commitArea({
      shape: 'CIRCLE',
      area: nextArea,
      center: circleCenter,
      radiusM: nextRadius,
    })
  }

  function insertVertex(position: GeoPosition) {
    const ring = form.coverageArea?.coordinates[0]
    if (!ring || !isValidCoverageArea(form.coverageArea)) return
    const vertices = ring.slice(0, -1)
    const meanLat =
      vertices.reduce((sum, point) => sum + point[1], 0) / vertices.length
    const project = ([lng, lat]: GeoPosition): GeoPosition => [
      lng * Math.cos((meanLat * Math.PI) / 180),
      lat,
    ]
    const point = project(position)
    let insertAfter = 0
    let shortestDistance = Number.POSITIVE_INFINITY
    for (let index = 0; index < vertices.length; index += 1) {
      const first = project(vertices[index])
      const second = project(vertices[(index + 1) % vertices.length])
      const dx = second[0] - first[0]
      const dy = second[1] - first[1]
      const lengthSquared = dx * dx + dy * dy || 1
      const fraction = Math.max(
        0,
        Math.min(
          1,
          ((point[0] - first[0]) * dx + (point[1] - first[1]) * dy) /
            lengthSquared,
        ),
      )
      const distance = Math.hypot(
        point[0] - (first[0] + fraction * dx),
        point[1] - (first[1] + fraction * dy),
      )
      if (distance < shortestDistance) {
        shortestDistance = distance
        insertAfter = index
      }
    }
    const nextVertices = [...vertices]
    nextVertices.splice(insertAfter + 1, 0, position)
    commitArea({
      ...snapshot(),
      area: { type: 'Polygon', coordinates: [closeCoverageRing(nextVertices)] },
    })
    setAddVertexMode(false)
  }

  function removeSelectedVertex() {
    if (
      selectedVertex == null ||
      !isPolygonShape(form.coverageAreaShape) ||
      !form.coverageArea
    ) {
      return
    }
    const vertices = form.coverageArea.coordinates[0].slice(0, -1)
    const nextVertices = vertices.filter((_, index) => index !== selectedVertex)
    commitArea({
      ...snapshot(),
      area:
        nextVertices.length >= 3
          ? { type: 'Polygon', coordinates: [closeCoverageRing(nextVertices)] }
          : null,
    })
  }

  function moveSelectedPoint(direction: 'north' | 'east' | 'south' | 'west') {
    if (selectedVertex == null || !form.coverageArea) return
    const ring = form.coverageArea.coordinates[0]
    const vertices = ring.slice(0, -1)
    const point =
      form.coverageAreaShape === 'CIRCLE'
        ? circleCenter
        : vertices[selectedVertex]
    if (!point) return
    const latitudeStep = 10 / 111_320
    const longitudeStep =
      10 / (111_320 * Math.max(0.01, Math.cos((point[1] * Math.PI) / 180)))
    const [deltaLongitude, deltaLatitude] =
      direction === 'north'
        ? [0, latitudeStep]
        : direction === 'south'
          ? [0, -latitudeStep]
          : direction === 'east'
            ? [longitudeStep, 0]
            : [-longitudeStep, 0]
    const moved: GeoPosition = [
      point[0] + deltaLongitude,
      point[1] + deltaLatitude,
    ]

    if (form.coverageAreaShape === 'CIRCLE') {
      commitArea({
        ...snapshot(),
        center: moved,
        area: circleCoverageArea(moved, form.radiusM),
      })
      return
    }
    if (form.coverageAreaShape === 'RECTANGLE') {
      const next = vertices.map((entry, index) =>
        index === selectedVertex ? moved : entry,
      )
      const west = Math.min(...next.map((entry) => entry[0]))
      const east = Math.max(...next.map((entry) => entry[0]))
      const south = Math.min(...next.map((entry) => entry[1]))
      const north = Math.max(...next.map((entry) => entry[1]))
      commitArea({
        ...snapshot(),
        area: rectangleCoverageArea([west, south], [east, north]),
      })
      return
    }

    const next = vertices.map((entry, index) =>
      index === selectedVertex ? moved : entry,
    )
    commitArea({
      ...snapshot(),
      area: { type: 'Polygon', coordinates: [closeCoverageRing(next)] },
    })
  }

  function clearLocation() {
    reverseLookupId.current += 1
    update('address', '')
    update('normalizedAddress', '')
    update('locationConfirmedAt', '')
    update('locationSource', '')
    update('locationStatus', 'unconfirmed')
    setAddressLookupError(null)
    setInteractionMode('location')
  }


  return {
    t,
    locatingAddress,
    locatingDevice,
    addressLookupError,
    interactionMode,
    setInteractionMode,
    addVertexMode,
    setAddVertexMode,
    selectedVertex,
    setSelectedVertex,
    history,
    latitude,
    longitude,
    validCoordinates,
    locationSelected,
    coordinateLabel,
    selectedLocationLabel,
    metrics,
    areaValid,
    locationOutsideArea,
    hasClosedArea,
    circleCenter,
    snapshot,
    commitArea,
    undoArea,
    redoArea,
    reverseGeocode,
    locateAddress,
    chooseDeviceLocation,
    confirmManualCoordinates,
    selectShape,
    changeRadius,
    insertVertex,
    removeSelectedVertex,
    moveSelectedPoint,
    clearLocation,
  }
}

export type AreaEditor = ReturnType<typeof useLocationEditor>

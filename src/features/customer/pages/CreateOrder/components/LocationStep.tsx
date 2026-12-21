import { Button } from 'antd'
import {
  AimOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import { useI18n } from '../../../../../shared/i18n'
import {
  HCMC_SERVICE_CENTER,
  operatingAreaPolygonLatLngs,
  isInsideOperatingArea,
} from '../../../../../shared/lib/serviceArea'
import type {
  CoverageAreaShape,
  FormErrors,
  FormState,
  UpdateField,
} from '../../../lib/createOrder/types'
import { FormField } from '../../../components/common/ui'
import { CoverageMetricInfo } from '../../../../../shared/components/coverage/CoverageMetricInfo'
import {
  formatAreaM2,
  formatLengthM,
} from '../../../lib/createOrder/coverageGeometry'
import { MonitoringAreaMap } from './MonitoringAreaMap'
import { useLocationEditor } from '../hooks/useLocationEditor'
import { locationStepMessages } from './LocationStep.messages'

type Props = {
  form: FormState
  errors: FormErrors
  update: UpdateField
}

function isPolygonShape(shape: CoverageAreaShape) {
  return shape === 'POLYGON' || shape === 'FREEHAND'
}

export function RealLocationMap({
  latitude,
  longitude,
  radiusM,
  label,
  labels,
  onPick,
  cameraRequest = 0,
}: {
  latitude: string
  longitude: string
  radiusM: number
  label: string
  labels: { street: string; satellite: string }
  onPick: (latitude: number, longitude: number) => void
  cameraRequest?: number
}) {
  const { t } = useI18n(locationStepMessages)
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const circle = useRef<L.Circle | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const serviceArea = useRef<L.Polygon | null>(null)
  const baseLayers = useRef<{ street: L.Layer; satellite: L.Layer } | null>(
    null,
  )
  const layersControl = useRef<L.Control.Layers | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const onPickRef = useRef(onPick)
  const [tilesFailed, setTilesFailed] = useState(false)
  const loadedTileCount = useRef(0)
  onPickRef.current = onPick

  function markTileLoaded() {
    loadedTileCount.current += 1
    setTilesFailed(false)
  }

  function markTileFailed(kind: string, event: L.TileErrorEvent) {
    const tile = event.tile as HTMLImageElement | undefined
    console.warn(`[CreateRequestMap] ${kind} tile failed to load`, {
      url: tile?.src,
      coords: event.coords,
      error: event.error,
    })
    if (loadedTileCount.current === 0) {
      setTilesFailed(true)
    }
  }

  useLayoutEffect(() => {
    if (!container.current) return
    const instance = L.map(container.current, {
      zoomControl: true,
      attributionControl: false,
      layers: [],
    }).setView(
      [HCMC_SERVICE_CENTER.latitude, HCMC_SERVICE_CENTER.longitude],
      12,
    )

    const streetFallbackLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
        crossOrigin: true,
      },
    )
      .on('tileload', markTileLoaded)
      .on('tileerror', (event: L.TileErrorEvent) =>
        markTileFailed('Street fallback', event),
      )

    const osmLayer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
        crossOrigin: true,
      },
    )
      .on('tileload', markTileLoaded)
      .on('tileerror', (event: L.TileErrorEvent) =>
        markTileFailed('Map', event),
      )

    const streetLayer = L.layerGroup([streetFallbackLayer, osmLayer]).addTo(
      instance,
    )

    const satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
        crossOrigin: true,
      },
    )
      .on('tileload', markTileLoaded)
      .on('tileerror', (event: L.TileErrorEvent) =>
        markTileFailed('Satellite', event),
      )

    baseLayers.current = { street: streetLayer, satellite: satelliteLayer }
    setMapReady(true)

    serviceArea.current = L.polygon(operatingAreaPolygonLatLngs(), {
      color: '#16a34a',
      fillColor: '#22c55e',
      fillOpacity: 0.08,
      weight: 2,
    }).addTo(instance)

    instance.on('click', (event: L.LeafletMouseEvent) => {
      onPickRef.current(event.latlng.lat, event.latlng.lng)
    })
    instance.on('baselayerchange', () => {
      loadedTileCount.current = 0
      setTilesFailed(false)
    })
    map.current = instance
    const refreshMapSize = () => {
      if (!container.current || !map.current) return
      if (
        container.current.clientWidth === 0 ||
        container.current.clientHeight === 0
      )
        return
      instance.invalidateSize({ animate: false, pan: false })
      instance.eachLayer((layer) => {
        if (layer instanceof L.TileLayer) layer.redraw()
      })
    }
    const refreshTimers = [0, 100, 300, 800].map((delay) =>
      window.setTimeout(refreshMapSize, delay),
    )
    const readyRefresh = () => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(refreshMapSize)
      })
    }
    instance.whenReady(readyRefresh)
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            window.requestAnimationFrame(refreshMapSize)
          })
    resizeObserver?.observe(container.current)
    if (container.current.parentElement) {
      resizeObserver?.observe(container.current.parentElement)
    }
    window.addEventListener('resize', refreshMapSize)
    return () => {
      refreshTimers.forEach((timer) => window.clearTimeout(timer))
      window.removeEventListener('resize', refreshMapSize)
      resizeObserver?.disconnect()
      instance.remove()
      map.current = null
      circle.current = null
      marker.current = null
      serviceArea.current = null
      baseLayers.current = null
      layersControl.current = null
      setMapReady(false)
    }
  }, [])

  // Re-create the layer switcher when the UI language changes so its labels follow it.
  useEffect(() => {
    if (!mapReady || !map.current || !baseLayers.current) return
    layersControl.current?.remove()
    layersControl.current = L.control
      .layers(
        {
          [labels.street]: baseLayers.current.street,
          [labels.satellite]: baseLayers.current.satellite,
        },
        undefined,
        { position: 'topright', collapsed: false },
      )
      .addTo(map.current)
  }, [mapReady, labels.street, labels.satellite])

  useEffect(() => {
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (
      !map.current ||
      !latitude ||
      !longitude ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    )
      return
    const center: L.LatLngExpression = [lat, lng]
    if (marker.current) {
      marker.current.setLatLng(center)
    } else {
      marker.current = L.marker(center).addTo(map.current)
    }
    if (circle.current) {
      circle.current.setLatLng(center).setRadius(radiusM)
    } else {
      circle.current = L.circle(center, {
        radius: radiusM,
        color: '#1565e8',
        fillColor: '#1565e8',
        fillOpacity: 0.14,
      }).addTo(map.current)
    }
  }, [latitude, longitude, radiusM])

  useEffect(() => {
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (!map.current || !Number.isFinite(lat) || !Number.isFinite(lng)) return
    map.current.setView([lat, lng], 16)
  }, [cameraRequest])

  const lat = Number(latitude)
  const lng = Number(longitude)
  const invalidCoordinates =
    Boolean(latitude || longitude) &&
    (!Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180)
  const outsideServiceArea =
    !invalidCoordinates &&
    Boolean(latitude && longitude) &&
    !isInsideOperatingArea({ latitude: lat, longitude: lng })

  return (
    <div className="co-real-map-wrap">
      <div
        ref={container}
        className={`co-real-map${tilesFailed ? ' has-tile-fallback' : ''}`}
        role="region"
        aria-label={label}
        aria-describedby="co-map-instructions"
      />
      {invalidCoordinates ? (
        <div className="co-real-map-notice">{t.invalidCoordinates}</div>
      ) : null}
      {outsideServiceArea ? (
        <div className="co-real-map-notice">{t.outsideServiceArea}</div>
      ) : null}
    </div>
  )
}

/** Customer chooses a WGS84 target, not a point on the Gazebo image. */
export function LocationStep({ form, errors, update }: Props) {
  const {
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
    validCoordinates,
    locationSelected,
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
    clearLocation
  } = useLocationEditor(form, update)
  const shapeOptions: Array<{
    value: Exclude<CoverageAreaShape, ''>
    label: string
  }> = [
    { value: 'FREEHAND', label: t.freehand },
    { value: 'POLYGON', label: t.polygon },
    { value: 'RECTANGLE', label: t.rectangle },
    { value: 'CIRCLE', label: t.circle },
  ]
  // Keep the step's existing location validation visible in this compact panel.
  const displayedLocationError = errors.address

  return (
    <div className="co-area-workspace">
      <section className="co-area-map-column">
        <MonitoringAreaMap
          latitude={form.latitude}
          longitude={form.longitude}
          locationSelected={
            validCoordinates &&
            ((form.locationStatus === 'resolving' &&
              form.locationSource !== 'search') ||
              (form.locationStatus === 'confirmed' &&
                Boolean(form.locationConfirmedAt)))
          }
          areaShape={form.coverageAreaShape}
          area={form.coverageArea}
          circleCenter={circleCenter}
          radiusM={form.radiusM}
          interactionMode={interactionMode}
          addVertexMode={addVertexMode}
          selectedVertex={selectedVertex}
          label={t.mapLabel}
          streetLabel={t.street}
          satelliteLabel={t.satellite}
          tileErrorLabel={t.tileError}
          tileLoadingLabel={t.tileLoading}
          attributionLabel={t.attributionLabel}
          undoLabel={t.undo}
          redoLabel={t.redo}
          deleteAreaLabel={t.deleteArea}
          canUndo={history.current.undo.length > 0}
          canRedo={history.current.redo.length > 0}
          canDeleteArea={Boolean(form.coverageArea)}
          onPickLocation={(lat, lng) => {
            setInteractionMode('location')
            void reverseGeocode(lat, lng)
          }}
          onAreaChange={(area, nextCenter) =>
            commitArea({
              ...snapshot(),
              area,
              center:
                nextCenter === undefined ? form.coverageAreaCenter : nextCenter,
            })
          }
          onSelectVertex={(index) => setSelectedVertex(index)}
          onAddVertex={insertVertex}
          onUndo={undoArea}
          onRedo={redoArea}
          onDeleteArea={() =>
            commitArea({ ...snapshot(), area: null, center: null })
          }
        />
        <div className="co-area-map-tools">
          <span className={`co-area-mode is-${interactionMode}`} role="status">
            {interactionMode === 'location' ? t.mapModeLocation : t.mapModeArea}
          </span>
          <Button
            icon={<AimOutlined />}
            loading={locatingDevice}
            onClick={chooseDeviceLocation}
          >
            {t.locateDevice}
          </Button>
        </div>
      </section>

      <aside className="co-area-side-panel">
        <section
          className="co-area-card"
          aria-labelledby="co-area-location-title"
        >
          <header className="co-area-card-heading">
            <span className="co-area-step-number">1</span>
            <h2 id="co-area-location-title">{t.locationTitle}</h2>
          </header>
          <div className="co-area-search-row">
            <FormField
              id="co-address"
              label={t.addressLabel}
              required
              error={displayedLocationError}
            >
              <div className="co-area-search-control">
                <input
                  id="co-address"
                  className="co-input"
                  type="search"
                  autoComplete="off"
                  value={form.address}
                  aria-required="true"
                  aria-invalid={Boolean(displayedLocationError)}
                  aria-describedby={
                    displayedLocationError ? 'co-address-error' : undefined
                  }
                  onChange={(event) => {
                    update('address', event.target.value)
                    update('normalizedAddress', '')
                    update('locationConfirmedAt', '')
                    update(
                      'locationStatus',
                      event.target.value.trim() ? 'stale' : 'unconfirmed',
                    )
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void locateAddress()
                    }
                  }}
                  placeholder={t.locationPlaceholder}
                />
                <Button
                  type="primary"
                  icon={<SearchOutlined />}
                  loading={locatingAddress}
                  disabled={!form.address.trim() || locatingAddress}
                  aria-label={t.search}
                  onClick={() => void locateAddress()}
                >
                  {t.search}
                </Button>
              </div>
            </FormField>
          </div>
          {addressLookupError && (
            <p className="co-area-inline-status is-info" role="status">
              {addressLookupError}
            </p>
          )}
          <div className="co-area-selected-location">
            <EnvironmentOutlined aria-hidden="true" />
            <div>
              <strong>
                {locationSelected ? t.selectedLocation : t.locationEmpty}
              </strong>
              <span>
                {selectedLocationLabel ||
                  (form.locationStatus === 'resolving'
                    ? t.resolving
                    : t.locationNeedsConfirm)}
              </span>
            </div>
            {locationSelected && (
              <button
                type="button"
                className="co-area-icon-button"
                aria-label={t.locationEmpty}
                title={t.locationEmpty}
                onClick={clearLocation}
              >
                ×
              </button>
            )}
          </div>
          <div className="co-area-location-actions">
            <Button
              type={interactionMode === 'location' ? 'primary' : 'default'}
              icon={<AimOutlined />}
              onClick={() => {
                setInteractionMode('location')
                setAddVertexMode(false)
              }}
            >
              {t.changeLocation}
            </Button>
            <details
              className="co-area-coordinates"
              open={Boolean(errors.latitude || errors.longitude)}
            >
              <summary>{t.advancedCoordinates}</summary>
              <div className="co-area-coordinate-fields">
                <FormField
                  id="co-lat"
                  label={t.latitudeLabel}
                  error={errors.latitude}
                >
                  <input
                    id="co-lat"
                    className="co-input"
                    type="number"
                    min={-90}
                    max={90}
                    step="any"
                    inputMode="decimal"
                    value={form.latitude}
                    aria-invalid={Boolean(errors.latitude)}
                    aria-describedby={
                      errors.latitude ? 'co-lat-error' : undefined
                    }
                    onChange={(event) => {
                      update('latitude', event.target.value)
                      update('locationConfirmedAt', '')
                      update('locationStatus', 'stale')
                    }}
                  />
                </FormField>
                <FormField
                  id="co-lng"
                  label={t.longitudeLabel}
                  error={errors.longitude}
                >
                  <input
                    id="co-lng"
                    className="co-input"
                    type="number"
                    min={-180}
                    max={180}
                    step="any"
                    inputMode="decimal"
                    value={form.longitude}
                    aria-invalid={Boolean(errors.longitude)}
                    aria-describedby={
                      errors.longitude ? 'co-lng-error' : undefined
                    }
                    onChange={(event) => {
                      update('longitude', event.target.value)
                      update('locationConfirmedAt', '')
                      update('locationStatus', 'stale')
                    }}
                  />
                </FormField>
                <Button
                  disabled={!validCoordinates}
                  onClick={confirmManualCoordinates}
                >
                  {t.confirmCoordinates}
                </Button>
              </div>
            </details>
          </div>
        </section>

        <section
          className="co-area-card"
          aria-labelledby="co-area-region-title"
        >
          <header className="co-area-card-heading">
            <span className="co-area-step-number">2</span>
            <h2 id="co-area-region-title">{t.areaTitle}</h2>
          </header>
          <div
            className="co-area-shape-options"
            role="group"
            aria-label={t.areaTitle}
          >
            {shapeOptions.map((option) => (
              <button
                type="button"
                key={option.value}
                disabled={!locationSelected}
                aria-pressed={form.coverageAreaShape === option.value}
                className={`co-area-shape-option${form.coverageAreaShape === option.value ? ' is-active' : ''}`}
                onClick={() => selectShape(option.value)}
              >
                <span
                  className={`co-area-shape-icon is-${option.value.toLowerCase()}`}
                  aria-hidden="true"
                />
                {option.label}
              </button>
            ))}
          </div>
          {locationSelected && (
            <p className="co-area-shape-hint">{t.areaSuggestionHint}</p>
          )}

          {!locationSelected ? (
            <p className="co-area-empty-state">{t.areaWaitingLocation}</p>
          ) : !form.coverageAreaShape ? (
            <p className="co-area-empty-state">{t.areaEmpty}</p>
          ) : (
            <>
              {form.coverageAreaShape === 'CIRCLE' && (
                <div className="co-area-radius-control">
                  <label htmlFor="co-radius-range">
                    <span>{t.circleRadius}</span>
                    <strong>{form.radiusM.toLocaleString()} m</strong>
                  </label>
                  <input
                    id="co-radius-range"
                    type="range"
                    min={100}
                    max={1500}
                    step={50}
                    value={form.radiusM}
                    disabled={!circleCenter}
                    aria-valuetext={`${form.radiusM} m`}
                    onChange={(event) =>
                      changeRadius(Number(event.target.value))
                    }
                  />
                  <div>
                    <span>100 m</span>
                    <span>1,500 m</span>
                  </div>
                  {!circleCenter && (
                    <p className="co-area-empty-state">{t.circleCenterHint}</p>
                  )}
                </div>
              )}
              {isPolygonShape(form.coverageAreaShape) && (
                <p className="co-area-shape-hint">
                  {areaValid
                    ? t.vertexHint
                    : hasClosedArea
                      ? t.areaError
                      : t.drawHint}
                </p>
              )}
              {form.coverageAreaShape === 'RECTANGLE' && (
                <p
                  className={`co-area-shape-hint${hasClosedArea && !areaValid ? ' is-error' : ''}`}
                >
                  {hasClosedArea && !areaValid ? t.areaError : t.rectangleHint}
                </p>
              )}

              {metrics && (
                <dl
                  className={`co-area-metric-grid${isPolygonShape(form.coverageAreaShape) ? ' has-vertices' : ''}`}
                >
                  <div>
                    <dt>
                      {t.area}
                      <CoverageMetricInfo metric="area" />
                    </dt>
                    <dd>{formatAreaM2(metrics.areaM2)}</dd>
                  </div>
                  <div>
                    <dt>
                      {t.perimeter}
                      <CoverageMetricInfo metric="perimeter" />
                    </dt>
                    <dd>{formatLengthM(metrics.perimeterM)}</dd>
                  </div>
                  <div>
                    <dt>
                      {t.circleRadius}
                      <CoverageMetricInfo
                        metric={
                          form.coverageAreaShape === 'CIRCLE'
                            ? 'circleRadius'
                            : 'radius'
                        }
                      />
                    </dt>
                    <dd>
                      {formatLengthM(
                        form.coverageAreaShape === 'CIRCLE'
                          ? form.radiusM
                          : Math.sqrt(metrics.areaM2 / Math.PI),
                      )}
                    </dd>
                  </div>
                  {isPolygonShape(form.coverageAreaShape) && (
                    <div>
                      <dt>{t.vertices}</dt>
                      <dd>{metrics.vertexCount}</dd>
                    </div>
                  )}
                </dl>
              )}
              <div className="co-area-edit-actions">
                {isPolygonShape(form.coverageAreaShape) && areaValid && (
                  <Button
                    icon={<EnvironmentOutlined />}
                    type={addVertexMode ? 'primary' : 'default'}
                    aria-pressed={addVertexMode}
                    onClick={() => {
                      setInteractionMode('area')
                      setAddVertexMode((active) => !active)
                    }}
                  >
                    {t.addVertex}
                  </Button>
                )}
                {isPolygonShape(form.coverageAreaShape) &&
                  selectedVertex != null && (
                    <Button
                      danger
                      icon={<DeleteOutlined />}
                      onClick={removeSelectedVertex}
                    >
                      {t.removeVertex}
                    </Button>
                  )}
                {selectedVertex != null && form.coverageArea && (
                  <div
                    className="co-area-nudge-actions"
                    role="group"
                    aria-label={t.moveSelectedPoint}
                  >
                    <span>{t.moveSelectedPoint}</span>
                    <Button
                      icon={<ArrowUpOutlined />}
                      aria-label={`${t.moveSelectedPoint}: ${t.north}`}
                      title={t.north}
                      onClick={() => moveSelectedPoint('north')}
                    />
                    <Button
                      icon={<ArrowRightOutlined />}
                      aria-label={`${t.moveSelectedPoint}: ${t.east}`}
                      title={t.east}
                      onClick={() => moveSelectedPoint('east')}
                    />
                    <Button
                      icon={<ArrowDownOutlined />}
                      aria-label={`${t.moveSelectedPoint}: ${t.south}`}
                      title={t.south}
                      onClick={() => moveSelectedPoint('south')}
                    />
                    <Button
                      icon={<ArrowLeftOutlined />}
                      aria-label={`${t.moveSelectedPoint}: ${t.west}`}
                      title={t.west}
                      onClick={() => moveSelectedPoint('west')}
                    />
                  </div>
                )}
              </div>
            </>
          )}
          {locationOutsideArea && (
            <p className="co-area-inline-status is-error" role="alert">
              {t.locationOutsideArea}
            </p>
          )}
          {errors.coverageArea && !locationOutsideArea && (
            <p className="co-area-inline-status is-error" role="alert">
              {errors.coverageArea === 'INVALID_COVERAGE_AREA'
                ? t.areaError
                : errors.coverageArea}
            </p>
          )}
        </section>
      </aside>
    </div>
  )
}

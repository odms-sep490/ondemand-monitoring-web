import { useEffect, useRef, type ReactNode } from 'react'
import { Space, Tag } from 'antd'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import {
  coverageAreaStats,
  formatAreaM2,
  formatLengthM,
  coverageAreaToLatLngRings,
} from '../../../../../shared/lib/coverageArea'
import { hcmcServicePolygonLatLngs } from '../../../../../shared/lib/serviceArea'
import type { OrderDetail } from '../../../types/orders'
import type { OrderReviewMessages } from '../OrderReviewPage.messages'
import { OrderIcon } from '../../../components/common/OrderIcon'
import { OrderAreaFilesSection } from '../../../components/common/OrderSiteVerificationCard'
import { resolveOrderGpsCenter } from '../../../components/common/orderGps'
import { Button } from '../../../../../shared/components/ui'
import { useI18n } from '../../../../../shared/i18n'
import { CoverageMetricInfo } from '../../../../../shared/components/coverage/CoverageMetricInfo'
import { coverageMetricInfoMessages } from '../../../../../shared/components/coverage/CoverageMetricInfo.messages'
import { orderLocationCardMessages } from './OrderLocationCard.messages'
import { preferredRangeLabel } from '../../../lib/viLabels'
import { polygons } from '../../../../customer/pages/CreateOrder/objects/draft'
import type { ManagerScopeSnapshot } from './ManagerObjectScopeCard'

function useLeafletOrderMap(
  order: OrderDetail,
  showServiceArea: boolean,
  scopeSnapshot?: ManagerScopeSnapshot | null,
) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const circle = useRef<L.Circle | null>(null)
  const polygon = useRef<L.Polygon | null>(null)
  const objectLayers = useRef<L.LayerGroup | null>(null)
  const objectPolygons = useRef<Map<string, L.Polygon[]>>(new Map())
  const resolved = resolveOrderGpsCenter(order.center)
  const centerLat = resolved?.center.lat
  const centerLon = resolved?.center.lon

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return
    if (!resolved) return
    if (!container.current || map.current) return
    const initialCenter: L.LatLngExpression = [
      resolved.center.lat,
      resolved.center.lon,
    ]
    const instance = L.map(container.current, {
      zoomControl: true,
      attributionControl: false,
    }).setView(initialCenter, 16)

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
        crossOrigin: true,
      },
    ).addTo(instance)

    if (showServiceArea) {
      L.polygon(hcmcServicePolygonLatLngs(), {
        color: '#16a34a',
        fillColor: '#22c55e',
        fillOpacity: 0.08,
        weight: 2,
      }).addTo(instance)
    }

    map.current = instance
    const resizeTimer = window.setTimeout(() => instance.invalidateSize(), 0)
    let resizeFrame = 0
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(resizeFrame)
      resizeFrame = window.requestAnimationFrame(() =>
        instance.invalidateSize({ pan: false }),
      )
    })
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(resizeFrame)
      window.clearTimeout(resizeTimer)
      instance.remove()
      map.current = null
      marker.current = null
      circle.current = null
      polygon.current = null
      objectLayers.current = null
    }
  }, [centerLat, centerLon, showServiceArea])

  useEffect(() => {
    if (!map.current || !resolved) return
    const target: L.LatLngExpression = [
      resolved.center.lat,
      resolved.center.lon,
    ]
    const hasObjects = (scopeSnapshot?.body?.objects?.length ?? 0) > 0
    if (marker.current) {
      marker.current.setLatLng(target)
    } else {
      marker.current = L.marker(target)
        .addTo(map.current)
        .bindTooltip('Điểm giám sát', {
          permanent: !hasObjects,
          direction: 'right',
          offset: [10, -24],
        })
    }
    const areaRings = coverageAreaToLatLngRings(order.coverageArea)
    if (areaRings) {
      if (circle.current) {
        circle.current.remove()
        circle.current = null
      }
      if (polygon.current) {
        polygon.current.setLatLngs(areaRings)
      } else {
        polygon.current = L.polygon(areaRings, {
          color: '#1677ff',
          fillColor: '#4096ff',
          fillOpacity: 0.16,
          weight: 2,
        }).addTo(map.current)
      }
    } else {
      if (polygon.current) {
        polygon.current.remove()
        polygon.current = null
      }
      if (order.radiusM != null) {
        if (circle.current) {
          circle.current.setLatLng(target).setRadius(order.radiusM)
        } else {
          circle.current = L.circle(target, {
            radius: order.radiusM,
            color: '#1677ff',
            fillColor: '#1677ff',
            fillOpacity: 0.16,
            weight: 2,
          }).addTo(map.current)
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
    const objects = scopeSnapshot?.body?.objects ?? []
    const v2Apps =
      (
        scopeSnapshot?.body as {
          serviceApplications?: Array<{
            applicationId: string
            objectId: string
            serviceId?: string | null
          }>
          serviceNames?: Record<string, { vi: string; en: string }>
        } | undefined
      )?.serviceApplications ?? []
    const v2ServiceNames =
      (
        scopeSnapshot?.body as {
          serviceNames?: Record<string, { vi: string; en: string }>
        } | undefined
      )?.serviceNames ?? {}
    objectPolygons.current.clear()
    for (const item of objects) {
      const appNames = v2Apps
        .filter((a) => a.objectId === item.id && a.serviceId)
        .map((a) => {
          const named = v2ServiceNames[a.serviceId!]
          return named ? named.vi : ''
        })
        .filter(Boolean)
      const label = appNames.length
        ? `${item.name} (${appNames.join(', ')})`
        : item.name
      const rings = polygons(item.geometry)
      const itemPolys: L.Polygon[] = []
      for (const ring of rings) {
        const latLngs = coverageAreaToLatLngRings(ring)
        if (!latLngs) continue
        const poly = L.polygon(latLngs, {
          color: '#0f766e',
          fillColor: '#14b8a6',
          fillOpacity: 0.34,
          weight: 2.5,
        })
          .bindTooltip(label, { sticky: true })
          .bindPopup(`<strong>${label}</strong>`)
        poly.on('mouseover', () => poly.setStyle({ weight: 3.5, fillOpacity: 0.5 }))
        poly.on('mouseout', () => poly.setStyle({ weight: 2.5, fillOpacity: 0.34 }))
        poly.addTo(objectLayers.current)
        itemPolys.push(poly)
      }
      if (itemPolys.length) {
        objectPolygons.current.set(item.id, itemPolys)
      }
    }
    const bounds = polygon.current?.getBounds() ?? circle.current?.getBounds()
    if (bounds?.isValid()) {
      map.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 })
    } else {
      map.current.setView(target, 16)
    }
  }, [centerLat, centerLon, order.coverageArea, order.radiusM, scopeSnapshot])

  return { container, map, polygon, circle, objectPolygons }
}

export function OrderLocationCard({
  order,
  t,
  showAreaAddress = false,
  showAreaFiles = showAreaAddress,
  overview = false,
  scopeSnapshot = null,
}: {
  order: OrderDetail
  t: OrderReviewMessages
  showAreaAddress?: boolean
  showAreaFiles?: boolean
  /** Adds the schedule and location summary composition used in order intake. */
  overview?: boolean
  scopeSnapshot?: ManagerScopeSnapshot | null
}) {
  const { t: tl, lang } = useI18n(orderLocationCardMessages)
  const { t: metricText } = useI18n(coverageMetricInfoMessages)
  const { container: mapRef, map: leafletMap, polygon: areaPolygon, circle: areaCircle, objectPolygons } =
    useLeafletOrderMap(order, !overview, scopeSnapshot)
  const mapObjects = (scopeSnapshot?.body?.objects ?? []).filter(
    (obj) => polygons(obj.geometry).length > 0,
  )
  function focusMapObject(objectId?: string) {
    if (!leafletMap.current) return
    if (!objectId) {
      const bounds = areaPolygon.current?.getBounds() ?? areaCircle.current?.getBounds()
      if (bounds?.isValid()) {
        leafletMap.current.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 })
      }
      return
    }
    const layers = objectPolygons.current.get(objectId)
    if (!layers?.length) return
    const group = L.featureGroup(layers)
    const bounds = group.getBounds()
    if (bounds.isValid()) {
      leafletMap.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 19 })
      layers[0].openPopup()
    }
  }
  const resolved = resolveOrderGpsCenter(order.center)
  const areaAddress = order.addressText?.trim() || null
  const preferred =
    preferredRangeLabel(
      order.preferredDateFrom ?? order.preferredDate,
      order.preferredDateTo ?? order.preferredDateFrom ?? order.preferredDate,
      order.preferredTimeName,
      order.preferredWindow,
    ) || '—'
  const [preferredDates, ...preferredTimeParts] = preferred.split(' · ')
  const preferredTime = preferredTimeParts.join(' · ')

  const header = (action?: ReactNode) => (
    <header className="odm-or-card-head">
      <span className="odm-or-card-title">
        <OrderIcon name={overview ? 'calendar' : 'pin'} size={18} />
        {overview ? t.serviceAndMedia : t.location}
      </span>
      {action}
    </header>
  )

  if (!resolved && !order.center && !order.addressText) {
    return (
      <section className="odm-or-card">
        {header()}
        <div className="odm-or-card-body odm-or-empty">{t.noLocationData}</div>
      </section>
    )
  }

  function toggleFullscreen() {
    const frame = mapRef.current?.closest(
      '.odm-or-overview-map, .odm-or-map',
    ) as HTMLElement | null
    if (!frame) return
    if (document.fullscreenElement) {
      void document.exitFullscreen?.()
    } else {
      void frame.requestFullscreen?.()
    }
    window.setTimeout(() => {
      window.dispatchEvent(new Event('resize'))
    }, 0)
  }

  const stats = coverageAreaStats(order.coverageArea, order.radiusM)
  const openButton = (
    <Button type="button" onClick={toggleFullscreen}>
      {t.openInMap}
      <OrderIcon name="external" size={14} />
    </Button>
  )

  if (overview) {
    return (
      <section className="odm-or-card odm-or-location-overview">
        {header(resolved ? openButton : undefined)}
        <div className="odm-or-location-overview-grid">
          <dl className="odm-or-location-facts">
            <div className="odm-or-location-fact is-emphasized">
              <span className="odm-or-location-fact-icon" aria-hidden="true">
                <OrderIcon name="calendar" size={20} />
              </span>
              <span>
                <dt>{tl.preferredSchedule}</dt>
                <dd>
                  <div>{tl.dateRange}: {preferredDates}</div>
                  {preferredTime && <div>{tl.timeWindow}: {preferredTime}</div>}
                </dd>
              </span>
            </div>
            <div className="odm-or-location-fact">
              <span className="odm-or-location-fact-icon" aria-hidden="true">
                <OrderIcon name="pin" size={20} />
              </span>
              <span>
                <dt>{t.locationLabel}</dt>
                <dd>{areaAddress || '—'}</dd>
              </span>
            </div>
          </dl>

          {resolved ? (
            <div className="odm-or-overview-map odm-or-real-map">
              <div
                ref={mapRef}
                className="odm-or-real-map-canvas"
                role="application"
                aria-label={t.mapAriaLabel}
              />
              {mapObjects.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    left: 8,
                    right: 8,
                    bottom: 8,
                    zIndex: 500,
                    pointerEvents: 'auto',
                  }}
                >
                  <Space wrap size={4}>
                    <Tag.CheckableTag
                      checked={false}
                      onChange={() => focusMapObject()}
                      style={{ background: '#ffffffeb', border: '1px solid #cbd5e1' }}
                    >
                      {lang === 'en' ? 'All area' : 'Toàn vùng'}
                    </Tag.CheckableTag>
                    {mapObjects.map((obj) => (
                      <Tag.CheckableTag
                        key={obj.id}
                        checked={false}
                        onChange={() => focusMapObject(obj.id)}
                        style={{ background: '#ffffffeb', border: '1px solid #0f766e', color: '#0f766e' }}
                      >
                        {obj.name}
                      </Tag.CheckableTag>
                    ))}
                  </Space>
                </div>
              )}
            </div>
          ) : (
            <div
              className="odm-or-overview-map odm-or-map-unavailable"
              role="status"
            >
              <OrderIcon name="pin" size={22} />
              <span>{tl.noCoordinates}</span>
            </div>
          )}

          <dl className="odm-or-location-metrics">
            {order.serviceName ? (
              <div className="odm-or-location-metric">
                <dt>{t.service}</dt>
                <dd>{order.serviceName}</dd>
              </div>
            ) : null}
            {scopeSnapshot?.body?.objects?.length ? (
              <div className="odm-or-location-metric">
                <dt>{lang === 'en' ? 'Monitoring objects' : 'Đối tượng giám sát'}</dt>
                <dd>{scopeSnapshot.body.objects.length}</dd>
              </div>
            ) : null}
            <div className="odm-or-location-metric">
              <dt>{t.centerCoords}</dt>
              <dd>
                {resolved
                  ? `${resolved.center.lat.toFixed(6)}, ${resolved.center.lon.toFixed(6)}`
                  : '—'}
              </dd>
            </div>
            <div className="odm-or-location-metric">
              <dt>
                {t.monitoringRadius}
                {stats ? <CoverageMetricInfo metric="radius" /> : null}
              </dt>
              <dd>{stats ? formatLengthM(stats.radiusM) : '—'}</dd>
            </div>
            <div className="odm-or-location-metric">
              <dt>
                {t.estimatedArea}
                {stats ? <CoverageMetricInfo metric="area" /> : null}
              </dt>
              <dd>{stats ? formatAreaM2(stats.areaM2) : '—'}</dd>
            </div>
            <div className="odm-or-location-metric">
              <dt>
                {metricText.perimeter}
                {stats ? <CoverageMetricInfo metric="perimeter" /> : null}
              </dt>
              <dd>{stats ? formatLengthM(stats.perimeterM) : '—'}</dd>
            </div>
          </dl>
        </div>
      </section>
    )
  }

  return (
    <section className="odm-or-card">
      {header(openButton)}
      <div
        className={`odm-or-map odm-or-real-map${showAreaAddress && areaAddress ? ' has-area-address' : ''}`}
      >
        <div
          ref={mapRef}
          className="odm-or-real-map-canvas"
          role="application"
          aria-label={t.mapAriaLabel}
        />

        {resolved ? (
          <div className="odm-or-map-badge odm-or-gps-badge">
            {tl.target} · {resolved.center.lat.toFixed(6)},{' '}
            {resolved.center.lon.toFixed(6)}
          </div>
        ) : null}

        {stats ? (
          <div className="odm-or-map-overlay">
            <span className="odm-or-map-overlay-icon">
              <OrderIcon name="radius" size={18} />
            </span>
            <span>
              <span className="odm-or-map-overlay-line">
                {t.monitoringRadius}: <b>{formatLengthM(stats.radiusM)}</b>
              </span>
              <span className="odm-or-map-overlay-line is-muted">
                {t.estimatedArea}: {formatAreaM2(stats.areaM2)}
              </span>
              <span className="odm-or-map-overlay-line is-muted">
                {metricText.perimeter}: {formatLengthM(stats.perimeterM)}
              </span>
            </span>
          </div>
        ) : null}
      </div>
      {mapObjects.length > 0 && (
        <div style={{ padding: '8px 16px', borderTop: '1px solid #eef2f6', background: '#f8fafc' }}>
          <Space wrap size={6}>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              {lang === 'en' ? 'Inspect on map:' : 'Xem nhanh trên map:'}
            </span>
            <Tag.CheckableTag
              checked={false}
              onChange={() => focusMapObject()}
              style={{ border: '1px solid #cbd5e1', background: '#fff' }}
            >
              {lang === 'en' ? 'Whole flight area' : 'Toàn vùng bay'}
            </Tag.CheckableTag>
            {mapObjects.map((obj) => (
              <Tag.CheckableTag
                key={obj.id}
                checked={false}
                onChange={() => focusMapObject(obj.id)}
                style={{ border: '1px solid #0f766e', color: '#0f766e', background: '#f0fdfa' }}
              >
                {obj.name}
              </Tag.CheckableTag>
            ))}
          </Space>
        </div>
      )}
      {showAreaAddress && areaAddress ? (
        <div className="odm-or-area-address">
          <span className="odm-or-area-address-icon" aria-hidden="true">
            <OrderIcon name="pin" size={18} />
          </span>
          <span>
            <span className="odm-or-area-address-label">{tl.areaAddress}</span>
            <strong>{areaAddress}</strong>
          </span>
        </div>
      ) : null}
      {showAreaFiles && order.areaFiles && order.areaFiles.length > 0 ? (
        <div className="odm-or-location-area-files">
          <OrderAreaFilesSection
            areaFiles={order.areaFiles}
            downloadLabel={t.download}
          />
        </div>
      ) : null}
    </section>
  )
}

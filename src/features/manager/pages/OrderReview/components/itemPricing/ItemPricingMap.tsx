import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import { useI18n } from '../../../../../../shared/i18n'
import type { MonitoringItemInfo } from '../../../../types/itemPricing'
import { itemPricingMessages } from './itemPricing.messages'
import {
  areaRings,
  hasMapGeometry,
  itemPin,
  itemRings,
} from './itemPricingGeometry'

/** Read-only satellite map: the monitoring area and each item's pin / footprint, numbered like the table. */
export function ItemPricingMap({
  polygon,
  items,
  selectedId,
  onSelect,
}: {
  polygon: unknown
  items: readonly MonitoringItemInfo[]
  selectedId?: string | null
  onSelect?: (id: string) => void
}) {
  const { t } = useI18n(itemPricingMessages)
  const container = useRef<HTMLDivElement>(null)
  const drawable = hasMapGeometry(polygon, items)

  useEffect(() => {
    if (import.meta.env.MODE === 'test') return
    if (!drawable || !container.current) return
    const map = L.map(container.current, {
      zoomControl: true,
      attributionControl: false,
      scrollWheelZoom: false,
    })
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, crossOrigin: true },
    ).addTo(map)
    const bounds = L.latLngBounds([])
    const area = areaRings(polygon)
    if (area) {
      const layer = L.polygon(area, {
        color: '#1565e8',
        weight: 2,
        fillOpacity: 0.06,
        dashArray: '6 4',
      }).addTo(map)
      bounds.extend(layer.getBounds())
    }
    for (const item of items) {
      const selected = item.id === selectedId
      const rings = itemRings(item)
      if (rings) {
        const layer = L.polygon(rings, {
          color: selected ? '#f59e0b' : '#16a34a',
          fillColor: selected ? '#f59e0b' : '#22c55e',
          fillOpacity: 0.25,
          weight: selected ? 3 : 2,
        }).addTo(map)
        layer.on('click', () => onSelect?.(item.id))
        bounds.extend(layer.getBounds())
      }
      const pin = itemPin(item) ?? (rings ? (rings[0][0] as [number, number]) : null)
      if (pin) {
        const marker = L.marker(pin, {
          icon: L.divIcon({
            className: `odm-ip-pin${selected ? ' is-selected' : ''}`,
            html: `<span>${item.index}</span>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          }),
        }).addTo(map)
        marker.on('click', () => onSelect?.(item.id))
        bounds.extend(pin)
      }
    }
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 18 })
    const timer = window.setTimeout(() => map.invalidateSize(), 0)
    return () => {
      window.clearTimeout(timer)
      map.remove()
    }
  }, [drawable, polygon, items, selectedId, onSelect])

  if (!drawable) {
    return <p className="odm-ip-map-empty">{t.mapUnavailable}</p>
  }
  return (
    <div
      ref={container}
      className="odm-ip-map"
      role="img"
      aria-label={t.mapAria}
    />
  )
}

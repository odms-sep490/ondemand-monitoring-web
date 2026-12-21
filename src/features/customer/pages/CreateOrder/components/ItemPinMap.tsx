import { useEffect, useLayoutEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import { HCMC_SERVICE_CENTER } from '../../../../../shared/lib/serviceArea'
import type {
  CoverageAreaGeometry,
  GeoPosition,
} from '../../../lib/createOrder/types'
import './ItemQuoteStep.css'

export type PinMapItem = {
  id: string
  label: string
  pin: GeoPosition | null
  invalid?: boolean
}

type Props = {
  area: CoverageAreaGeometry | null
  items: PinMapItem[]
  selectedId: string | null
  placing: boolean
  label: string
  onPick: (position: GeoPosition) => void
  onSelect: (id: string) => void
}

const areaStyle: L.PathOptions = {
  color: '#1262ed',
  weight: 3,
  opacity: 0.96,
  fillColor: '#1976ff',
  fillOpacity: 0.16,
}

function pinIcon(index: number, selected: boolean, invalid: boolean) {
  return L.divIcon({
    className: `iq-pin${selected ? ' is-selected' : ''}${invalid ? ' is-invalid' : ''}`,
    html: `<span><b>${index}</b></span>`,
    iconSize: [30, 38],
    iconAnchor: [15, 38],
  })
}

/** Map of the chosen area where each click (while placing) drops the pin of one item. */
export function ItemPinMap(props: Props) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const overlays = useRef<L.LayerGroup | null>(null)
  const fittedKey = useRef('')
  const propsRef = useRef(props)
  propsRef.current = props

  useLayoutEffect(() => {
    if (!container.current) return
    const instance = L.map(container.current, {
      zoomControl: true,
      attributionControl: false,
      doubleClickZoom: false,
    }).setView([HCMC_SERVICE_CENTER.latitude, HCMC_SERVICE_CENTER.longitude], 13)
    L.control.attribution({ prefix: false }).addTo(instance)
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution:
          'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>',
        crossOrigin: true,
      },
    ).addTo(instance)
    overlays.current = L.layerGroup().addTo(instance)
    instance.on('click', (event: L.LeafletMouseEvent) => {
      if (!propsRef.current.placing) return
      propsRef.current.onPick([event.latlng.lng, event.latlng.lat])
    })
    map.current = instance
    const resize = window.setTimeout(
      () => instance.invalidateSize({ animate: false, pan: false }),
      0,
    )
    return () => {
      window.clearTimeout(resize)
      instance.remove()
      map.current = null
      overlays.current = null
    }
  }, [])

  const areaKey = JSON.stringify(props.area?.coordinates ?? null)
  const itemsKey = JSON.stringify(
    props.items.map((i) => [i.id, i.pin, i.invalid, i.label]),
  )

  useEffect(() => {
    const layer = overlays.current
    const instance = map.current
    if (!layer || !instance) return
    layer.clearLayers()
    const ring = props.area?.coordinates[0]
    if (ring && ring.length >= 4) {
      const polygon = L.polygon(
        ring.map(([lng, lat]) => [lat, lng] as L.LatLngTuple),
        areaStyle,
      ).addTo(layer)
      // Clicks inside the area must still reach the map so pins can be placed.
      polygon.on('click', (event) => {
        L.DomEvent.stopPropagation(event.originalEvent)
        if (propsRef.current.placing) {
          propsRef.current.onPick([event.latlng.lng, event.latlng.lat])
        }
      })
      if (fittedKey.current !== areaKey) {
        fittedKey.current = areaKey
        instance.fitBounds(polygon.getBounds(), { padding: [24, 24], animate: false })
      }
    }
    props.items.forEach((item, index) => {
      if (!item.pin) return
      const marker = L.marker([item.pin[1], item.pin[0]], {
        icon: pinIcon(index + 1, item.id === props.selectedId, Boolean(item.invalid)),
        title: item.label,
        keyboard: true,
      }).addTo(layer)
      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event.originalEvent)
        if (propsRef.current.placing) {
          propsRef.current.onPick([event.latlng.lng, event.latlng.lat])
          return
        }
        propsRef.current.onSelect(item.id)
      })
    })
  }, [areaKey, itemsKey, props.selectedId])

  return (
    <div
      ref={container}
      className={`iq-map${props.placing ? ' is-placing' : ''}`}
      role="application"
      aria-label={props.label}
    />
  )
}

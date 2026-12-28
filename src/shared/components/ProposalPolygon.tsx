import { useState, useEffect, useRef } from 'react'
import { Button } from 'antd'
import 'leaflet/dist/leaflet.css'
type Field = { key: string; label: string; original: string; limit: number }
export function PolygonEdit({
  field,
  value,
  i,
  apply,
  disabled,
}: {
  field: Field
  value: string
  i: number
  apply: (next: string) => void
  disabled: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [points, draw] = useState<number[][]>([])
  useEffect(() => {
    let stop = false
    let cleanup = () => {}
    void import('leaflet').then(({ default: L }) => {
      if (stop || !ref.current) return
      const map = L.map(ref.current, {
        doubleClickZoom: false,
        scrollWheelZoom: false,
      })
      cleanup = () => {
        map.remove()
      }
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap contributors',
      }).addTo(map)
      const base = L.geoJSON(JSON.parse(field.original), {
        style: { color: '#2563eb' },
      }).addTo(map)
      const bounds = base.getBounds()
      if (value !== field.original) {
        const proposal = L.geoJSON(JSON.parse(value), {
          style: { color: '#ef7c19', fillOpacity: 0.09 },
        }).addTo(map)
        bounds.extend(proposal.getBounds())
      }
      map.fitBounds(bounds, { padding: [14, 14], maxZoom: 19 })
      if (!disabled) {
        const line = L.polygon([], { color: '#0d9488' }).addTo(map)
        const vertices: number[][] = []
        map.on('click', (e) => {
          vertices.push([e.latlng.lng, e.latlng.lat])
          line.addLatLng(e.latlng)
          draw([...vertices])
        })
      }
    })
    return () => {
      stop = true
      cleanup()
    }
  }, [field.original, value, disabled])
  return (
    <>
      <div ref={ref} style={{ height: 250, borderRadius: 12 }} />
      <small>
        {
          [
            'Xanh dương · Gốc / Cam · Đề xuất / Xanh lá · Đang vẽ',
            'Blue · Original / Orange · Proposed / Green · Drawing',
          ][i]
        }
      </small>
      {!disabled && (
        <Button
          disabled={points.length < 3}
          onClick={() => {
            apply(
              JSON.stringify({
                type: 'Polygon',
                coordinates: [[...points, points[0]]],
              }),
            )
            draw([])
          }}
        >
          {['Dùng đa giác vừa vẽ', 'Apply drawn polygon'][i]} ({points.length})
        </Button>
      )}
    </>
  )
}

import { Alert, Button, Card, Input, InputNumber, List, Space, Switch, Tag } from 'antd'
import L from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { useLanguage } from '../../../../../shared/i18n'
import { HCMC_SERVICE_CENTER } from '../../../../../shared/lib/serviceArea'
import 'leaflet/dist/leaflet.css'

type Vertex = [longitude: number, latitude: number]
type Area = {
  id: string
  name: string
  active: boolean
  minMonitoringAreaM2: number
  maxMonitoringAreaM2: number
  geometry: { type: 'Polygon'; coordinates: Vertex[][] }
}
const endpoint = '/api/admin/config/operating-areas'

function BoundaryMap({ vertices, onChange, disabled, vi }: {
  vertices: Vertex[]
  onChange: (update: (current: Vertex[]) => Vertex[]) => void
  disabled: boolean
  vi: boolean
}) {
  const holder = useRef<HTMLDivElement>(null)
  const shapes = useRef<L.LayerGroup | null>(null)
  const canEdit = useRef(!disabled)
  canEdit.current = !disabled

  useEffect(() => {
    if (!holder.current) return
    const instance = L.map(holder.current).setView(
      [HCMC_SERVICE_CENTER.latitude, HCMC_SERVICE_CENTER.longitude], 10,
    )
    const streetFallback = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, attribution: 'Tiles &copy; Esri' },
    )
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    })
    const street = L.layerGroup([streetFallback, osm]).addTo(instance)
    const satellite = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, attribution: 'Tiles &copy; Esri' },
    )
    L.control.layers({ [vi ? 'Bản đồ' : 'Map']: street, [vi ? 'Vệ tinh' : 'Satellite']: satellite }).addTo(instance)
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => instance.invalidateSize({ pan: false }))
    observer?.observe(holder.current)
    shapes.current = L.layerGroup().addTo(instance)
    if (vertices.length >= 3) {
      instance.fitBounds(L.latLngBounds(vertices.map(([lng, lat]) => [lat, lng])), { padding: [24, 24] })
    }
    instance.on('click', ({ latlng }) => {
      if (canEdit.current) onChange((points) => points.length < 1000 ? [...points, [latlng.lng, latlng.lat]] : points)
    })
    return () => {
      observer?.disconnect()
      instance.remove()
      shapes.current = null
    }
    // The editor mounts a fresh map when switching regions.
  }, [onChange, vi])

  useEffect(() => {
    const layer = shapes.current
    if (!layer) return
    layer.clearLayers()
    const points = vertices.map(([lng, lat]): [number, number] => [lat, lng])
    if (points.length >= 3) L.polygon(points, { color: '#16a34a', interactive: false }).addTo(layer)
    else if (points.length > 1) L.polyline(points, { color: '#16a34a', interactive: false }).addTo(layer)
    points.forEach((point, index) => {
      L.marker(point, {
        draggable: !disabled,
        icon: L.divIcon({
          className: '',
          html: '<span style="display:block;width:12px;height:12px;border:2px solid white;border-radius:50%;background:#15803d"></span>',
          iconSize: [12, 12],
        }),
      }).on('dragend', (event) => {
        const { lat, lng } = (event.target as L.Marker).getLatLng()
        onChange((current) => current.map((vertex, i) => i === index ? [lng, lat] : vertex))
      }).addTo(layer)
    })
  }, [vertices, onChange, disabled])
  return <div ref={holder} style={{ height: 'min(50vh, 430px)', minHeight: 280, borderRadius: 8 }} />
}

export function OperatingAreasTab() {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const query = useApiQuery((signal) => apiRequest<Area[]>(endpoint, { signal }), [])
  const [editor, setEditor] = useState<{ id?: string; name: string; active: boolean; min: number | null; max: number | null } | null>(null)
  const [vertices, setVertices] = useState<Vertex[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function edit(area?: Area) {
    setError('')
    setVertices(area ? area.geometry.coordinates[0].slice(0, -1) : [])
    setEditor(area ? { id: area.id, name: area.name, active: area.active,
      min: area.minMonitoringAreaM2, max: area.maxMonitoringAreaM2 } : { name: '', active: true, min: 25, max: 1000000 })
  }

  async function save() {
    if (!editor || busy || !editor.name.trim() || vertices.length < 3) return
    if (!editor.min || !editor.max || editor.min <= 0 || editor.min >= editor.max) {
      setError(vi ? 'Diện tích tối thiểu phải dương và nhỏ hơn tối đa.' : 'Minimum area must be positive and below maximum.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await apiRequest(editor.id ? `${endpoint}/${encodeURIComponent(editor.id)}` : endpoint, {
        method: editor.id ? 'PUT' : 'POST',
        body: {
          name: editor.name.trim(),
          active: editor.active,
          minMonitoringAreaM2: editor.min,
          maxMonitoringAreaM2: editor.max,
          geometry: { type: 'Polygon', coordinates: [[...vertices, vertices[0]]] },
        },
      })
      setEditor(null)
      query.reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (vi ? 'Không thể lưu vùng.' : 'Could not save area.'))
    } finally {
      setBusy(false)
    }
  }

  return <Card title={vi ? 'Vùng hoạt động' : 'Operating areas'} extra={
    <Button type="primary" disabled={busy} onClick={() => edit()}>{vi ? 'Thêm vùng' : 'Add area'}</Button>
  }>
    {query.error ? <Alert type="error" message={vi ? 'Không tải được vùng hoạt động.' : 'Could not load operating areas.'}
      action={<Button size="small" onClick={query.reload}>{vi ? 'Thử lại' : 'Retry'}</Button>} /> : null}
    <List dataSource={query.data ?? []} loading={query.loading} rowKey="id" renderItem={(area) =>
      <List.Item actions={[<Button key="edit" disabled={busy} onClick={() => edit(area)}>{vi ? 'Chỉnh sửa' : 'Edit'}</Button>]}>
        <Space wrap>
          <strong>{area.name}</strong>
          <span>{area.minMonitoringAreaM2?.toLocaleString(vi ? 'vi-VN' : 'en-US')} – {area.maxMonitoringAreaM2?.toLocaleString(vi ? 'vi-VN' : 'en-US')} m²</span>
          <Tag color={area.active ? 'green' : undefined}>{area.active ? (vi ? 'Đang hoạt động' : 'Active') : (vi ? 'Đã tắt' : 'Inactive')}</Tag>
        </Space>
      </List.Item>
    } />
    {editor && <Card size="small" title={editor.id ? (vi ? 'Chỉnh sửa vùng' : 'Edit area') : (vi ? 'Thêm vùng' : 'Add area')}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Input aria-label={vi ? 'Tên vùng' : 'Area name'} placeholder={vi ? 'Tên vùng' : 'Area name'}
          value={editor.name} disabled={busy} maxLength={160}
          onChange={(event) => setEditor({ ...editor, name: event.target.value })} />
        <Space wrap size="large">
          {(['min', 'max'] as const).map(key => <label key={key} style={{ display: 'grid', gap: 6 }}>
            {key === 'min' ? (vi ? 'Diện tích tối thiểu (m²)' : 'Minimum area (m²)') :
              (vi ? 'Diện tích tối đa (m²)' : 'Maximum area (m²)')}
            <InputNumber min={1} precision={0} disabled={busy} style={{ width: 190 }}
              value={editor[key]} onChange={value => setEditor({ ...editor, [key]: value })} />
          </label>)}
        </Space>
        <Space><Switch checked={editor.active} disabled={busy} onChange={(active) => setEditor({ ...editor, active })} />
          {vi ? 'Đang hoạt động' : 'Active'}
        </Space>
        <div>{vi ? 'Bấm trên bản đồ để thêm điểm, kéo điểm để chỉnh ranh giới. Cần ít nhất 3 điểm.' : 'Click to add vertices and drag them to adjust the boundary. At least 3 vertices are required.'}</div>
        <BoundaryMap key={editor.id ?? 'new'} vertices={vertices} onChange={setVertices} disabled={busy} vi={vi} />
        {error && <Alert type="error" message={error} />}
        <Space wrap>
          <Button disabled={busy || !vertices.length} onClick={() => setVertices((points) => points.slice(0, -1))}>{vi ? 'Bỏ điểm cuối' : 'Remove last vertex'}</Button>
          <Button disabled={busy || !vertices.length} onClick={() => setVertices([])}>{vi ? 'Vẽ lại' : 'Clear boundary'}</Button>
          <Button disabled={busy} onClick={() => setEditor(null)}>{vi ? 'Hủy' : 'Cancel'}</Button>
          <Button type="primary" loading={busy} disabled={!editor.name.trim() || vertices.length < 3} onClick={() => void save()}>
            {vi ? 'Lưu vùng' : 'Save area'}
          </Button>
        </Space>
      </Space>
    </Card>}
  </Card>
}

import { useOrderConfirm } from '../useOrderConfirm'
import { useState, useRef } from 'react'
import { Alert, Button, Checkbox, Select, Slider } from 'antd'
import type {
  GeoPosition as Point,
  CoverageAreaGeometry as Polygon,
} from '../../../lib/createOrder/types'
import {
  closeCoverageRing,
  isValidCoverageArea,
} from '../../../lib/createOrder/coverageGeometry'
import {
  api,
  combine,
  polygons,
  type Body,
  type Geometry,
  type Item,
  type Report,
  type Tr,
  type Zone,
} from './draft'

type Vertex = [part: number, ring: number, index: number]
export function editRing(
  g: Geometry,
  [p, r, i]: Vertex,
  value: Point | null,
  insert = false,
) {
  const parts = polygons(g).map((part) => ({
    ...part,
    coordinates: [...part.coordinates],
  }))
  const points = parts[p].coordinates[r].slice(0, -1)
  if (value) points.splice(i, insert ? 0 : 1, value)
  else if (points.length > 3) points.splice(i, 1)
  parts[p].coordinates[r] = closeCoverageRing(points)
  return combine(parts)
}
export function translate(g: Geometry, dx: number, dy: number) {
  return combine(
    polygons(g).map((part) => ({
      ...part,
      coordinates: part.coordinates.map((r) =>
        r.map(([x, y]): Point => [x + dx, y + dy]),
      ),
    })),
  )
}
const flat = (g: Geometry) => polygons(g).flatMap((p) => p.coordinates.flat())
export function projection(shapes: Geometry[]) {
  const all = shapes.flatMap(flat)
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    bottom = Math.min(...ys),
    top = Math.max(...ys)
  const x = (right + left) / 2,
    y = (top + bottom) / 2,
    cos = Math.cos((y * Math.PI) / 180)
  const scale = Math.min(650 / ((right - left) * cos), 360 / (top - bottom))
  const screen = ([a, b]: Point): Point => [
    360 + (a - x) * scale * cos,
    210 - (b - y) * scale,
  ]
  const geo = ([a, b]: Point): Point => [
    x + (a - 360) / scale / cos,
    y - (b - 210) / scale,
  ]
  const path = (g: Geometry) =>
    polygons(g)
      .flatMap((p) =>
        p.coordinates.map(
          (r) => 'M' + r.map((v) => screen(v).join(',')).join('L') + 'Z',
        ),
      )
      .join(' ')
  return { screen, geo, path }
}
type Props = {
  body: Body
  item: Item
  zone?: Zone
  report?: Report
  tr: Tr
  id: string
  version: number
  pending: boolean
  apply: (items: Item[]) => void
  redraw: () => void
  editing: (b: boolean) => void
}
export function GeometryEditor({
  item,
  body,
  zone,
  report,
  tr,
  id,
  version,
  pending,
  apply,
  redraw,
  editing,
}: Props) {
  const askOrder = useOrderConfirm()
  const initial = item.geometry!
  const [history, setHistory] = useState([initial])
  const [index, setIndex] = useState(0)
  const [edit, setEdit] = useState(false)
  const [vertex, pick] = useState<Vertex>()
  const [snap, setSnap] = useState(true)
  const [focus, zoom] = useState(false)
  const [show, toggle] = useState(true)
  const [original, showOriginal] = useState(false)
  const [parts, setParts] = useState<Polygon[]>([])
  const [axis, setAxis] = useState(
    initial.type === 'MultiPolygon' ? 'PARTS' : 'X',
  )
  const [percent, setPercent] = useState(50)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [omit, setOmit] = useState<number[]>([])
  const [preview, display] = useState<Geometry>()
  const drag = useRef<{ point: Point; vertex?: Vertex } | null>(null)
  const current = edit ? history[index] : initial
  const g = preview ?? current
  const boundary = body.area.coverageArea
  const others = body.objects.flatMap((x) =>
    x.id !== item.id && x.geometry ? [x.geometry] : [],
  )
  const conflicts =
    report?.pairs.filter(
      (p) => p.decision !== 'ALLOW' && (p.a === item.id || p.b === item.id),
    ) ?? []
  const source = zone?.origin?.geometry
  const { screen, geo, path } = projection(
    focus
      ? [initial]
      : [
          boundary,
          initial,
          ...(original && source ? [source] : []),
          ...(!edit ? [current] : []),
        ],
  )
  const selected = (zone?.pieces ?? []).filter((_, i) => !omit.includes(i))
  function push(next: Geometry) {
    const list = [...history.slice(0, index + 1), next].slice(-60)
    setHistory(list)
    setIndex(list.length - 1)
    pick(undefined)
    display(undefined)
  }
  function start() {
    setHistory([initial])
    setIndex(0)
    setEdit(true)
    editing(true)
    setParts([])
    pick(undefined)
  }
  function finish() {
    setEdit(false)
    editing(false)
    display(undefined)
    drag.current = null
  }
  function point(e: React.PointerEvent<SVGSVGElement>) {
    const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      e.currentTarget.getScreenCTM()!.inverse(),
    )
    return geo([pos.x, pos.y])
  }
  function moved(e: React.PointerEvent<SVGSVGElement>) {
    const d = drag.current!
    const p = point(e)
    if (!d.vertex)
      return translate(current, p[0] - d.point[0], p[1] - d.point[1])
    let target = p
    if (snap) {
      const [x, y] = screen(p)
      let best = 9
      for (const v of [boundary, ...others].flatMap(flat)) {
        const [a, b] = screen(v),
          distance = Math.hypot(x - a, y - b)
        if (distance < best) {
          best = distance
          target = v
        }
      }
    }
    return editRing(current, d.vertex, target)
  }
  async function split() {
    setBusy(true)
    setError('')
    setParts([])
    try {
      setParts((await api.inspect(id, version, item.id, axis, percent)).split)
    } catch (e) {
      setError(
        e instanceof Error ? e.message : tr('Không thể tách', 'Cannot split'),
      )
    } finally {
      setBusy(false)
    }
  }
  const osm = zone?.source === 'OSM' || zone?.source === 'OSM_EDITED'
  const limit = osm ? 500 : 100
  const valid =
    polygons(current).every((p) => isValidCoverageArea(p)) &&
    polygons(current)
      .flatMap((p) => p.coordinates)
      .reduce((n, r) => n + r.length - 1, 0) <= limit
  return (
    <section className="od-spatial">
      <div className="od-bar">
        <strong>{tr('So sánh phạm vi', 'Compare outlines')}</strong>
        <Checkbox checked={show} onChange={(e) => toggle(e.target.checked)}>
          {tr('Hình khác', 'Others')}
        </Checkbox>
        {source && (
          <Checkbox
            checked={original}
            onChange={(e) => showOriginal(e.target.checked)}
          >
            {tr('Bản gốc', 'Original')}
          </Checkbox>
        )}
        <Button size="small" onClick={() => zoom(!focus)}>
          {focus ? tr('Toàn vùng', 'Fit area') : tr('Phóng to', 'Zoom in')}
        </Button>
      </div>
      <svg
        viewBox="0 0 720 420"
        aria-label={tr('Hình học đối tượng', 'Object geometry')}
        style={{ touchAction: edit ? 'none' : 'auto' }}
        onPointerDown={(e) => {
          if (!edit) return
          const el = e.target as SVGElement
          const v = el.dataset.vertex?.split(',').map(Number) as
            Vertex | undefined
          if (!v && (!el.dataset.move || osm || pending)) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pick(v)
          drag.current = { point: point(e), vertex: v }
        }}
        onPointerMove={(e) => {
          if (drag.current) display(moved(e))
        }}
        onPointerCancel={() => {
          drag.current = null
          display(undefined)
        }}
        onPointerUp={(e) => {
          const d = drag.current
          if (!d) return
          const p = point(e)
          if (Math.hypot(p[0] - d.point[0], p[1] - d.point[1]) > 1e-10)
            push(moved(e))
          display(undefined)
          drag.current = null
        }}
      >
        <g fillRule="evenodd" strokeWidth={2}>
          <path
            d={path(boundary)}
            stroke="#038566"
            strokeDasharray="8 5"
            fill="#dff5eb"
          />
          {show &&
            others.map((o, i) => (
              <path key={i} d={path(o)} stroke="#8273c8" fill="#a295ed44" />
            ))}
          <path
            d={path(g)}
            data-move={osm ? undefined : 'yes'}
            stroke="#1763db"
            fill="#2779ef45"
            style={{ cursor: edit && !osm ? 'move' : 'default' }}
          />
          <g pointerEvents="none">
            {original && source && (
              <path
                d={path(source)}
                stroke="#334155"
                fill="none"
                strokeDasharray="5 3"
              />
            )}
            {!edit &&
              conflicts.map(
                (p) =>
                  p.overlap && (
                    <path
                      key={p.signature}
                      d={path(p.overlap)}
                      stroke="#c2410c"
                      fill="#f9731666"
                    />
                  ),
              )}
            {!edit &&
              selected.map((p, i) => (
                <path key={i} d={path(p)} stroke="#047857" fill="#10b98166" />
              ))}
            {parts.map((p, i) => (
              <path
                key={i}
                d={path(p)}
                stroke="#102d54"
                fill={i % 2 ? '#14b8a688' : '#facc1588'}
              />
            ))}
          </g>
          {edit &&
            polygons(g).map((poly, i) =>
              poly.coordinates.map((ring, j) =>
                ring.slice(0, -1).map((v, k) => {
                  const [x, y] = screen(v),
                    key = [i, j, k].join(',')
                  return (
                    <circle
                      key={key}
                      cx={x}
                      cy={y}
                      data-vertex={key}
                      r={vertex?.join(',') === key ? 9 : 6}
                      stroke="#125ec3"
                      fill={vertex?.join(',') === key ? '#ffce52' : 'white'}
                      style={{ cursor: 'grab' }}
                    />
                  )
                }),
              ),
            )}
        </g>
      </svg>
      <small>
        {tr(
          'Xanh dương · đang chọn  /  Xanh lá · trong vùng  /  Cam · chồng lấn',
          'Blue · selection  /  Green · in area  /  Orange · overlap',
        )}
      </small>
      {error && <Alert type="error" message={error} />}
      {edit ? (
        <>
          <p>
            {tr(
              'Kéo hình hoặc từng đỉnh. Chọn đỉnh để thêm điểm ở cạnh kế tiếp hoặc xóa.',
              'Drag the shape or a vertex. Select a vertex to insert after it or delete.',
            )}
          </p>
          <div className="od-bar">
            <Checkbox
              checked={snap}
              onChange={(e) => setSnap(e.target.checked)}
            >
              {tr('Bắt đỉnh', 'Snap')}
            </Checkbox>
            <Button
              disabled={!vertex}
              onClick={() => {
                if (vertex) {
                  const [i, j, k] = vertex,
                    r = polygons(current)[i].coordinates[j],
                    a = r[k],
                    b = r[k + 1]
                  push(
                    editRing(
                      current,
                      [i, j, k + 1],
                      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
                      true,
                    ),
                  )
                }
              }}
            >
              {tr('Thêm đỉnh', 'Insert vertex')}
            </Button>
            <Button
              disabled={!vertex}
              onClick={() => vertex && push(editRing(current, vertex, null))}
            >
              {tr('Xóa đỉnh', 'Delete vertex')}
            </Button>
            <Button
              disabled={!index}
              onClick={() => {
                setIndex(index - 1)
                pick(undefined)
              }}
            >
              Undo
            </Button>
            <Button
              disabled={index >= history.length - 1}
              onClick={() => {
                setIndex(index + 1)
                pick(undefined)
              }}
            >
              Redo
            </Button>
            <Button onClick={finish}>{tr('Hủy', 'Cancel')}</Button>
            <Button
              type="primary"
              disabled={!valid || current === initial}
              onClick={() => {
                apply([{ ...item, geometry: current, shape: 'POLYGON' }])
                finish()
              }}
            >
              {tr('Lưu hình', 'Save shape')}
            </Button>
          </div>
          {!valid && (
            <Alert
              type="warning"
              message={tr(
                'Kiểm tra hình tự cắt, diện tích và giới hạn ' +
                  limit +
                  ' đỉnh.',
                'Check intersections, area and ' + limit + '-vertex limit.',
              )}
            />
          )}
        </>
      ) : (
        <>
          <div className="od-bar">
            <Button onClick={start}>{tr('Sửa hình', 'Edit shape')}</Button>
            <Button onClick={redraw}>{tr('Vẽ lại', 'Redraw')}</Button>
            {source && (
              <Button
                onClick={async () => {
                  if (
                    await askOrder(
                      tr('Khôi phục hình', 'Restore outline'),
                      tr('Khôi phục hình ban đầu?', 'Restore initial outline?'),
                    )
                  )
                    apply([{ ...item, shape: 'POLYGON', geometry: source }])
                }}
              >
                {tr('Khôi phục', 'Restore')}
              </Button>
            )}
          </div>
          {zone && zone.status !== 'INSIDE' && (
            <div className="od-panel">
              <strong>
                {tr('Trong vùng', 'Inside')}{' '}
                {(zone.objectRatio * 100).toFixed(2)}% ·{' '}
                {tr('Phủ vùng', 'Coverage')} {(zone.areaRatio * 100).toFixed(2)}
                %
              </strong>
              {zone.pieces.map((_, i) => (
                <Checkbox
                  key={i}
                  checked={!omit.includes(i)}
                  onChange={(e) =>
                    setOmit(
                      e.target.checked
                        ? omit.filter((k) => k !== i)
                        : [...omit, i],
                    )
                  }
                >
                  {tr('Giữ phần', 'Keep piece')} {i + 1}
                </Checkbox>
              ))}
              {zone.pieces.length > 0 && (
                <Button
                  disabled={pending || !selected.length}
                  onClick={() => {
                    apply([
                      {
                        ...item,
                        shape: 'POLYGON',
                        geometry: combine(selected),
                      },
                    ])
                    setOmit([])
                  }}
                >
                  {tr('Cắt theo vùng', 'Clip to area')}
                </Button>
              )}
            </div>
          )}
          <details>
            <summary>{tr('Tách đối tượng', 'Split object')}</summary>
            <div className="od-bar">
              <Select
                disabled={busy}
                value={axis}
                options={[
                  ...(initial.type === 'MultiPolygon'
                    ? [{ value: 'PARTS', label: tr('Theo mảnh', 'By piece') }]
                    : []),
                  { value: 'X', label: tr('Dọc', 'Vertical') },
                  { value: 'Y', label: tr('Ngang', 'Horizontal') },
                ]}
                onChange={(x) => {
                  setParts([])
                  setAxis(x)
                }}
              />
              {axis !== 'PARTS' && (
                <>
                  <Slider
                    disabled={busy}
                    style={{ width: 120 }}
                    min={1}
                    max={99}
                    value={percent}
                    onChange={(x) => {
                      setParts([])
                      setPercent(x)
                    }}
                  />
                  {percent}%
                </>
              )}
              <Button
                loading={busy}
                disabled={pending}
                onClick={() => void split()}
              >
                {tr('Xem trước', 'Preview')}
              </Button>
              {parts.length > 1 && (
                <Button
                  disabled={pending}
                  onClick={() =>
                    apply(
                      parts.map((geometry, i) => ({
                        ...item,
                        id: crypto.randomUUID(),
                        splitFrom: item.id,
                        referenceIds: [],
                        shape: 'POLYGON',
                        geometry,
                        name: item.name.slice(0, 142) + ' · ' + (i + 1),
                      })),
                    )
                  }
                >
                  {tr('Tách thành', 'Split into')} {parts.length}
                </Button>
              )}
            </div>
          </details>
        </>
      )}
    </section>
  )
}

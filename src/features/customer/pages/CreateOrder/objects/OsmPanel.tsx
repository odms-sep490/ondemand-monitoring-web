import { useEffect, useRef, useState } from 'react'
import { Button, Input, Pagination, Select } from 'antd'
import {
  SearchOutlined,
  ReloadOutlined,
  EnvironmentOutlined,
  CompassOutlined,
} from '@ant-design/icons'
import L from 'leaflet'
import { apiRequest } from '../../../../../shared/api/httpClient'
import {
  polygons,
  type Draft,
  type Geometry,
  type Report,
  type Selection,
  type Tr,
} from './draft'

type Option = {
  key: string
  name: string
  typeCode: string
  geometry: Geometry
  areaM2: number
  insideGeometry?: Geometry | null
  portion: number
  coverage: number
  status: string
}
type Page = {
  jobId: string
  areaVersion: string
  state: string
  complete: boolean
  fetchedAt: string | null
  total: number
  items: Option[]
  waitSeconds: number
}
type Props = {
  draft: Draft
  catalog: Selection
  report?: Report
  tr: Tr
  pending: boolean
  editArea?: () => void
  choose: (loading: boolean, d?: Draft, id?: string) => void
}
export function AreaPreview({
  body,
  preview,
  options,
  focus,
  onFocus,
}: {
  body: Draft['body']
  preview?: Option
  options: Option[]
  focus?: string
  onFocus?: (k: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const m = L.map(ref.current, { scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).addTo(m)
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])
  useEffect(() => {
    const m = map.current
    if (!m) return
    const layer = L.layerGroup().addTo(m)
    function draw(
      g: Geometry,
      color: string,
      fillOpacity: number,
      key?: string,
    ) {
      const group = L.featureGroup().addTo(layer)
      for (const p of polygons(g)) {
        const path = L.polygon(
          p.coordinates.map((r) => r.map(([x, y]): L.LatLngTuple => [y, x])),
          { color, weight: 2, fillOpacity, interactive: !!key },
        ).addTo(group)
        if (key && onFocus) path.on('click', () => onFocus(key))
      }
      return group.getBounds()
    }
    if (preview?.insideGeometry) {
      draw(preview.geometry, '#75839a', 0.18)
      draw(preview.insideGeometry, '#155ee9', 0.38)
    } else {
      for (const o of [...options].sort((a, b) => b.areaM2 - a.areaM2)) {
        const active = o.key === focus
        draw(
          o.geometry,
          active ? '#c2410c' : '#2563eb',
          active ? 0.48 : 0.18,
          o.key,
        )
      }
      for (const item of body.objects)
        if (item.geometry) draw(item.geometry, '#6d28d9', 0.25)
    }
    const bounds = draw(body.area.coverageArea, '#078363', onFocus ? 0 : 0.14)
    const fitArea = () =>
      m.fitBounds(bounds, { padding: [22, 22], maxZoom: 19, animate: false })
    if (preview || m.getZoom() == null) fitArea()
    m.on('resize', fitArea)
    return () => {
      m.off('resize', fitArea)
      layer.remove()
    }
  }, [body, focus, options, onFocus, preview])
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => map.current?.invalidateSize())
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return <div ref={ref} className="osm-map" />
}
export default function OsmPanel({
  draft,
  catalog,
  report,
  tr,
  pending,
  choose,
  editArea,
}: Props) {
  const root = '/api/order-drafts/' + draft.id + '/object-searches'
  const [data, set] = useState<Page>()
  const [message, error] = useState('')
  const [slow, mark] = useState(false)
  const [attempt, refresh] = useState({ force: false })
  const [stopped, stop] = useState(false)
  const [type, filter] = useState('')
  const [text, search] = useState('')
  const [page, go] = useState(0)
  const [preview, review] = useState<Option>()
  const [focus, onFocus] = useState<string>()
  const [wait, count] = useState(0)
  const job = useRef('')
  const memory = useRef(new Map<string, Page>())
  useEffect(() => {
    if (stopped) return
    const abort = new AbortController()
    let timer: number | undefined
    const slowTimer = window.setTimeout(() => mark(true), 5000)
    async function run() {
      try {
        const signal = abort.signal
        let result = await apiRequest<Page>(root, {
          method: 'POST',
          signal,
          query: { refresh: attempt.force },
        })
        if (signal.aborted) return
        job.current = result.jobId
        while (result.state === 'SEARCHING') {
          await new Promise<void>((resolve) => {
            timer = window.setTimeout(resolve, 1200)
            signal.addEventListener('abort', () => resolve(), { once: true })
          })
          if (signal.aborted) return
          result = await apiRequest<Page>(root + '/' + job.current, { signal })
          if (signal.aborted) return
        }
        memory.current.set(JSON.stringify([0, '', '', false]), result)
        set(result)
        count(result.waitSeconds)
      } catch {
        if (!abort.signal.aborted) {
          error(
            tr(
              'Không thể tìm gợi ý. Bạn vẫn có thể tự vẽ.',
              'Search unavailable. You can still draw.',
            ),
          )
          count(30)
        }
      } finally {
        window.clearTimeout(slowTimer)
      }
    }
    void run()
    return () => {
      abort.abort()
      window.clearTimeout(timer)
      window.clearTimeout(slowTimer)
    }
    // Search lifetime follows the mounted area, never the text filter or draft autosave.
  }, [root, attempt, stopped])
  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => count((x) => x - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])
  const jobId = data?.jobId
  const pageUnavailable = tr('Không thể tải trang', 'Page unavailable')
  useEffect(() => {
    if (!jobId || stopped) return
    const abort = new AbortController()
    const timer = window.setTimeout(async () => {
      const key = JSON.stringify([page, type, text])
      try {
        const result =
          memory.current.get(key) ??
          (await apiRequest<Page>(root + '/' + jobId, {
            signal: abort.signal,
            query: { page, type, text },
          }))
        if (abort.signal.aborted) return
        if (!memory.current.has(key) && memory.current.size >= 16)
          memory.current.delete(memory.current.keys().next().value!)
        memory.current.set(key, result)
        set(result)
        error('')
      } catch {
        if (!abort.signal.aborted) error(pageUnavailable)
      }
    }, 110)
    return () => {
      abort.abort()
      window.clearTimeout(timer)
    }
  }, [jobId, page, type, text, root, stopped, pageUnavailable])
  async function add(o: Option) {
    const existing = report?.zones.find(
      (z) => z.origin?.osmKey === o.key && !z.origin.converted,
    )
    if (existing) {
      choose(false, undefined, existing.id)
      return
    }
    choose(true)
    try {
      const updated = await apiRequest<Draft>(root + '/' + jobId + '/select', {
        method: 'POST',
        query: {
          key: o.key,
          clip: !!preview,
          version: draft.version,
          english: tr('vi', 'en') === 'en',
        },
      })
      review(undefined)
      onFocus(undefined)
      choose(
        false,
        updated,
        updated.body.objects.find(
          (x) => !draft.body.objects.some((y) => y.id === x.id),
        )?.id,
      )
      error('')
    } catch (e) {
      choose(false)
      error(
        e instanceof Error
          ? e.message
          : tr('Chưa thêm được đối tượng', 'Could not add object'),
      )
    }
  }
  const labels: Record<string, string> = {
    READY: tr('Đã tìm thấy', 'Results'),
    PARTIAL: tr('Kết quả chưa đầy đủ', 'Partial results'),
    STALE: tr(
      'Đang làm mới dữ liệu đã lưu',
      'Cached data · attempting refresh',
    ),
    EMPTY: tr('Không có gợi ý phù hợp', 'No matches'),
    DISABLED: tr('Đã tắt gợi ý', 'Suggestions disabled'),
    LIMIT: tr('Vùng quá rộng để tìm tự động', 'Area exceeds search limit'),
    ERROR: tr(
      'Chưa tải được dữ liệu bản đồ. Bạn có thể tự vẽ hoặc chọn toàn khu vực.',
      'Unavailable. You can still draw.',
    ),
  }
  // A broad parent zone may cover the entire order but barely intersect it as a share of its own area.
  const rows = (data?.items ?? []).filter((o) => o.status !== 'MINOR')
  const number = new Intl.NumberFormat(tr('vi-VN', 'en-US'), {
    maximumFractionDigits: 1,
  })
  return (
    <section className="od-panel od-osm">
      <div className="osm-heading">
        <span className="osm-icon">
          <CompassOutlined />
        </span>
        <div>
          <strong>{tr('Gợi ý từ bản đồ', 'Map suggestions')}</strong>
          <div role="status">
            {message ||
              (stopped
                ? tr('Đã dừng', 'Stopped')
                : data
                  ? labels[data.state]
                  : slow
                    ? tr(
                        'Đang chờ dữ liệu bản đồ. Bạn có thể tự vẽ hoặc chọn toàn khu vực.',
                        'Still searching. You can draw now.',
                      )
                    : tr('Đang tìm đối tượng…', 'Searching…'))}
          </div>
        </div>{' '}
        {!data && !stopped && !message ? (
          <Button
            onClick={() => {
              stop(true)
              count(30)
              if (job.current)
                void apiRequest(root + '/' + job.current, {
                  method: 'DELETE',
                }).catch(() => {})
            }}
          >
            {tr('Dừng tìm', 'Stop')}
          </Button>
        ) : (
          <Button
            icon={<ReloadOutlined />}
            disabled={wait > 0 || pending || !!preview}
            onClick={() => {
              stop(false)
              error('')
              set(undefined)
              mark(false)
              filter('')
              search('')
              go(0)
              memory.current.clear()
              refresh({ force: !!data && data.state !== 'ERROR' })
            }}
          >
            {tr('Tìm lại', 'Refresh')}
            {wait > 0 ? ' · ' + wait + 's' : ''}
          </Button>
        )}
      </div>
      {data && ['READY', 'PARTIAL', 'STALE'].includes(data.state) && (
        <>
          <div className="osm-layout">
            {preview ? (
              <div className="osm-review" aria-live="polite">
                <Button
                  type="link"
                  disabled={pending}
                  onClick={() => {
                    review(undefined)
                    error('')
                  }}
                >
                  ← {tr('Quay lại', 'Back')}
                </Button>
                <h3>
                  {preview.name || tr('Phạm vi giám sát', 'Monitoring area')}
                </h3>
                <p>
                  {!preview.insideGeometry
                    ? tr(
                        'Chưa thể xem phạm vi. Hãy tìm lại hoặc tự vẽ.',
                        'Preview unavailable. Refresh or draw manually.',
                      )
                    : preview.status === 'ALMOST'
                      ? tr(
                          'Một phần nhỏ nằm ngoài khu vực. Bạn có thể dùng phần tô xanh bên trong.',
                          'A small part is outside. Use the blue portion inside your area.',
                        )
                      : tr(
                          'Đối tượng nằm một phần ngoài khu vực. Chỉ phần tô xanh sẽ được thêm.',
                          'Part of this object is outside your area. Only the blue part will be added.',
                        )}
                </p>
                {preview.insideGeometry && (
                  <div className="osm-key">
                    <strong>
                      {tr('Phần giám sát', 'Monitoring area')} ·{' '}
                      {number.format(preview.areaM2 * preview.portion)} m²
                    </strong>
                    <span>{tr('Ranh giới bạn khoanh', 'Your boundary')}</span>
                    <span>{tr('Phần nằm ngoài', 'Excluded portion')}</span>
                  </div>
                )}
                <Button
                  type="primary"
                  disabled={pending || !preview.insideGeometry}
                  onClick={() => void add(preview)}
                >
                  {tr('Sử dụng phần trong vùng', 'Use area inside boundary')}
                </Button>
                {editArea && (
                  <Button disabled={pending} onClick={editArea}>
                    {tr('Điều chỉnh khu vực', 'Adjust area')}
                  </Button>
                )}
              </div>
            ) : (
              <div className="osm-rail">
                <div className="osm-filters">
                  <Input
                    prefix={<SearchOutlined />}
                    maxLength={100}
                    allowClear
                    aria-label={tr('Tìm tên', 'Search names')}
                    placeholder={tr('Tìm tên', 'Search names')}
                    value={text}
                    onChange={(e) => {
                      search(e.target.value)
                      go(0)
                    }}
                  />
                  <Select
                    aria-label={tr('Loại đối tượng', 'Object type')}
                    value={type}
                    onChange={(v) => {
                      filter(v)
                      go(0)
                    }}
                    options={[
                      { value: '', label: tr('Tất cả loại', 'All types') },
                      ...catalog.types
                        .filter(
                          (t) => !['WHOLE_AREA', 'OTHER'].includes(t.code),
                        )
                        .map((t) => ({
                          value: t.code,
                          label: tr(t.nameVi, t.nameEn),
                        })),
                    ]}
                  />
                </div>
                <div className="osm-results">
                  {!rows.length && (
                    <p>
                      {tr(
                        'Không có gợi ý phù hợp trên trang này.',
                        'No matching suggestions on this page.',
                      )}
                    </p>
                  )}
                  {rows.map((o) => {
                    const t = catalog.types.find((x) => x.code === o.typeCode)
                    const selected = report?.zones.some(
                      (z) => z.origin?.osmKey === o.key && !z.origin.converted,
                    )
                    return (
                      <div key={o.key} className="osm-card">
                        <button
                          type="button"
                          aria-pressed={o.key === focus}
                          onClick={() => onFocus(o.key)}
                        >
                          <EnvironmentOutlined />
                          <span>
                            <strong>
                              {o.name.trim() ||
                                (t ? tr(t.nameVi, t.nameEn) : o.typeCode)}
                            </strong>
                            <small>
                              {number.format(o.areaM2)} m²
                              {o.status !== 'INSIDE' && (
                                <>
                                  {' '}
                                  · {tr('Trong vùng', 'Inside')}{' '}
                                  {number.format(
                                    Math.min(99.9, o.portion * 100),
                                  )}
                                  %
                                </>
                              )}
                            </small>
                          </span>
                        </button>
                        {o.key === focus && (
                          <Button
                            type="primary"
                            size="small"
                            disabled={
                              pending ||
                              (!selected &&
                                draft.body.objects.length >=
                                  catalog.settings.objectLimit)
                            }
                            onClick={() =>
                              selected || o.status === 'INSIDE'
                                ? void add(o)
                                : review(o)
                            }
                          >
                            {selected
                              ? tr('Đã chọn · xem', 'Selected · view')
                              : o.status === 'INSIDE'
                                ? tr('Chọn', 'Select')
                                : tr('Xem phạm vi', 'Preview area')}
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
                <Pagination
                  size="small"
                  hideOnSinglePage
                  current={page + 1}
                  total={data.total}
                  pageSize={20}
                  showSizeChanger={false}
                  onChange={(p) => go(p - 1)}
                />
              </div>
            )}
            <AreaPreview
              preview={preview}
              body={draft.body}
              options={rows}
              focus={focus}
              onFocus={onFocus}
            />
          </div>
        </>
      )}
    </section>
  )
}

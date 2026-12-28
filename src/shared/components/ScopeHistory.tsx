import { useEffect, useState } from 'react'
import { Button, Image, Select, Space, Spin } from 'antd'
import { apiRequest } from '../api/httpClient'
import { ScopeReview, type ReviewReport } from './ScopeReview'
import { useLanguage } from '../i18n'
import type {
  Body,
  Item,
  Named,
  Selection,
  Report,
} from '../../features/customer/pages/CreateOrder/objects/draft'
import { polygons } from '../../features/customer/pages/CreateOrder/objects/draft'
import {
  serviceLabel,
  type Compatibility,
  type Profile,
} from '../../features/customer/pages/CreateOrder/objectServices/contract'

type Entry = { id: string; revision: number; createdAt: string }
type Delta = {
  added: string[]
  removed: string[]
  modified: string[]
}
type Changes = Delta & {
  applications?: Delta | null
  areaChanged: boolean
  confirmationsChanged: boolean
}
export type Snapshot = {
  serviceSnapshot?: {
    configVersion: number
    applications: Record<
      string,
      {
        service: Profile | null
        compatibility: Compatibility | null
        link?: { guidanceVi: string; guidanceEn: string } | null
        outputs: { id: string; name: string; format?: string | null }[]
        exceptions: Record<string, { messageVi: string; messageEn: string }>
      }
    >
  } | null
  entry: Entry
  body: Body
  catalog: Selection
  assessment: { areaM2: number; warnings: string[] }
  report: Report
}
type Result = {
  selected: Snapshot
  prior?: Snapshot
  diff?: Changes
  reviewReport?: ReviewReport
}
function Photo({ path, label }: { path: string; label: string }) {
  const [src, setSrc] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    let url = ''
    apiRequest<Blob>(path, { responseType: 'blob', signal: ctrl.signal })
      .then((blob) => {
        if (!ctrl.signal.aborted) {
          url = URL.createObjectURL(blob)
          setSrc(url)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setSrc('error')
      })
    return () => {
      ctrl.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, retry])
  if (src === 'error')
    return <Button onClick={() => setRetry(retry + 1)}>↻ {label}</Button>
  return src ? (
    <Image
      src={src}
      alt={label}
      width={86}
      height={68}
      style={{ objectFit: 'cover', borderRadius: 6 }}
    />
  ) : (
    <Spin size="small" />
  )
}
function Boundaries({ selected, prior }: Result) {
  const rings = (s: Snapshot) =>
    [
      s.body.area.coverageArea,
      ...s.body.objects.flatMap((x) => polygons(x.geometry)),
    ].flatMap((g) => g.coordinates)
  const old = prior ? rings(prior) : [],
    next = rings(selected)
  const points = [...old, ...next].flat()
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1])
  const west = Math.min(...x),
    north = Math.max(...y)
  const scale = Math.min(
    300 / Math.max(1e-9, Math.max(...x) - west),
    170 / Math.max(1e-9, north - Math.min(...y)),
  )
  return (
    <svg
      aria-label={selected.body.area.address}
      role="img"
      viewBox="0 0 320 190"
      style={{
        width: '100%',
        maxWidth: 420,
        background: '#f4f7fc',
        borderRadius: 12,
      }}
    >
      {[next, old].map((set, i) =>
        set.map((ring, k) => (
          <polygon
            key={i + '-' + k}
            points={ring
              .map(([lon, lat]) =>
                [10 + (lon - west) * scale, 10 + (north - lat) * scale].join(
                  ',',
                ),
              )
              .join(' ')}
            stroke={i ? '#b45309' : '#175cce'}
            strokeWidth={k ? 1 : 2}
            strokeDasharray={i ? '5 3' : undefined}
            fill={i ? 'none' : '#175cce'}
            fillOpacity={k ? 0.18 : 0.06}
          />
        )),
      )}
    </svg>
  )
}
export function ScopeHistory({
  order,
  current,
  review = false,
  pinned = false,
}: {
  order: string
  current: string
  review?: boolean
  pinned?: boolean
}) {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const title = tr('Phạm vi đã gửi', 'Submitted scope')
  const path = '/api/orders/' + encodeURIComponent(order) + '/scope-revisions'
  const [open, setOpen] = useState(review || pinned)
  const [entries, setEntries] = useState<Entry[]>([])
  const [id, select] = useState(current)
  const [base, compare] = useState<string>()
  const [result, setResult] = useState<Result>()
  const [failed, fail] = useState(false)
  const [retry, refresh] = useState(0)
  useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    const options = { signal: ctrl.signal }
    const detail = (key: string) =>
      apiRequest<Snapshot>(path + '/' + key, options)
    const history = pinned ? Promise.resolve<Entry[]>([]) : apiRequest<Entry[]>(path, options)
    const selected = detail(id)
    Promise.all([
      history,
      selected,
      base ? detail(base) : undefined,
      base
        ? apiRequest<Changes>(path + '/' + id + '/compare/' + base, options)
        : undefined,
      review
        ? selected.then((s) =>
            s.body.schemaVersion === 2
              ? apiRequest<ReviewReport>(
                  path + '/' + id + '/review-issues',
                  options,
                )
              : undefined,
          )
        : undefined,
    ])
      .then(([list, selected, prior, diff, reviewReport]) => {
        if (ctrl.signal.aborted) return
        setEntries(list)
        setResult({ selected, prior, diff, reviewReport })
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [open, path, id, base, retry, review, pinned])
  function reset() {
    fail(false)
    setResult(undefined)
  }
  const name = (field: Named | undefined, fallback: string) =>
    field ? (lang === 'vi' ? field.nameVi : field.nameEn) : fallback
  const options = entries.map((e) => ({
    value: e.id,
    label:
      'V' +
      e.revision +
      ' · ' +
      new Date(e.createdAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB'),
  }))
  function services(s: Snapshot, item: Item, focus?: string) {
    const body = s.body
    if (body.schemaVersion !== 2) return null
    const delta = result?.diff?.applications
    const names = s.serviceSnapshot?.applications
    return body.serviceApplications
      .filter(
        (a) => a.objectId === item.id && (!focus || a.applicationId === focus),
      )
      .map((a) => {
        const key = a.applicationId
        const frozen = names?.[key]
        const profile = frozen?.service
        const request = body.customServiceRequests.find(
          (q) => q.requestId === a.customRequestId,
        )
        const status = delta?.added.includes(key)
          ? tr('Thêm', 'Added')
          : delta?.removed.includes(key)
            ? tr('Bỏ', 'Removed')
            : delta?.modified.includes(key)
              ? tr('Đã sửa', 'Modified')
              : ''
        const fields = [
          [
            tr('Mô tả', 'Description'),
            profile
              ? tr(profile.descriptionVi, profile.descriptionEn)
              : request?.description,
          ],
          [tr('Mục đích chung', 'Shared purpose'), request?.purpose],
          [tr('Kết quả chung', 'Shared result'), request?.expectedResult],
          [tr('Mục đích', 'Purpose'), a.purpose],
          [tr('Trọng tâm', 'Focus area'), a.focusArea],
          [tr('Kết quả mong muốn', 'Expected result'), a.expectedResult],
          [tr('Ghi chú', 'Notes'), a.notes],
          [tr('Lý do', 'Reason'), a.reason],
          [
            tr('Hướng dẫn', 'Guidance'),
            frozen?.link && tr(frozen.link.guidanceVi, frozen.link.guidanceEn),
          ],
        ]
        return (
          <details
            key={key}
            style={{
              marginTop: 8,
              padding: 10,
              borderRadius: 8,
              background: 'white',
            }}
            open={!!status || !!focus}
          >
            <summary style={{ cursor: 'pointer' }}>
              <strong>
                {profile
                  ? tr(profile.nameVi, profile.nameEn)
                  : request?.name || tr('Dịch vụ', 'Service')}
              </strong>
              {a.sourceType === 'CUSTOM' && tr(' · Theo yêu cầu', ' · Custom')}
              {status && <span> · {status}</span>}
            </summary>
            {frozen?.compatibility && (
              <div>{serviceLabel(frozen.compatibility, tr)}</div>
            )}
            {fields.map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    {label} · {value}
                  </div>
                ),
            )}
            {Object.entries(frozen?.exceptions ?? {}).map(([id, rule]) => {
              const other = names?.[id]?.service
              const why = body.pairReasons.find(
                (p) =>
                  (p.a === key && p.b === id) || (p.b === key && p.a === id),
              )
              return (
                <div key={id}>
                  {other && tr(other.nameVi, other.nameEn)} ·{' '}
                  {tr(rule.messageVi, rule.messageEn)} {why?.reason}
                </div>
              )
            })}
            {a.checklistAdvice && (
              <div>
                {tr('Cần tư vấn checklist', 'Checklist advice requested')}
              </div>
            )}
            {a.outputAdvice && (
              <div>{tr('Cần tư vấn đầu ra', 'Output advice requested')}</div>
            )}
            {frozen?.outputs.map((o) => (
              <div key={o.id}>
                {tr('Bàn giao', 'Output')} · {o.name} {o.format}
              </div>
            ))}
            {[...a.focusPoints]
              .sort((x, y) => x.position - y.position)
              .map((p, i) => (
                <div key={p.id}>
                  {tr('Điểm', 'Point')} {i + 1} · {p.description} ({p.latitude},{' '}
                  {p.longitude})
                </div>
              ))}
            <Space wrap>
              {[
                ...new Set([
                  ...a.referenceIds,
                  ...(request?.referenceIds ?? []),
                ]),
              ].map((file, i) => (
                <Photo
                  key={s.entry.id + file}
                  path={path + '/' + s.entry.id + '/references/' + file}
                  label={tr('Ảnh dịch vụ ', 'Service photo ') + (i + 1)}
                />
              ))}
            </Space>
          </details>
        )
      })
  }
  function card(s: Snapshot, item: Item, focus?: string) {
    const zone = s.report.zones.find((z) => z.id === item.id)
    return (
      <article
        key={item.id}
        style={{
          background: '#f7f9fc',
          padding: 12,
          borderRadius: 10,
          overflowWrap: 'anywhere',
        }}
      >
        <strong>{item.name}</strong> ·{' '}
        {name(
          s.catalog.types.find((t) => t.code === item.typeCode),
          item.typeCode,
        )}
        <div>
          {zone?.source === 'OSM'
            ? tr('Chọn từ bản đồ', 'Selected from map')
            : zone?.source === 'OSM_EDITED'
              ? tr('Chọn từ bản đồ (đã chỉnh)', 'Selected from map (edited)')
              : item.shape === 'WHOLE_AREA'
                ? tr('Toàn khu vực', 'Whole area')
                : tr('Tự vẽ trên bản đồ', 'Drawn on map')}{' '}
          · {Math.round(zone?.areaM2 ?? s.assessment.areaM2)} m²
        </div>
        {item.description && <p>{item.description}</p>}
        {Object.entries(item.answers).map(([code, a]) => {
          const field = s.catalog.fields.find((f) => f.code === code)
          const format = (v: unknown) =>
            typeof v === 'boolean'
              ? v
                ? tr('Có', 'Yes')
                : tr('Không', 'No')
              : name(
                  field?.options.find((o) => o.code === v),
                  String(v),
                )
          return (
            <div key={code}>
              {name(field, code)} ·{' '}
              {a.unknown
                ? tr('Không rõ', 'Unknown')
                : [...(Array.isArray(a.value) ? a.value : [a.value])]
                    .map(format)
                    .join(', ') +
                  ' ' +
                  (field?.unit ?? '')}
            </div>
          )
        })}
        <Space wrap>
          {item.referenceIds?.map((file, i) => (
            <Photo
              key={s.entry.id + file}
              path={path + '/' + s.entry.id + '/references/' + file}
              label={tr('Ảnh ', 'Photo ') + (i + 1)}
            />
          ))}
        </Space>
        {services(s, item, focus)}
      </article>
    )
  }
  const diff = result?.diff
  return (
    <section style={{ marginBlock: 12 }}>
      {!pinned && <Button
        aria-expanded={open}
        onClick={() => {
          reset()
          setOpen(!open)
        }}
      >
        {title} {open ? '−' : '+'}
      </Button>}
      {open && (
        <div style={{ paddingBlock: 14, display: 'grid', gap: 12 }}>
          {failed ? (
            <Button
              onClick={() => {
                reset()
                refresh(retry + 1)
              }}
            >
              {tr('Tải lại lịch sử', 'Retry history')}
            </Button>
          ) : !result ? (
            <Spin />
          ) : (
            <>
              {!pinned && <Space wrap>
                <Select
                  aria-label={title}
                  style={{ width: 215 }}
                  options={options}
                  value={id}
                  onChange={(v) => {
                    reset()
                    select(v)
                    compare(undefined)
                  }}
                />
                {options.length > 1 && (
                  <Select
                    allowClear
                    aria-label={tr('So sánh với', 'Compare with')}
                    placeholder={tr('So sánh với', 'Compare with')}
                    style={{ width: 215 }}
                    value={base}
                    options={options.filter((o) => o.value !== id)}
                    onChange={(v) => {
                      reset()
                      compare(v)
                    }}
                  />
                )}
              </Space>}
              {diff && (
                <div role="status">
                  {tr('Thêm', 'Added')} {diff.added.length} ·{' '}
                  {tr('Bỏ', 'Removed')} {diff.removed.length} ·{' '}
                  {tr('Sửa', 'Changed')} {diff.modified.length}{' '}
                  {diff.areaChanged && tr(' · Đổi khu vực', ' · Area changed')}{' '}
                  {diff.confirmationsChanged &&
                    tr(' · Đổi xác nhận', ' · Confirmations changed')}
                  {diff.applications && (
                    <div>
                      {tr('Lượt dịch vụ', 'Service selections')} ·{' '}
                      {tr('Thêm', 'Added')} {diff.applications.added.length} ·{' '}
                      {tr('Bỏ', 'Removed')} {diff.applications.removed.length} ·{' '}
                      {tr('Sửa', 'Changed')} {diff.applications.modified.length}
                    </div>
                  )}
                </div>
              )}
              {review &&
                result.reviewReport &&
                result.selected.body.schemaVersion === 2 && (
                  <ScopeReview
                    key={id}
                    snapshot={result.selected}
                    report={result.reviewReport}
                    renderItem={(item, focus) =>
                      card(result.selected, item, focus)
                    }
                    compare={(revision) => {
                      reset()
                      compare(revision)
                    }}
                  />
                )}
              {(!result.reviewReport || result.prior) && (
                <Boundaries {...result} />
              )}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'repeat(auto-fit,minmax(min(100%,255px),1fr))',
                  gap: 12,
                }}
              >
                {[result.prior, result.selected].map(
                  (s) =>
                    s && (
                      <div
                        key={s.entry.id}
                        style={{
                          display: 'grid',
                          alignContent: 'start',
                          gap: 8,
                        }}
                      >
                        <strong
                          style={{
                            color: s === result.prior ? '#b45309' : '#175cce',
                          }}
                        >
                          V{s.entry.revision} ·{' '}
                          {Math.round(s.assessment.areaM2)} m² ·{' '}
                          {s.body.area.address}
                        </strong>
                        {s.assessment.warnings.map((w) => (
                          <div key={w}>
                            {w === 'UNVERIFIED'
                              ? tr(
                                  'Chưa xác minh được vùng bay',
                                  'Flight area unverified',
                                )
                              : w === 'RESTRICTED'
                                ? tr(
                                    'Giao vùng hạn chế bay',
                                    'Overlaps a restricted flight area',
                                  )
                                : w}
                          </div>
                        ))}
                        {s.body.objects.map((item) => (
                          <div key={item.id}>
                            {diff && (
                              <b>
                                {diff.modified.includes(item.id)
                                  ? tr('Đã sửa', 'Changed')
                                  : diff.removed.includes(item.id)
                                    ? tr('Đã bỏ', 'Removed')
                                    : diff.added.includes(item.id)
                                      ? tr('Đã thêm', 'Added')
                                      : ''}
                              </b>
                            )}
                            {card(s, item)}
                          </div>
                        ))}
                        {Object.entries(s.body.reasons ?? {}).map(
                          ([key, reason]) => (
                            <div key={key}>
                              {tr('Giải trình', 'Explanation')} · {reason}
                            </div>
                          ),
                        )}
                      </div>
                    ),
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}

import { useOrderConfirm } from '../useOrderConfirm'
import { useState } from 'react'
import { haversineDistanceM } from '../../../../../shared/lib/flightTime'
import { Alert, Button, Checkbox, Drawer, Input, Tag } from 'antd'
import type { BodyV2, Geometry, Tr } from '../objects/draft'
import { projection } from '../objects/GeometryEditor'
import type { Result } from './ChecklistPreview'
import type { Snapshot } from './RequestPanel'
import './PoiPanel.css'

type Point = [number, number]
type Link = {
  applicationId: string
  code?: string | null
  role: 'REFERENCE' | 'PRIORITY' | 'REQUIRED'
  sharing: 'SHARED' | 'SEPARATE' | 'MANAGER'
}
export type Poi = {
  id: string
  objectId: string
  kind: 'WHOLE' | 'POINT' | 'LINE' | 'POLYGON' | 'RELATIVE'
  vertices: Point[]
  description?: string | null
  floor?: string | null
  direction?: string | null
  links: Link[]
}
export type PoiBody = Pick<
  BodyV2,
  'objects' | 'area' | 'serviceApplications' | 'customServiceRequests'
> & {
  pois?: Poi[]
  poiCoverage?: Record<string, string>
  preview: Result
  checklistRequests?: Snapshot[]
  serviceNames: Record<string, { vi: string; en: string }>
}
const link = (applicationId: string): Link => ({
  applicationId,
  role: 'PRIORITY',
  sharing: 'SHARED',
})
export function readPois(
  body: Pick<PoiBody, 'pois' | 'serviceApplications'>,
): Poi[] {
  return (
    body.pois ??
    body.serviceApplications.flatMap((a) =>
      (a.focusPoints ?? []).map((p): Poi => ({
        id: p.id,
        objectId: a.objectId,
        kind: 'POINT',
        vertices: [[p.longitude, p.latitude]],
        description: p.description,
        links: [link(a.applicationId)],
      })),
    )
  )
}
export function splitPoi(
  pois: Poi[],
  id: string,
  app: string,
  copy: Poi,
  code?: string | null,
) {
  return [
    ...pois.map((p) =>
      p.id === id
        ? {
            ...p,
            links: p.links.filter(
              (l) =>
                l.applicationId !== app || (l.code ?? null) !== (code ?? null),
            ),
          }
        : p,
    ),
    copy,
  ]
}

export function PoiMap({
  zone,
  object,
  rows,
  draw,
  tr,
}: {
  zone: Geometry
  object: Geometry
  rows: Poi[]
  draw?: (p: Point) => void
  tr: Tr
}) {
  const { geo, screen, path } = projection([zone])
  return (
    <svg
      viewBox="0 0 720 420"
      className="od-poi-map"
      aria-label={tr('Bản đồ mục tiêu quan sát', 'Observation target map')}
      onClick={(e) => {
        const matrix = e.currentTarget.getScreenCTM()
        if (!draw || !matrix) return
        const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
          matrix.inverse(),
        )
        draw(geo([point.x, point.y]))
      }}
    >
      <path d={path(zone)} stroke="#183f7a" fill="#e6edf7" fillRule="evenodd" />
      <path
        d={path(object)}
        fill="#b9dcff"
        stroke="#1567ca"
        strokeWidth={2}
        fillRule="evenodd"
      />
      {rows.map((p, i) => {
        const points = p.vertices.map((v) => screen(v))
        const line = points.map((v) => v.join(',')).join(' ')
        return (
          <g key={p.id} stroke="#ba480e" strokeWidth={3}>
            {p.kind === 'POLYGON' ? (
              <polygon points={line} fill="#f786373d" />
            ) : (
              <polyline points={line} fill="none" />
            )}
            {points.map(([x, y], j) => (
              <circle key={j} cx={x} cy={y} r={6} fill="white" />
            ))}
            {points.length > 0 && (
              <text
                x={points[0][0] + 10}
                y={points[0][1] - 8}
                fontSize={19}
                stroke="none"
              >
                {i + 1}
                {p.floor ? ' · ' + p.floor : ''}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
type Props = {
  body: PoiBody
  tr: Tr
  disabled: boolean
  save: (rows: Poi[]) => Promise<void>
}
export function PoiPanel({ body, tr, disabled, save }: Props) {
  const askOrder = useOrderConfirm()
  const [objectId, choose] = useState(body.objects[0]?.id)
  const [draft, set] = useState<Poi>()
  const [split, detach] = useState<{
    id: string
    app: string
    code?: string | null
  }>()
  const [error, fail] = useState('')
  const [saving, wait] = useState(false)
  const item = body.objects.find((o) => o.id === objectId) ?? body.objects[0]
  if (!item) return null
  const all = readPois(body)
  const rows = all.filter((p) => p.objectId === item.id)
  const nearby =
    draft?.kind === 'POINT' &&
    draft.vertices.length === 1 &&
    rows.some(
      (p) =>
        p.kind === 'POINT' &&
        p.id !== draft.id &&
        p.id !== split?.id &&
        p.vertices.length === 1 &&
        (p.floor ?? '').trim() === (draft.floor ?? '').trim() &&
        haversineDistanceM(
          { lon: p.vertices[0][0], lat: p.vertices[0][1] },
          { lon: draft.vertices[0][0], lat: draft.vertices[0][1] },
        ) <= 3,
    )
  const apps = body.serviceApplications.filter((a) => a.objectId === item.id)
  const names = new Map(
    apps.map((a) => {
      const s = a.serviceId && body.serviceNames[a.serviceId]
      return [
        a.applicationId,
        s
          ? tr(s.vi, s.en)
          : (body.customServiceRequests?.find(
              (r) => r.requestId === a.customRequestId,
            )?.name ?? tr('Khác', 'Other')),
      ]
    }),
  )
  const kinds = {
    POINT: tr('Điểm', 'Point'),
    LINE: tr('Tuyến', 'Line'),
    POLYGON: tr('Vùng', 'Polygon'),
    RELATIVE: tr('Vị trí tương đối', 'Relative location'),
    WHOLE: tr('Toàn đối tượng', 'Entire object'),
  }
  const min = { POINT: 1, LINE: 2, POLYGON: 3, RELATIVE: 0, WHOLE: 0 }
  const max = { POINT: 1, LINE: 50, POLYGON: 100, RELATIVE: 0, WHOLE: 0 }
  const valid =
    draft &&
    draft.links.length > 0 &&
    draft.vertices.length >= min[draft.kind] &&
    (draft.kind !== 'RELATIVE' ||
      [draft.floor, draft.direction, draft.description].some((x) => x?.trim()))
  const zone = body.area.coverageArea
  const shape = item.geometry ?? zone
  function open(p: Poi, source?: Link) {
    fail('')
    detach(
      source
        ? { id: p.id, app: source.applicationId, code: source.code }
        : undefined,
    )
    set(
      source
        ? {
            ...p,
            id: crypto.randomUUID(),
            links: [source],
          }
        : p,
    )
  }
  function change(p: Partial<Poi>) {
    if (draft) {
      set({ ...draft, ...p })
      fail('')
    }
  }
  function update(l: Link, values: Partial<Link>) {
    change({
      links: draft?.links.map((x) => (x === l ? { ...x, ...values } : x)),
    })
  }
  async function submit(next: Poi[]) {
    for (const r of body.checklistRequests ?? [])
      for (const t of r.original.targets) {
        if (
          t.pointId &&
          !next.some(
            (p) =>
              p.id === t.pointId &&
              p.links.some((l) => l.applicationId === t.applicationId),
          )
        ) {
          fail(
            tr(
              'Hãy chuyển yêu cầu tư vấn sang vị trí khác trước khi tách hoặc gỡ',
              'Reassign the advice request before detaching or removing',
            ) +
              ' · ' +
              r.original.name,
          )
          return
        }
      }
    wait(true)
    fail('')
    try {
      await save(next)
      set(undefined)
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : tr('Không thể lưu vị trí', 'Cannot save target'),
      )
    } finally {
      wait(false)
    }
  }
  const busy = disabled || saving
  return (
    <section className="od-pois">
      <header>
        <strong>
          {tr('Vị trí quan sát', 'Observation targets')} · {all.length}/250
        </strong>
        <select
          aria-label={tr('Đối tượng quan sát', 'Observed object')}
          value={item.id}
          onChange={(e) => choose(e.target.value)}
        >
          {body.objects.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <Button
          disabled={busy || rows.length >= 15 || all.length >= 250}
          onClick={() =>
            open({
              id: crypto.randomUUID(),
              objectId: item.id,
              kind: 'POINT',
              vertices: [],
              links: apps.length === 1 ? [link(apps[0].applicationId)] : [],
            })
          }
        >
          {tr('Thêm vị trí', 'Add target')}
        </Button>
      </header>
      {!draft && error && <Alert type="error" message={error} />}
      {rows.length > 0 && (
        <details>
          <summary>
            {tr('Xem bản đồ', 'Show map')} · {rows.length}/15
          </summary>
          <PoiMap zone={zone} object={shape} rows={rows} tr={tr} />
        </details>
      )}
      {rows.map((p, i) => {
        const status = body.poiCoverage?.[p.id]
        return (
          <article key={p.id}>
            <div>
              <b>
                {i + 1}.{' '}
                {[
                  kinds[p.kind],
                  p.description,
                  p.floor && tr('Tầng ', 'Floor ') + p.floor,
                  p.direction,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </b>
              {status === 'NEAR' && (
                <Tag color="orange">{tr('Lệch đến 3 m', 'Within 3 m')}</Tag>
              )}
              {(status === 'REVIEW' ||
                p.links.some((l) => l.sharing === 'MANAGER')) && (
                <Tag color="gold">{tr('Cần xem xét', 'Needs review')}</Tag>
              )}
              <div>
                {[
                  ...new Set(p.links.map((l) => names.get(l.applicationId))),
                ].join(' · ')}
              </div>
            </div>
            <Button disabled={busy} onClick={() => open(p)}>
              {tr('Chỉnh vị trí', 'Edit target')}
            </Button>
            <Button
              disabled={busy}
              danger
              onClick={async () => {
                if (
                  await askOrder(
                    tr('Gỡ vị trí', 'Remove point'),
                    tr(
                      'Gỡ vị trí khỏi mọi dịch vụ?',
                      'Remove from all services?',
                    ),
                    true,
                  )
                )
                  void submit(all.filter((x) => x.id !== p.id))
              }}
            >
              {tr('Gỡ vị trí', 'Remove target')}
            </Button>
          </article>
        )
      })}
      <Drawer
        width="min(650px,100vw)"
        title={item.name + ' · ' + tr('Vị trí quan sát', 'Observation target')}
        open={!!draft}
        onClose={() => {
          if (!saving) {
            set(undefined)
            fail('')
          }
        }}
        footer={
          <Button
            type="primary"
            disabled={!valid || busy}
            loading={saving}
            onClick={() => {
              if (!draft || !valid) return
              const next = split
                ? splitPoi(all, split.id, split.app, draft, split.code)
                : all.some((p) => p.id === draft.id)
                  ? all.map((p) => (p.id === draft.id ? draft : p))
                  : [...all, draft]
              void submit(next)
            }}
          >
            {tr('Lưu vị trí', 'Save target')}
          </Button>
        }
      >
        {draft && (
          <div className="od-poi-form">
            {nearby && (
              <Alert
                type="info"
                message={tr(
                  'Có điểm khác trong phạm vi 3 m trên cùng tầng. Kiểm tra trước khi lưu. Hai điểm vẫn được giữ riêng.',
                  'Another point is within 3 m on this floor. Check before saving. Both points will remain distinct.',
                )}
              />
            )}
            {draft.links.length > 1 && (
              <Alert
                type="info"
                message={tr(
                  'Sửa chung sẽ cập nhật mọi liên kết. Chọn sửa riêng bên dưới để tách một liên kết.',
                  'Shared edits affect all links. Edit separately to detach a link.',
                )}
              />
            )}
            <label>
              {tr('Loại vị trí', 'Target type')}
              <select
                value={draft.kind}
                onChange={(e) =>
                  change({ kind: e.target.value as Poi['kind'], vertices: [] })
                }
              >
                {Object.entries(kinds).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {min[draft.kind] > 0 && (
              <>
                <small>
                  {tr(
                    'Chạm bản đồ để vẽ. Xanh đậm là đối tượng. Không vượt ranh giới đơn.',
                    'Tap to draw. The object is blue. Stay inside the order boundary.',
                  )}
                </small>
                <PoiMap
                  zone={zone}
                  object={shape}
                  rows={[draft]}
                  tr={tr}
                  draw={(p) => {
                    if (draft.kind === 'POINT') change({ vertices: [p] })
                    else if (draft.vertices.length < max[draft.kind])
                      change({ vertices: [...draft.vertices, p] })
                  }}
                />
                <div>
                  {draft.vertices.length}/{max[draft.kind]} ·{' '}
                  <Button
                    disabled={!draft.vertices.length}
                    onClick={() =>
                      change({ vertices: draft.vertices.slice(0, -1) })
                    }
                  >
                    {tr('Bỏ đỉnh cuối', 'Undo vertex')}
                  </Button>{' '}
                  <Button onClick={() => change({ vertices: [] })}>
                    {tr('Vẽ lại', 'Redraw')}
                  </Button>
                </div>
              </>
            )}
            <label>
              {tr('Mô tả vị trí', 'Description')}
              <Input
                maxLength={500}
                value={draft.description ?? ''}
                onChange={(e) => change({ description: e.target.value })}
              />
            </label>
            <label>
              {tr('Tầng', 'Floor')}
              <Input
                maxLength={60}
                value={draft.floor ?? ''}
                onChange={(e) => change({ floor: e.target.value })}
              />
            </label>
            <label>
              {tr('Mặt hoặc hướng', 'Side or direction')}
              <Input
                maxLength={80}
                value={draft.direction ?? ''}
                onChange={(e) => change({ direction: e.target.value })}
              />
            </label>
            <strong>
              {tr('Liên kết dịch vụ và công việc', 'Link services and tasks')}
            </strong>
            {apps
              .filter((a) => !split || a.applicationId === split.app)
              .map((a) => {
                const id = a.applicationId
                const links = draft.links.filter((x) => x.applicationId === id)
                const tasks = body.preview.tasks.filter((t) =>
                  t.sources.some((s) => s.applicationId === id),
                )
                const unused = tasks.find(
                  (t) => !links.some((l) => l.code === t.code),
                )
                return (
                  <fieldset key={id}>
                    <Checkbox
                      checked={!!links.length}
                      disabled={!!split}
                      onChange={(e) =>
                        change({
                          links: e.target.checked
                            ? [...draft.links, link(id)]
                            : draft.links.filter((x) => x.applicationId !== id),
                        })
                      }
                    >
                      {names.get(id)}
                    </Checkbox>
                    {links.map((l) => (
                      <div className="od-poi-link" key={l.code ?? '*'}>
                        <select
                          aria-label={tr('Công việc', 'Task')}
                          value={l.code ?? ''}
                          onChange={(e) =>
                            update(l, { code: e.target.value || null })
                          }
                        >
                          {links.length === 1 && (
                            <option value="">
                              {tr('Tất cả công việc', 'All tasks')}
                            </option>
                          )}
                          {tasks
                            .filter(
                              (t) =>
                                !links.some(
                                  (x) => x !== l && x.code === t.code,
                                ),
                            )
                            .map((t) => (
                              <option value={t.code} key={t.code}>
                                {tr(t.titleVi, t.titleEn)}
                              </option>
                            ))}
                        </select>
                        <select
                          aria-label={tr('Vai trò', 'Role')}
                          value={l.role}
                          onChange={(e) =>
                            update(l, { role: e.target.value as Link['role'] })
                          }
                        >
                          <option value="REFERENCE">
                            {tr('Tham khảo', 'Reference')}
                          </option>
                          <option value="PRIORITY">
                            {tr('Ưu tiên', 'Priority')}
                          </option>
                          <option value="REQUIRED">
                            {tr('Bắt buộc', 'Required')}
                          </option>
                        </select>
                        <select
                          aria-label={tr('Bằng chứng', 'Evidence')}
                          value={l.sharing}
                          onChange={(e) =>
                            update(l, {
                              sharing: e.target.value as Link['sharing'],
                            })
                          }
                        >
                          <option value="SHARED">
                            {tr('Cho phép dùng chung', 'Allow sharing')}
                          </option>
                          <option value="SEPARATE">
                            {tr('Bằng chứng riêng', 'Separate evidence')}
                          </option>
                          <option value="MANAGER">
                            {tr('Manager xác định', 'Manager decides')}
                          </option>
                        </select>
                        {rows.find(
                          (p) =>
                            p.id === draft.id &&
                            p.links.length > 1 &&
                            p.links.some(
                              (x) =>
                                x.applicationId === id &&
                                (x.code ?? null) === (l.code ?? null),
                            ),
                        ) && (
                          <Button onClick={() => open(draft, l)}>
                            {tr('Sửa riêng', 'Edit separately')} ·{' '}
                            {names.get(id)}
                          </Button>
                        )}
                        {links.length > 1 && (
                          <Button
                            onClick={() =>
                              change({
                                links: draft.links.filter((x) => x !== l),
                              })
                            }
                          >
                            {tr('Gỡ liên kết', 'Unlink')}
                          </Button>
                        )}
                      </div>
                    ))}
                    {!split && unused && links[0]?.code && (
                      <Button
                        onClick={() =>
                          change({
                            links: [
                              ...draft.links,
                              { ...link(id), code: unused.code },
                            ],
                          })
                        }
                      >
                        {tr('Thêm công việc liên kết', 'Link another task')}
                      </Button>
                    )}
                  </fieldset>
                )
              })}
            {error && <Alert type="error" message={error} />}
          </div>
        )}
      </Drawer>
    </section>
  )
}

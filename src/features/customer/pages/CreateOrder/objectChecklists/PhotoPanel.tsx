import { useOrderConfirm } from '../useOrderConfirm'
import { useState, useId } from 'react'
import { Alert, Button, Checkbox, Drawer, Input } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { normalizePhoto } from '../objects/normalizePhoto'
import { Preview } from '../objects/ReferencePhotos'
import type { Tr } from '../objects/draft'
import { readPois, type PoiBody } from './PoiPanel'
import './PhotoPanel.css'

type Point = { x: number; y: number }
type Mark = Point & {
  kind: 'PIN' | 'BOX' | 'ARROW' | 'NOTE'
  x2?: number | null
  y2?: number | null
  note?: string | null
}
type Target = {
  objectId: string
  poiId?: string | null
  applicationId?: string | null
  code?: string | null
  requestId?: string | null
}
type Link = Target & {
  purpose: 'IDENTITY' | 'ISSUE' | 'EXPECTED' | 'BEFORE' | 'OTHER'
}
export type Photo = { fileId: string; links: Link[]; marks: Mark[] }
type Props = {
  body: PoiBody & { checklistPhotos?: Photo[] }
  requestsOnly?: boolean
  uploading?: (busy: boolean) => void
  draftId: string
  disabled: boolean
  tr: Tr
  save: (photos: Photo[]) => Promise<void>
}
const key = (t: Target) =>
  [t.objectId, t.applicationId, t.code, t.poiId, t.requestId].join('/')
export function replacePhoto(rows: Photo[], oldId: string, photo: Photo) {
  return [
    ...rows.filter((r) => r.fileId !== oldId && r.fileId !== photo.fileId),
    ...(photo.links.length ? [photo] : []),
  ]
}
function MarkEditor({
  path,
  photo,
  change,
  tr,
}: {
  path: string
  photo: Photo
  change: (p: Photo) => void
  tr: Tr
}) {
  const [kind, tool] = useState<Mark['kind']>('PIN')
  const [start, begin] = useState<Point>()
  const [note, text] = useState('')
  const id = useId()
  const labels = {
    PIN: tr('Ghim', 'Pin'),
    BOX: tr('Vùng', 'Box'),
    ARROW: tr('Mũi tên', 'Arrow'),
    NOTE: tr('Ghi chú', 'Note'),
  }
  const marks = photo.marks
  function click(point: Point) {
    if (marks.length >= 10 || (kind === 'NOTE' && !note.trim())) return
    const pair = kind === 'BOX' || kind === 'ARROW'
    if (pair && !start) {
      begin(point)
      return
    }
    if (
      start &&
      ((point.x === start.x && point.y === start.y) ||
        (kind === 'BOX' && (point.x === start.x || point.y === start.y)))
    )
      return
    const mark: Mark = {
      kind,
      note: note.trim() || null,
      ...(start ? { ...start, x2: point.x, y2: point.y } : point),
    }
    change({ ...photo, marks: [...marks, mark] })
    text('')
    begin(undefined)
  }
  return (
    <div className="od-mark-editor">
      <div className="od-photo-tools">
        {Object.entries(labels).map(([k, v]) => (
          <Button
            key={k}
            type={k === kind ? 'primary' : 'default'}
            onClick={() => {
              tool(k as Mark['kind'])
              begin(undefined)
            }}
          >
            {v}
          </Button>
        ))}
        <Button
          disabled={!marks.length && !start}
          onClick={() =>
            start
              ? begin(undefined)
              : change({ ...photo, marks: marks.slice(0, -1) })
          }
        >
          {tr('Hoàn tác', 'Undo')}
        </Button>
      </div>
      <Input
        value={note}
        maxLength={500}
        onChange={(e) => text(e.target.value)}
        placeholder={
          kind === 'NOTE'
            ? tr('Nhập ghi chú trước khi đặt', 'Enter a note first')
            : tr('Chú thích tùy chọn', 'Optional caption')
        }
      />
      <small>
        {marks.length}/10 ·{' '}
        {start
          ? tr('Chạm điểm kết thúc', 'Tap the end point')
          : tr(
              'Chạm vào ảnh để đánh dấu. Vùng và mũi tên cần hai điểm.',
              'Tap the image. Boxes and arrows need two points.',
            )}
      </small>
      <Preview
        key={photo.fileId}
        path={path + '/' + photo.fileId}
        label={tr('Ảnh tham khảo', 'Reference photo')}
        tr={tr}
        render={(src) => (
          <div className="od-photo-canvas">
            <img
              src={src}
              draggable={false}
              alt={tr('Ảnh tham khảo', 'Reference photo')}
            />
            <svg
              aria-label={tr('Đánh dấu ảnh', 'Annotate photo')}
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                if (r.width && r.height)
                  click({
                    x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
                    y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
                  })
              }}
            >
              <defs>
                <marker
                  id={id}
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path fill="#f43c19" d="M0 0L6 3L0 6Z" />
                </marker>
              </defs>
              {marks.map((m, i) => {
                const x = m.x * 1000,
                  y = m.y * 1000,
                  x2 = (m.x2 ?? m.x) * 1000,
                  y2 = (m.y2 ?? m.y) * 1000
                return (
                  <g key={i} stroke="#f43c19" strokeWidth="6" fill="#f43c1922">
                    {m.kind === 'BOX' && (
                      <rect
                        x={Math.min(x, x2)}
                        y={Math.min(y, y2)}
                        width={Math.abs(x - x2)}
                        height={Math.abs(y - y2)}
                      />
                    )}
                    {m.kind === 'ARROW' && (
                      <line
                        x1={x}
                        y1={y}
                        x2={x2}
                        y2={y2}
                        markerEnd={'url(#' + id + ')'}
                      />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r="21"
                      fill="#bf331b"
                      stroke="white"
                      strokeWidth="3"
                    />
                    <text
                      x={x}
                      y={y + 10}
                      fontSize="28"
                      fill="white"
                      textAnchor="middle"
                      stroke="none"
                    >
                      {i + 1}
                    </text>
                  </g>
                )
              })}
              {start && (
                <circle
                  cx={start.x * 1000}
                  cy={start.y * 1000}
                  r="12"
                  fill="gold"
                  stroke="black"
                />
              )}
            </svg>
          </div>
        )}
      />
      {!!marks.length && (
        <ol>
          {marks.map((m, i) => (
            <li key={i}>
              {labels[m.kind]} {m.note}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
export function PhotoPanel({
  requestsOnly,
  uploading,
  draftId,
  body,
  disabled,
  tr,
  save,
}: Props) {
  const askOrder = useOrderConfirm()
  const [objectId, choose] = useState(body.objects[0]?.id)
  const [photo, set] = useState<Photo>()
  const [oldId, replace] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [show, expand] = useState(false)
  const [uploaded, remember] = useState<Record<string, string>>({})
  const obj = body.objects.find((o) => o.id === objectId) ?? body.objects[0]
  if (!obj) return null
  const photos = body.checklistPhotos ?? []
  const path = '/api/order-drafts/' + draftId + '/references'
  const ids = new Set(obj.referenceIds ?? [])
  for (const [fileId, owner] of Object.entries(uploaded))
    if (owner === obj.id) ids.add(fileId)
  const targets: { t: Target; label: string }[] = []
  for (const a of body.serviceApplications.filter(
    (a) => a.objectId === obj.id,
  )) {
    for (const id of a.referenceIds ?? []) ids.add(id)
    const custom = body.customServiceRequests?.find(
      (r) => r.requestId === a.customRequestId,
    )
    for (const id of custom?.referenceIds ?? []) ids.add(id)
    const name = a.serviceId && body.serviceNames[a.serviceId]
    for (const task of body.preview.tasks.filter(
      (t) =>
        t.objectId === obj.id &&
        t.sources.some((s) => s.applicationId === a.applicationId),
    ))
      targets.push({
        t: {
          objectId: obj.id,
          applicationId: a.applicationId,
          code: task.code,
        },
        label:
          (name ? tr(name.vi, name.en) : (custom?.name ?? '')) +
          ' · ' +
          tr(task.titleVi, task.titleEn),
      })
  }
  readPois(body)
    .filter((p) => p.objectId === obj.id)
    .forEach((p, i) =>
      targets.push({
        t: { objectId: obj.id, poiId: p.id },
        label:
          'POI ' +
          (i + 1) +
          ' · ' +
          [p.description, p.floor, p.direction].filter(Boolean).join(' '),
      }),
    )
  if (requestsOnly) targets.length = 0
  for (const { original: r } of body.checklistRequests ?? [])
    if (r.targets.some((t) => t.objectId === obj.id))
      targets.push({
        t: { objectId: obj.id, requestId: r.requestId },
        label: tr('Yêu cầu', 'Request') + ' · ' + r.name,
      })
  for (const p of photos)
    if (p.links.some((l) => l.objectId === obj.id)) ids.add(p.fileId)
  const purposes = {
    IDENTITY: tr('Nhận diện', 'Identification'),
    ISSUE: tr('Minh họa vấn đề', 'Issue'),
    EXPECTED: tr('Kết quả mong muốn', 'Expected result'),
    BEFORE: tr('Tình trạng trước', 'Before'),
    OTHER: tr('Khác', 'Other'),
  }
  const locked = disabled || busy
  async function upload(file: File, prior?: Photo) {
    if (
      prior &&
      !(await askOrder(
        tr('Thay ảnh', 'Replace photo'),
        tr(
          'Thay ảnh tại tất cả liên kết checklist, vị trí và yêu cầu của ảnh này? Chú thích cũ sẽ không chuyển sang ảnh mới. Ảnh ở bước dịch vụ và đối tượng vẫn giữ nguyên.',
          'Replace this photo across its task, target and request links? Annotations will be cleared. Earlier service and object photos stay unchanged.',
        ),
      ))
    )
      return
    wait(true)
    uploading?.(true)
    fail('')
    try {
      const form = new FormData()
      form.append(
        'file',
        await normalizePhoto(file, 10, 40_000_000),
        'reference.jpg',
      )
      form.append('requestId', crypto.randomUUID())
      form.append('objectId', obj.id)
      const fileId = await apiRequest<string>(path, {
        method: 'POST',
        body: form,
        timeoutMs: 60000,
      })
      if (!prior) replace('')
      remember((prev) => ({ ...prev, [fileId]: obj.id }))
      set({
        fileId,
        links:
          prior?.links ??
          (requestsOnly && targets.length === 1
            ? [{ ...targets[0].t, purpose: 'EXPECTED' }]
            : []),
        marks: [],
      })
    } catch (e) {
      fail(
        e instanceof Error && !['size', 'format', 'canvas'].includes(e.message)
          ? e.message
          : tr(
              'Kiểm tra ảnh JPEG, PNG hoặc WebP, tối đa 10 MiB và 40 MP.',
              'Check JPEG, PNG or WebP, up to 10 MiB and 40 MP.',
            ),
      )
    } finally {
      uploading?.(false)
      wait(false)
    }
  }
  const picker = (prior?: Photo) => (
    <label className="od-photo-picker">
      {prior
        ? tr('Thay ảnh', 'Replace photo')
        : tr('Tải ảnh lên', 'Upload photo')}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={locked || !targets.length}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void upload(f, prior)
        }}
      />
    </label>
  )
  const problem = error && <Alert type="error" message={error} />
  return (
    <section className="od-photos">
      <div className="od-photo-tools">
        <strong>{tr('Ảnh tham khảo', 'Reference photos')}</strong>
        {!requestsOnly && (
          <select
            aria-label={tr('Đối tượng của ảnh', 'Photo object')}
            value={obj.id}
            disabled={locked}
            onChange={(e) => {
              choose(e.target.value)
              fail('')
            }}
          >
            {body.objects.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
        <Button onClick={() => expand(!show)}>
          {tr('Thư viện ảnh', 'Photo library')} ({ids.size})
        </Button>
        {picker()}
      </div>
      <small>
        {busy
          ? tr('Đang xử lý…', 'Processing…')
          : targets.length
            ? tr(
                'Chỉ để tham khảo, không dùng làm bằng chứng nhiệm vụ.',
                'Reference only. Not mission evidence.',
              )
            : tr(
                'Thêm công việc, vị trí hoặc yêu cầu trước.',
                'Add a task, target or request first.',
              )}
      </small>
      {!photo && problem}
      {show && (
        <div className="od-photo-tools">
          {[...ids].map((id, i) => {
            const saved = photos.find((p) => p.fileId === id)
            return (
              <div key={id}>
                <Preview
                  path={path + '/' + id}
                  label={tr('Ảnh ', 'Photo ') + (i + 1)}
                  tr={tr}
                />
                <Button
                  disabled={locked}
                  onClick={() => {
                    fail('')
                    replace(id)
                    set(saved ?? { fileId: id, links: [], marks: [] })
                  }}
                >
                  {tr('Chọn ảnh', 'Select photo')} {i + 1} ·{' '}
                  {saved?.links.length ?? 0}
                </Button>
              </div>
            )
          })}
        </div>
      )}
      <Drawer
        open={!!photo}
        width="min(720px,100vw)"
        title={obj.name + ' · ' + tr('Ảnh tham khảo', 'Reference photos')}
        onClose={() => {
          if (!busy) {
            set(undefined)
            fail('')
          }
        }}
        footer={
          <Button
            type="primary"
            loading={busy}
            disabled={
              !photo ||
              locked ||
              (!photo.links.length && !photos.some((p) => p.fileId === oldId))
            }
            onClick={async () => {
              if (!photo) return
              if (
                !photo.links.length &&
                !(await askOrder(
                  tr('Gỡ liên kết', 'Remove link'),
                  tr(
                    'Gỡ liên kết cuối cùng và chú thích của ảnh?',
                    'Remove the last link and annotations?',
                  ),
                  true,
                ))
              )
                return
              wait(true)
              fail('')
              try {
                await save(replacePhoto(photos, oldId, photo))
                remember((prev) => {
                  const next = { ...prev }
                  delete next[photo.fileId]
                  delete next[oldId]
                  return next
                })
                set(undefined)
                expand(true)
              } catch (e) {
                fail(
                  e instanceof Error
                    ? e.message
                    : tr('Không thể lưu ảnh', 'Cannot save photo'),
                )
              } finally {
                wait(false)
              }
            }}
          >
            {tr('Lưu liên kết ảnh', 'Save photo links')}
          </Button>
        }
      >
        {photo && (
          <div className="od-photo-detail">
            <MarkEditor
              key={photo.fileId}
              path={path}
              photo={photo}
              change={set}
              tr={tr}
            />
            {picker(photo)}
            <strong>
              {tr('Dùng ảnh cho', 'Use photo for')} · {photo.links.length}
            </strong>
            {targets.map(({ t, label }) => {
              const chosen = photo.links.find((l) => key(l) === key(t))
              return (
                <div key={key(t)} className="od-photo-tools">
                  <Checkbox
                    checked={!!chosen}
                    onChange={(e) =>
                      set({
                        ...photo,
                        links: e.target.checked
                          ? [...photo.links, { ...t, purpose: 'IDENTITY' }]
                          : photo.links.filter((l) => l !== chosen),
                      })
                    }
                  >
                    {label}
                  </Checkbox>
                  {chosen && (
                    <select
                      aria-label={tr('Mục đích', 'Purpose') + ' ' + label}
                      value={chosen.purpose}
                      onChange={(e) =>
                        set({
                          ...photo,
                          links: photo.links.map((l) =>
                            l === chosen
                              ? {
                                  ...l,
                                  purpose: e.target.value as Link['purpose'],
                                }
                              : l,
                          ),
                        })
                      }
                    >
                      {Object.entries(purposes).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )
            })}
            {problem}
          </div>
        )}
      </Drawer>
    </section>
  )
}

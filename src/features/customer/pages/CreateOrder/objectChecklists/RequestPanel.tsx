import { useOrderConfirm } from '../useOrderConfirm'
import { useState } from 'react'
import { Alert, Button, Checkbox, Drawer, Input, InputNumber, Tag } from 'antd'
import type { BodyV2, Tr } from '../objects/draft'
import type { Result } from './ChecklistPreview'
import { readPois, type Poi } from './PoiPanel'
import type { Photo } from './PhotoPanel'
import './RequestPanel.css'

type Target = {
  level: 'ORDER' | 'OBJECT' | 'SERVICE' | 'CHECKLIST' | 'EVIDENCE' | 'POI'
  objectId?: string | null
  applicationId?: string | null
  code?: string | null
  groupKey?: string | null
  pointId?: string | null
}
type Field =
  | 'MEDIA'
  | 'RESULT'
  | 'IMAGES'
  | 'VIDEOS'
  | 'SECONDS'
  | 'ANGLE'
  | 'LOCATION'
  | 'CRITERIA'
export type Original = {
  requestId: string
  kind: 'WORK' | 'ADVICE'
  name: string
  description: string
  location?: string | null
  expectedResult?: string | null
  angles?: string | null
  sourceCode?: string | null
  priority?: 'NORMAL' | 'HIGH' | null
  images?: number | null
  videos?: number | null
  seconds?: number | null
  adviceFields: Field[]
  targets: Target[]
}
export type Snapshot = {
  original: Original
  reviewStatus?: string | null
  adviceStatus?: string | null
}
type Props = {
  body: Pick<
    BodyV2,
    'objects' | 'serviceApplications' | 'customServiceRequests'
  > & {
    preview: Result
    serviceNames: Record<string, { vi: string; en: string }>
    checklistRequests?: Snapshot[]
    checklistPhotos?: Photo[]
    pois?: Poi[]
  }
  tr: Tr
  disabled: boolean
  scope?: {
    objectId: string
    applicationId: string
    otherCount: number
    otherWork: number
  }
  save: (requests: Original[]) => void
}
function key(t: Target) {
  return [
    t.level,
    t.objectId,
    t.applicationId,
    t.code,
    t.groupKey,
    t.pointId,
  ].join('/')
}

export function RequestPanel({ body, tr, disabled, save, scope }: Props) {
  const askOrder = useOrderConfirm()
  const [draft, set] = useState<Original>()
  const rows = body.checklistRequests ?? []
  const originals = rows.map((r) => r.original)
  const linked = (id: string) =>
    body.checklistPhotos?.flatMap((p) =>
      p.links.filter((l) => l.requestId === id),
    ) ?? []
  const missingTarget =
    draft &&
    linked(draft.requestId).some(
      (l) => !draft.targets.some((t) => t.objectId === l.objectId),
    )
  const pois = readPois(body)
  const order: Target = { level: 'ORDER' }
  const targets = new Map<string, { target: Target; label: string }>()
  function add(target: Target, label: string) {
    targets.set(key(target), { target, label })
  }
  add(order, tr('Toàn đơn', 'Entire order'))
  for (const o of body.objects) {
    add({ level: 'OBJECT', objectId: o.id }, o.name)
    for (const a of body.serviceApplications.filter(
      (a) => a.objectId === o.id,
    )) {
      const name = a.serviceId ? body.serviceNames[a.serviceId] : undefined
      const custom = body.customServiceRequests?.find(
        (r) => r.requestId === a.customRequestId,
      )
      const label =
        o.name +
        ' › ' +
        (name
          ? tr(name.vi, name.en)
          : tr('Khác', 'Other') + ' · ' + (custom?.name ?? ''))
      const service = { objectId: o.id, applicationId: a.applicationId }
      add({ ...service, level: 'SERVICE' }, label)
      for (const [i, p] of pois
        .filter((p) => p.links.some((l) => l.applicationId === a.applicationId))
        .entries())
        add(
          { ...service, level: 'POI', pointId: p.id },
          label +
            ' › POI ' +
            (i + 1) +
            ' ' +
            [p.description, p.floor, p.direction].filter(Boolean).join(' · '),
        )
      for (const t of body.preview.tasks.filter((t) =>
        t.sources.some((s) => s.applicationId === a.applicationId),
      )) {
        const title = label + ' › ' + tr(t.titleVi, t.titleEn)
        add({ ...service, level: 'CHECKLIST', code: t.code }, title)
        for (const g of t.evidence?.groups ?? [])
          add(
            { ...service, level: 'EVIDENCE', code: t.code, groupKey: g.key },
            title + ' › ' + tr('Bằng chứng', 'Evidence') + ' ' + g.key,
          )
      }
    }
  }
  const fields: Record<Field, string> = {
    RESULT: tr('Kết quả', 'Result'),
    MEDIA: tr('Loại bằng chứng', 'Media type'),
    IMAGES: tr('Số ảnh', 'Photos'),
    VIDEOS: tr('Số video', 'Videos'),
    SECONDS: tr('Thời lượng', 'Duration'),
    ANGLE: tr('Góc chụp', 'Angle'),
    LOCATION: tr('Vị trí', 'Location'),
    CRITERIA: tr('Tiêu chí nghiệm thu', 'Acceptance criteria'),
  }
  const work = scope
    ? tr('Thêm yêu cầu bổ sung', 'Add a task')
    : tr('Thêm yêu cầu', 'Add request')
  const advice = tr('Nhờ tư vấn', 'Ask for advice')
  function start(kind: Original['kind']) {
    set({
      kind,
      requestId: crypto.randomUUID(),
      name: '',
      description: '',
      priority: 'NORMAL',
      adviceFields: [],
      targets: scope
        ? [
            {
              level: 'SERVICE',
              objectId: scope.objectId,
              applicationId: scope.applicationId,
            },
          ]
        : kind === 'ADVICE'
          ? [order]
          : body.objects.length === 1
            ? [{ level: 'OBJECT', objectId: body.objects[0].id }]
            : [],
    })
  }
  function patch(changes: Partial<Original>) {
    if (draft) set({ ...draft, ...changes })
  }
  const apps = originals
    .filter((r) => r.kind === 'WORK' && r.requestId !== draft?.requestId)
    .flatMap((r) => r.targets)
  const tooMany =
    draft?.kind === 'WORK' &&
    (apps.length + draft.targets.length + (scope?.otherWork ?? 0) > 30 ||
      draft.targets.some(
        (t) => apps.filter((a) => a.objectId === t.objectId).length >= 10,
      ))
  const missingVideo =
    draft?.seconds != null &&
    draft.videos == null &&
    !draft.adviceFields.includes('VIDEOS')
  const valid =
    draft &&
    !missingTarget &&
    draft.name.trim().length >= 5 &&
    draft.description.trim().length >= 10 &&
    draft.targets.length > 0 &&
    !tooMany &&
    !missingVideo &&
    draft.targets.every((t) => targets.has(key(t)))
  const editing = originals.some((r) => r.requestId === draft?.requestId)
  return (
    <section className="od-requests">
      <header>
        <strong>
          {scope
            ? body.objects[0].name +
              ' · ' +
              tr('Yêu cầu riêng', 'Custom requests')
            : tr('Yêu cầu bổ sung và tư vấn', 'Custom tasks and advice')}{' '}
          · {rows.length}
        </strong>
        <Button
          disabled={disabled || rows.length + (scope?.otherCount ?? 0) >= 60}
          type="primary"
          onClick={() => start('WORK')}
        >
          + {work}
        </Button>
        <Button
          disabled={disabled || rows.length + (scope?.otherCount ?? 0) >= 60}
          onClick={() => start('ADVICE')}
        >
          {advice}
        </Button>
      </header>
      <small>
        {scope
          ? tr(
              'Cần thêm công việc ngoài danh sách? Mô tả việc cần làm hoặc nhờ quản lý tư vấn trước khi báo giá.',
              'Need something else? Describe it or ask for advice before the quote.',
            )
          : tr(
              'Ví dụ, khi kiểm tra mặt ngoài, bạn có thể yêu cầu chụp thêm mái nhà. Quản lý sẽ xem xét trước khi báo giá.',
              'For example, request roof photos alongside a façade inspection. A manager will review your request before quoting.',
            )}
      </small>
      {rows.map(({ original: r, reviewStatus, adviceStatus }) => (
        <article key={r.requestId}>
          <div>
            <b>{r.name}</b>{' '}
            {r.priority === 'HIGH' && (
              <Tag color="orange">{tr('Ưu tiên cao', 'High')}</Tag>
            )}
            {scope && (
              <Tag color={r.kind === 'WORK' ? 'blue' : 'gold'}>
                {r.kind === 'WORK' ? tr('Bổ sung', 'Additional task') : advice}
              </Tag>
            )}
            {r.location && (
              <small>
                {tr('Vị trí', 'Location')} · {r.location}
              </small>
            )}
            {reviewStatus && <Tag>{tr('Chờ xem xét', 'Pending review')}</Tag>}
            {adviceStatus && (
              <Tag color="blue">{tr('Chờ tư vấn', 'Advice requested')}</Tag>
            )}
            <div>
              {r.targets
                .map(
                  (t) =>
                    targets.get(key(t))?.label ??
                    tr('Cần chọn lại', 'Reselect target'),
                )
                .join(' · ')}
            </div>
            <small>{r.adviceFields.map((f) => fields[f]).join(' · ')}</small>
          </div>
          <Button disabled={disabled} onClick={() => set(r)}>
            {tr('Chi tiết', 'Details')}
          </Button>
          <Button
            disabled={disabled || !!linked(r.requestId).length}
            title={
              linked(r.requestId).length
                ? tr('Gỡ liên kết ảnh trước', 'Unlink reference photos first')
                : undefined
            }
            danger
            onClick={async () => {
              if (
                await askOrder(
                  tr('Gỡ yêu cầu', 'Remove request'),
                  tr(
                    'Gỡ yêu cầu này khỏi mọi nơi áp dụng?',
                    'Remove this request from all targets?',
                  ),
                  true,
                )
              )
                save(originals.filter((x) => x !== r))
            }}
          >
            {tr('Gỡ', 'Remove')}
          </Button>
        </article>
      ))}
      <Drawer
        title={
          editing
            ? tr('Chỉnh sửa yêu cầu', 'Edit request')
            : draft?.kind === 'WORK'
              ? work
              : advice
        }
        width="min(560px, 100vw)"
        open={!!draft}
        onClose={() => set(undefined)}
        footer={
          <Button
            type="primary"
            disabled={!valid || disabled}
            onClick={() => {
              if (!valid || !draft) return
              save(
                editing
                  ? originals.map((r) =>
                      r.requestId === draft.requestId ? draft : r,
                    )
                  : [...originals, draft],
              )
              set(undefined)
            }}
          >
            {tr('Lưu yêu cầu', 'Save request')}
          </Button>
        }
      >
        {draft && (
          <div className="od-request-form">
            <label>
              {tr('Tên yêu cầu (5–150 ký tự)', 'Name (5–150 characters)')}
              <Input
                placeholder={
                  draft.kind === 'ADVICE'
                    ? tr('Ví dụ, tư vấn góc chụp', 'Advice on camera angles')
                    : tr(
                        'Ví dụ, chụp thêm lối vào',
                        'Extra photos of the entrance',
                      )
                }
                maxLength={150}
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              {tr(
                'Mô tả (10–2.000 ký tự)',
                'Description (10–2,000 characters)',
              )}
              <Input.TextArea
                placeholder={
                  draft.kind === 'ADVICE'
                    ? tr(
                        'Bạn cần quản lý tư vấn điều gì?',
                        'What do you need help with?',
                      )
                    : tr(
                        'Mô tả công việc và chi tiết cần ghi nhận.',
                        'Describe the task and what to capture.',
                      )
                }
                rows={3}
                maxLength={2000}
                value={draft.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </label>
            {scope ? (
              <div className="od-request-scope">
                {targets.get(key(draft.targets[0]))?.label}
              </div>
            ) : (
              <fieldset>
                <legend>{tr('Áp dụng cho', 'Apply to')}</legend>
                {draft.kind === 'ADVICE' && (
                  <Checkbox
                    checked={draft.targets.some((t) => t.level === 'ORDER')}
                    onChange={(e) =>
                      patch({ targets: e.target.checked ? [order] : [] })
                    }
                  >
                    {tr('Toàn đơn', 'Entire order')}
                  </Checkbox>
                )}
                {body.objects.map((o) => {
                  const value = draft.targets.find((t) => t.objectId === o.id)
                  return (
                    <label key={o.id}>
                      {o.name}
                      <select
                        value={value ? key(value) : ''}
                        onChange={(e) => {
                          const next = draft.targets.filter(
                            (t) => t.objectId !== o.id && t.level !== 'ORDER',
                          )
                          const found = targets.get(e.target.value)
                          if (found) next.push(found.target)
                          patch({ targets: next })
                        }}
                      >
                        <option value="">
                          {tr('Không áp dụng', 'Not applicable')}
                        </option>
                        {[...targets.values()]
                          .filter(
                            ({ target: t }) =>
                              t.objectId === o.id &&
                              (draft.kind === 'ADVICE' ||
                                t.level === 'OBJECT' ||
                                t.level === 'SERVICE'),
                          )
                          .map(({ target, label }) => (
                            <option key={key(target)} value={key(target)}>
                              {label}
                            </option>
                          ))}
                      </select>
                    </label>
                  )
                })}
              </fieldset>
            )}
            <label>
              {tr(
                'Vị trí cần chú ý (tùy chọn)',
                'Location of interest (optional)',
              )}
              <Input
                maxLength={500}
                value={draft.location ?? ''}
                onChange={(e) => patch({ location: e.target.value })}
                placeholder={tr(
                  'Ví dụ, góc phía đông cạnh cổng phụ',
                  'For example, east corner by the side gate',
                )}
              />
            </label>
            {missingTarget && (
              <Alert
                type="warning"
                message={tr(
                  'Hãy gỡ ảnh tham khảo của đối tượng trước khi đổi phạm vi.',
                  'Unlink photos before changing the target.',
                )}
              />
            )}
            {(scope?.otherWork ?? 0) > 0 && (
              <small>
                {tr(
                  'Yêu cầu bổ sung ở đối tượng khác',
                  'Additional tasks on other objects',
                )}{' '}
                · {scope?.otherWork}/30
              </small>
            )}
            {tooMany && (
              <Alert
                type="warning"
                message={tr(
                  'Tối đa 10 việc riêng mỗi đối tượng và 30 lượt mỗi đơn.',
                  'Up to 10 per object and 30 per order.',
                )}
              />
            )}
            <label>
              {tr('Kết quả mong muốn', 'Expected result')}
              <Input.TextArea
                maxLength={1000}
                value={draft.expectedResult ?? ''}
                onChange={(e) => patch({ expectedResult: e.target.value })}
              />
            </label>
            <Checkbox
              checked={draft.priority === 'HIGH'}
              onChange={(e) =>
                patch({ priority: e.target.checked ? 'HIGH' : 'NORMAL' })
              }
            >
              {tr('Ưu tiên cao', 'High priority')}
            </Checkbox>
            <small>
              {tr(
                'Để trống nếu chưa xác định.',
                'Leave unknown quantities blank.',
              )}
            </small>
            <div className="od-request-counts">
              {(['images', 'videos', 'seconds'] as const).map((k, i) => (
                <label key={k}>
                  {
                    [
                      fields.IMAGES,
                      fields.VIDEOS,
                      tr('Giây/video', 'Sec/video'),
                    ][i]
                  }
                  <InputNumber
                    min={1}
                    max={[50, 5, 300][i]}
                    precision={0}
                    value={draft[k] ?? null}
                    onChange={(n) => patch({ [k]: n })}
                  />
                </label>
              ))}
            </div>
            {missingVideo && (
              <Alert
                type="warning"
                message={tr(
                  'Nhập số video hoặc nhờ tư vấn số video.',
                  'Enter video count or request advice on it.',
                )}
              />
            )}
            <fieldset>
              <legend>{tr('Nội dung cần tư vấn', 'Advice needed on')}</legend>
              {(Object.keys(fields) as Field[]).map((f) => (
                <Checkbox
                  key={f}
                  checked={draft.adviceFields.includes(f)}
                  onChange={(e) =>
                    patch({
                      adviceFields: e.target.checked
                        ? [...draft.adviceFields, f]
                        : draft.adviceFields.filter((x) => x !== f),
                    })
                  }
                >
                  {fields[f]}
                </Checkbox>
              ))}
            </fieldset>
          </div>
        )}
      </Drawer>
    </section>
  )
}

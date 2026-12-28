import { useEffect, useState } from 'react'
import { Alert, Button, Modal, Select, Space } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { Tr } from '../objects/draft'
import type { Choice, Task } from './ChecklistPreview'
import type { Command, View } from './ChecklistWorkspace'
import { message } from './EvidenceEditor'
import { projection } from '../objects/GeometryEditor'
import { isEqual } from './historyEquality'

type Part = 'ALL' | 'CHOICES' | 'POIS' | 'REQUESTS' | 'PHOTOS'
export type Action = {
  mode: 'REFRESH' | 'RESTORE' | 'RESET' | 'SCOPE' | 'BULK'
  bulk?: import('./ChecklistBulkPanel').Spec
  filter?: { paused: string[]; boundary?: [number, number][] | null }
  part: Part
  pointId?: string
  objectId?: string
  defaults?: boolean
}
export type Allocation = { label: string; choices: Choice[]; merge?: Choice }

// Only replace evidence in the group the server actually merged. Similar tasks
// can have different POIs, purposes or outputs despite sharing the same code.
export function allocateMerged(choices: Choice[], own: Choice, tasks: Task[]) {
  const group = tasks.find(
    (t) =>
      t.code === own.code &&
      t.sources.some((s) => s.applicationId === own.applicationId),
  )
  if (!group) throw new Error('Missing merge target')
  const sources = new Set(group.sources.map((s) => s.applicationId))
  return choices.map((c) =>
    c.code !== own.code || !sources.has(c.applicationId)
      ? c
      : c.applicationId === own.applicationId
        ? own
        : { ...c, evidence: undefined },
  )
}
type Point = {
  id: string
  version: number
  resultVersion: number
  expiresAt: number
  compact: boolean
  undoMillis: number
}
type Props = {
  view: View
  url: string
  disabled: boolean
  tr: Tr
  apply: (cmd: Command) => void
  allocation?: Allocation[]
  close: () => void
}

function ScopeEditor({
  body,
  disabled,
  tr,
  preview,
}: {
  body: View['body']
  disabled: boolean
  tr: Tr
  preview: (action: Action) => void
}) {
  const [paused, pause] = useState(body.checklistFilter?.paused ?? [])
  const [points, draw] = useState<[number, number][]>(
    body.checklistFilter?.boundary ?? [],
  )
  const zone = body.area.coverageArea
  const { path, geo, screen } = projection([zone])
  const names = body.serviceApplications.map((a) => {
    const service = a.serviceId ? body.serviceNames[a.serviceId] : undefined
    return {
      value: a.applicationId,
      label:
        body.objects.find((o) => o.id === a.objectId)?.name +
        ' · ' +
        (service ? tr(service.vi, service.en) : tr('Khác', 'Custom')),
    }
  })
  return (
    <details style={{ marginBlock: 12 }}>
      <summary style={{ cursor: 'pointer' }}>
        {tr('Phạm vi tính checklist', 'Checklist scope')} ·{' '}
        {body.suspendedApplications?.length ?? 0}{' '}
        {tr('dịch vụ tạm ngừng', 'paused services')}
      </summary>
      <p>
        {tr(
          'Chọn dịch vụ cần tạm ngừng hoặc đánh dấu ít nhất 3 đỉnh trong vùng gốc. Đối tượng không nằm trọn trong vùng mới sẽ tạm ngừng. Vùng bay của đơn vẫn giữ nguyên.',
          'Pause services or mark at least 3 vertices inside the original area. Objects not fully inside will pause. The order flight area stays unchanged.',
        )}
      </p>
      <Select
        style={{ width: '100%' }}
        mode="multiple"
        disabled={disabled}
        value={paused}
        onChange={pause}
        options={names}
        placeholder={tr('Dịch vụ cần tạm ngừng', 'Services to pause')}
      />
      <svg
        viewBox="0 0 720 420"
        style={{
          display: 'block',
          width: '100%',
          maxHeight: 300,
          cursor: 'crosshair',
        }}
        aria-label={tr('Khoanh vùng checklist', 'Draw checklist boundary')}
        onClick={(e) => {
          const matrix = e.currentTarget.getScreenCTM()
          if (!matrix || disabled || points.length >= 100) return
          const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            matrix.inverse(),
          )
          draw([...points, geo([pt.x, pt.y])])
        }}
      >
        <path
          d={path(zone)}
          stroke="#183f7a"
          fill="#e6edf7"
          fillRule="evenodd"
        />
        {body.objects.map(
          (o) =>
            o.geometry && (
              <path
                key={o.id}
                d={path(o.geometry)}
                stroke="#325889"
                fill="#668bbc33"
              >
                <title>{o.name}</title>
              </path>
            ),
        )}
        <polygon
          points={points.map((p) => screen(p).join(',')).join(' ')}
          stroke="#047857"
          fill="#34d39944"
          strokeWidth={2}
        />
        {points.map((p, i) => (
          <circle
            key={i}
            cx={screen(p)[0]}
            cy={screen(p)[1]}
            r={4}
            fill="#047857"
          />
        ))}
      </svg>
      <Space wrap>
        <Button
          disabled={disabled || !points.length}
          onClick={() => draw(points.slice(0, -1))}
        >
          {tr('Bỏ đỉnh cuối', 'Undo vertex')}
        </Button>
        <Button
          disabled={disabled}
          onClick={() => {
            draw([])
            pause([])
          }}
        >
          {tr('Chọn lại toàn bộ', 'Select all again')}
        </Button>
        <Button
          disabled={disabled || points.length === 1 || points.length === 2}
          onClick={() =>
            preview({
              mode: 'SCOPE',
              part: 'ALL',
              filter: { paused, boundary: points.length ? points : null },
            })
          }
        >
          {tr('Xem trước phạm vi', 'Preview scope')}
        </Button>
      </Space>
    </details>
  )
}

export function affected(before: Task[], after: Task[]) {
  function index(tasks: Task[]) {
    const rows = new Map<string, Task>()
    for (const t of tasks)
      for (const s of t.sources) rows.set(s.applicationId + '/' + t.code, t)
    return rows
  }
  const a = index(before),
    b = index(after)
  const changed = new Set<string>()
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(key),
      y = b.get(key)
    if (!isEqual(x, y))
      for (const t of [x, y]) if (t) changed.add(t.objectId + '/' + t.code)
  }
  return [...changed]
}

export function Compare({
  before,
  after,
  tr,
}: {
  before: View['body']
  after: View['body']
  tr: Tr
}) {
  const changes = affected(before.preview.tasks, after.preview.tasks)
  function totals(task?: Task['evidence'] | View['body']['preview']['order']) {
    const t = task?.totals
    if (!t) return '—'
    const parts = [
      t.images > 0 ? t.images + tr(' ảnh', ' images') : '',
      t.videos > 0 ? t.videos + ' video' : '',
      t.seconds > 0 ? t.seconds + 's' : '',
    ].filter(Boolean)
    return parts.length ? parts.join(' · ') : tr('0 ảnh', '0 images')
  }
  function taskName(key: string) {
    const task =
      after.preview.tasks.find((t) => t.objectId + '/' + t.code === key) ??
      before.preview.tasks.find((t) => t.objectId + '/' + t.code === key)
    return task ? tr(task.titleVi, task.titleEn) : key.split('/')[1]
  }
  function describe(body: View['body'], key: string) {
    const matching = body.preview.tasks.filter(
      (t) => t.objectId + '/' + t.code === key,
    )
    if (!matching.length) return tr('Không áp dụng', 'Not applicable')
    const active = matching.filter((t) => t.sources.some((s) => s.selected))
    if (!active.length) return tr('Bỏ chọn', 'Unselected')
    return active.map((t) => totals(t.evidence)).join(' + ')
  }
  function selectedTaskCount(body: View['body']) {
    return body.preview.tasks.filter((t) => t.sources.some((s) => s.selected))
      .length
  }
  const beforeSelected = selectedTaskCount(before)
  const afterSelected = selectedTaskCount(after)
  return (
    <>
      <p>
        {tr('Tổng dự kiến', 'Estimated total')} · {totals(before.preview.order)}{' '}
        → {totals(after.preview.order)}
      </p>
      {beforeSelected !== afterSelected && (
        <p>
          {tr('Hạng mục đã chọn', 'Selected items')} · {beforeSelected} →{' '}
          {afterSelected}
        </p>
      )}
      {!isEqual(before.suspendedApplications, after.suspendedApplications) && (
        <p>
          {tr('Dịch vụ tạm ngừng', 'Paused services')} ·{' '}
          {before.suspendedApplications?.length ?? 0} →{' '}
          {after.suspendedApplications?.length ?? 0}
        </p>
      )}
      {changes.map((key) => {
        const [id] = key.split('/')
        return (
          <p key={key}>
            <strong>
              {before.objects.find((o) => o.id === id)?.name} · {taskName(key)}
            </strong>
            <br />
            {describe(before, key)} → {describe(after, key)}
          </p>
        )
      })}
      {(
        ['pois', 'checklistRequests', 'checklistPhotos'] as const
      ).map((field, i) => {
        const a = before[field] ?? [],
          b = after[field] ?? []
        if (isEqual(a, b)) return null
        return (
          <p key={field}>
            {
              [
                tr('Vị trí chi tiết', 'Targets'),
                tr('Hạng mục tùy chỉnh', 'Custom items'),
                tr('Ảnh tham khảo', 'References'),
              ][i]
            }{' '}
            · {a.length} → {b.length}
          </p>
        )
      })}
      {[
        ...new Set([
          ...(after.preview.blocking ?? []),
          ...(after.preview.warnings ?? []),
        ]),
      ].map((x) => (
        <Alert key={x} type="warning" message={message(x, tr)} />
      ))}
    </>
  )
}

export function HistoryPanel({
  url,
  view,
  disabled,
  tr,
  allocation,
  close,
  apply,
}: Props) {
  const [history, set] = useState<Point[]>([])
  const [undo, quick] = useState<Point>()
  const [failed, fail] = useState(false)
  const [part, select] = useState<Part>('ALL')
  const [objectId, scope] = useState<string>()
  const [point, pick] = useState<string>()
  const [action, open] = useState<Action>()
  const [index, choose] = useState(0)
  const [error, warn] = useState(false)
  const [checked, show] = useState<{ cmd: Command; after: View }>()
  const [retry, reload] = useState(0)
  useEffect(() => {
    if (allocation) return
    const ctrl = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const start = Date.now()
    void apiRequest<Point[]>(url + '/history', { signal: ctrl.signal })
      .then((rows) => {
        if (ctrl.signal.aborted) return
        set(rows)
        fail(false)
        const first = rows[0]
        if (
          first?.resultVersion === view.version &&
          first.undoMillis > Date.now() - start
        ) {
          quick(first)
          timer = setTimeout(
            () => quick(undefined),
            first.undoMillis - (Date.now() - start),
          )
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [allocation, url, view.version, retry])
  useEffect(() => {
    if (!action && !allocation) return
    const ctrl = new AbortController()
    const cmd: Command = {
      ready: false,
      acceptWarnings: false,
      version: view.version,
      operationId: crypto.randomUUID(),
      choices: allocation?.[index]?.choices ?? [],
      action,
    }
    const merge = allocation?.[index]?.merge
    const check = async () => {
      if (merge) {
        const grouped = await apiRequest<View>(url + '/preview', {
          method: 'POST',
          body: { ...cmd, operationId: crypto.randomUUID() },
          signal: ctrl.signal,
        })
        cmd.choices = allocateMerged(
          cmd.choices,
          merge,
          grouped.body.preview.tasks,
        )
      }
      return apiRequest<View>(url + '/preview', {
        method: 'POST',
        body: cmd,
        signal: ctrl.signal,
      })
    }
    void check()
      .then((after) => {
        if (ctrl.signal.aborted) return
        if (!after.confirmation) throw new Error()
        show({ cmd: { ...cmd, confirmation: after.confirmation }, after })
      })
      .catch(() => {
        if (!ctrl.signal.aborted) warn(true)
      })
    return () => ctrl.abort()
  }, [action, allocation, index, url, view.version])
  function clear() {
    show(undefined)
    warn(false)
  }
  function cancel() {
    clear()
    open(undefined)
    choose(0)
    close()
  }
  const labels = {
    ALL: tr('Tất cả phần checklist', 'All checklist sections'),
    CHOICES: tr('Lựa chọn và bằng chứng', 'Choices and evidence'),
    POIS: tr('Vị trí', 'Targets'),
    REQUESTS: tr('Yêu cầu riêng', 'Requests'),
    PHOTOS: tr('Ảnh và chú thích', 'Photos and annotations'),
  }
  return (
    <section>
      {!allocation && (
        <>
          <Space wrap>
            <Button
              disabled={disabled}
              onClick={() => open({ mode: 'REFRESH', part: 'ALL' })}
            >
              {tr('Tính lại theo cấu hình mới', 'Refresh rules')}
            </Button>
            {undo && (
              <Button
                disabled={disabled}
                onClick={() =>
                  open({ mode: 'RESTORE', part: 'ALL', pointId: undo.id })
                }
              >
                {tr('Hoàn tác', 'Undo')}
              </Button>
            )}
          </Space>
          {view.body.area?.coverageArea && (
            <ScopeEditor
              body={view.body}
              disabled={disabled}
              tr={tr}
              preview={open}
            />
          )}
          <details style={{ marginBlock: 12 }}>
            <summary style={{ cursor: 'pointer' }}>
              {tr('Lịch sử 24 giờ', '24-hour history')} · {history.length}
            </summary>
            {failed ? (
              <Button onClick={() => reload(retry + 1)}>
                {tr('Tải lại lịch sử', 'Reload history')}
              </Button>
            ) : (
              <Space wrap style={{ marginBlock: 12 }}>
                <Select
                  disabled={disabled}
                  style={{ width: 260 }}
                  placeholder={tr('Chọn phiên bản', 'Select version')}
                  value={point}
                  onChange={pick}
                  options={history.map((p) => ({
                    value: p.id,
                    label:
                      'V' +
                      p.version +
                      (p.compact ? tr(' · gọn', ' · compact') : '') +
                      tr(' · hết hạn ', ' · expires ') +
                      new Date(p.expiresAt).toLocaleString(),
                  }))}
                />
                <Select
                  disabled={disabled}
                  style={{ width: 220 }}
                  value={part}
                  onChange={select}
                  options={Object.entries(labels).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
                {part === 'CHOICES' && (
                  <Select
                    allowClear
                    placeholder={tr('Mọi đối tượng', 'All objects')}
                    style={{ width: 180 }}
                    value={objectId}
                    onChange={scope}
                    options={view.body.objects.map((o) => ({
                      value: o.id,
                      label: o.name,
                    }))}
                  />
                )}
                <Button
                  disabled={disabled || !point}
                  onClick={() =>
                    open({
                      mode: 'RESTORE',
                      part,
                      pointId: point,
                      objectId: part === 'CHOICES' ? objectId : undefined,
                    })
                  }
                >
                  {tr('Xem trước khôi phục', 'Preview restore')}
                </Button>
              </Space>
            )}
          </details>
        </>
      )}
      <Modal
        open={!!action || !!allocation}
        title={tr('Xác nhận thay đổi', 'Confirm changes')}
        onCancel={cancel}
        cancelText={tr('Hủy', 'Cancel')}
        okText={tr('Áp dụng', 'Apply')}
        okButtonProps={{ disabled: disabled || !checked }}
        onOk={() => {
          if (checked && !disabled) {
            apply(checked.cmd)
            cancel()
          }
        }}
      >
        {allocation && allocation.length > 1 && (
          <Select
            style={{ width: '100%' }}
            value={index}
            onChange={(i) => {
              clear()
              choose(i)
            }}
            options={allocation.map((v, value) => ({ value, label: v.label }))}
          />
        )}
        {action?.mode === 'REFRESH' && (
          <Select
            style={{ width: '100%' }}
            value={action.defaults ? 1 : 0}
            options={[
              { value: 0, label: tr('Giữ tùy chỉnh', 'Keep edits') },
              {
                value: 1,
                label: tr(
                  'Đặt lại toàn bộ lựa chọn và bằng chứng',
                  'Reset all choices and evidence',
                ),
              },
            ]}
            onChange={(i) => {
              clear()
              open({ ...action, defaults: i === 1 })
            }}
          />
        )}
        {error ? (
          <Alert
            type="warning"
            message={tr(
              'Dữ liệu không còn tương thích hoặc đã hết hạn. Kiểm tra phiên bản, cấu hình và các liên kết trước khi thử lại.',
              'Incompatible or expired data. Check the version, rules and links before retrying.',
            )}
          />
        ) : checked ? (
          <Compare before={view.body} after={checked.after.body} tr={tr} />
        ) : (
          tr('Đang kiểm tra…', 'Checking…')
        )}
      </Modal>
    </section>
  )
}

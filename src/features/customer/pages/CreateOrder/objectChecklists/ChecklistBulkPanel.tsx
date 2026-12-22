import { useRef, useState } from 'react'
import { Alert, Button, Checkbox, Modal, Select, Space, Tag } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { Tr } from '../objects/draft'
import type { Choice } from './ChecklistPreview'
import type { Command, View } from './ChecklistWorkspace'
import { Compare } from './HistoryPanel'

type Field = 'SELECTION' | 'EVIDENCE' | 'NOTES'
type Intent = Choice['intent']
export type Spec = {
  code: string
  sourceId?: string
  targets: string[]
  fields: Field[]
  selection?: Intent
  typeCode?: string
  serviceId?: string
  selected?: boolean
  overwrite: boolean
}
export type Line = {
  applicationId: string
  status:
    'CHANGED' | 'UNCHANGED' | 'PROTECTED' | 'OUT_OF_SCOPE' | 'INCOMPATIBLE'
}
export type BulkProps = {
  url: string
  view: View
  apply: (command: Command) => void
}
type Props = BulkProps & { tr: Tr }
type Criteria = Pick<
  Spec,
  'code' | 'sourceId' | 'serviceId' | 'typeCode' | 'selected'
>
export function candidates(body: View['body'], filter: Criteria) {
  const tasks = body.preview.tasks.filter((t) => t.code === filter.code)
  const byId = new Map(
    tasks.flatMap((t) => t.sources.map((s) => [s.applicationId, s] as const)),
  )
  return body.serviceApplications.filter((a) => {
    const source = byId.get(a.applicationId)
    return (
      source &&
      a.applicationId !== filter.sourceId &&
      !body.suspendedApplications?.includes(a.applicationId) &&
      (!filter.serviceId || a.serviceId === filter.serviceId) &&
      (filter.selected === undefined || source.selected === filter.selected) &&
      (!filter.typeCode ||
        body.objects.some(
          (o) => o.id === a.objectId && o.typeCode === filter.typeCode,
        ))
    )
  })
}
export function ChecklistBulkPanel(props: Props) {
  const [visible, open] = useState(false)
  if (!props.view.body.preview.tasks.length) return null
  return (
    <div style={{ marginBlock: 12 }}>
      <Button onClick={() => open(true)}>
        {props.tr('Thao tác hàng loạt', 'Bulk actions')}
      </Button>
      {visible && <Editor {...props} close={() => open(false)} />}
    </div>
  )
}
function Editor({
  url,
  view,
  apply,
  tr,
  close,
}: Props & { close: () => void }) {
  const { body } = view
  const [criteria, filter] = useState<Criteria>({
    code: body.preview.tasks[0].code,
  })
  const [mode, change] = useState<Intent | 'COPY'>('SELECTED')
  const [fields, choose] = useState<Field[]>(['SELECTION'])
  const [overwrite, replace] = useState(false)
  const [ids, pick] = useState<string[]>([])
  const [review, set] = useState<{ cmd: Command; after: View }>()
  const [error, fail] = useState(false)
  const [loading, wait] = useState(false)
  const generation = useRef(0)
  function clear() {
    generation.current++
    set(undefined)
    fail(false)
    wait(false)
  }
  function narrow(next: Criteria) {
    clear()
    filter(next)
    pick([])
  }
  const options = candidates(body, { code: criteria.code })
  const rows = candidates(body, criteria)
  const label = (id: string) => {
    const a = body.serviceApplications.find((x) => x.applicationId === id)
    const name = a?.serviceId ? body.serviceNames[a.serviceId] : undefined
    return [
      body.objects.find((o) => o.id === a?.objectId)?.name,
      name ? tr(name.vi, name.en) : tr('Khác', 'Custom'),
    ].join(' · ')
  }
  const source = body.choices.find(
    (c) => c.code === criteria.code && c.applicationId === criteria.sourceId,
  )
  const group = body.preview.tasks.find(
    (t) =>
      t.code === criteria.code &&
      t.sources.some((s) => s.applicationId === criteria.sourceId),
  )
  const hasEvidence = body.choices.some(
    (c) =>
      c.code === criteria.code &&
      c.evidence?.length &&
      group?.sources.some((s) => s.applicationId === c.applicationId),
  )
  const invalid =
    mode === 'COPY' &&
    (!criteria.sourceId ||
      !fields.length ||
      (fields.includes('EVIDENCE') && !hasEvidence) ||
      (fields.includes('NOTES') && !source?.notes?.trim()))
  const status = {
    CHANGED: tr('Sẽ cập nhật', 'Will update'),
    UNCHANGED: tr('Không đổi', 'Unchanged'),
    PROTECTED: tr('Giữ tùy chỉnh riêng', 'Protected'),
    INCOMPATIBLE: tr('Không tương thích', 'Incompatible'),
    OUT_OF_SCOPE: tr('Ngoài phạm vi', 'Out of scope'),
  }
  function describe(snapshot: View['body'], id: string) {
    const task = snapshot.preview.tasks.find(
      (t) =>
        t.code === criteria.code &&
        t.sources.some((s) => s.applicationId === id),
    )
    const source = task?.sources.find((s) => s.applicationId === id)
    if (!source) return '—'
    const state = source.selected
      ? tr('Đã chọn', 'Selected')
      : tr('Chưa chọn', 'Unselected')
    const totals = task?.evidence?.totals
    const notes =
      mode === 'COPY' && fields.includes('NOTES') ? source.notes : null
    return [
      state,
      totals && tr(totals.images + ' ảnh', totals.images + ' images'),
      totals && totals.videos + ' video',
      totals && totals.seconds + 's',
      notes,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const changes =
    review?.after.bulkResults
      ?.filter((l) => l.status === 'CHANGED')
      .map((l) => l.applicationId) ?? []
  const valid =
    review?.cmd.confirmation &&
    changes.length === ids.length &&
    ids.every((id) => changes.includes(id))
  async function preview() {
    clear()
    const current = generation.current
    const bulk: Spec = {
      ...criteria,
      targets: ids,
      fields: mode === 'COPY' ? fields : ['SELECTION'],
      selection: mode === 'COPY' ? undefined : mode,
      overwrite,
    }
    const cmd: Command = {
      ready: false,
      acceptWarnings: false,
      operationId: crypto.randomUUID(),
      version: view.version,
      choices: [],
      action: { mode: 'BULK', part: 'CHOICES', bulk },
    }
    wait(true)
    try {
      const after = await apiRequest<View>(url + '/preview', {
        method: 'POST',
        body: cmd,
      })
      if (current === generation.current)
        set({ cmd: { ...cmd, confirmation: after.confirmation }, after })
    } catch {
      if (current === generation.current) fail(true)
    } finally {
      if (current === generation.current) wait(false)
    }
  }
  const types = [
    ...new Set(
      body.objects
        .filter((o) => options.some((a) => a.objectId === o.id))
        .map((o) => o.typeCode),
    ),
  ]
  const services = [
    ...new Set(options.flatMap((a) => (a.serviceId ? [a.serviceId] : []))),
  ]
  const codes = new Map(
    body.preview.tasks.map((t) => [t.code, tr(t.titleVi, t.titleEn)]),
  )
  const captions = {
    SELECTION: tr('Lựa chọn', 'Selection'),
    EVIDENCE: tr('Định mức bằng chứng', 'Evidence settings'),
    NOTES: tr('Ghi chú', 'Notes'),
  }
  return (
    <Modal
      title={tr('Thao tác hàng loạt', 'Bulk actions')}
      open
      width={760}
      onCancel={close}
      footer={
        <Space wrap>
          <Button onClick={close}>{tr('Hủy', 'Cancel')}</Button>
          <Button
            loading={loading}
            disabled={!ids.length || invalid}
            onClick={() => void preview()}
          >
            {tr('Xem trước', 'Preview')}
          </Button>
          <Button
            type="primary"
            disabled={!valid}
            onClick={() => {
              if (valid && review) {
                apply(review.cmd)
                close()
              }
            }}
          >
            {tr('Áp dụng', 'Apply')} ({changes.length})
          </Button>
        </Space>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }} size="middle">
        <Select
          aria-label={tr('Công việc', 'Task')}
          style={{ width: '100%' }}
          value={criteria.code}
          options={[...codes].map(([value, name]) => ({
            value,
            label: value + ' · ' + name,
          }))}
          onChange={(code) => {
            narrow({ code })
            replace(false)
          }}
        />
        <Select
          aria-label={tr('Thao tác', 'Action')}
          style={{ width: '100%' }}
          value={mode}
          onChange={(v) => {
            change(v)
            narrow({ ...criteria, sourceId: undefined })
            replace(false)
          }}
          options={[
            { value: 'SELECTED', label: tr('Chọn công việc', 'Select task') },
            {
              value: 'DESELECTED',
              label: tr('Bỏ chọn công việc', 'Deselect task'),
            },
            {
              value: 'DEFAULT',
              label: tr('Theo mặc định', 'Use default selection'),
            },
            {
              value: 'COPY',
              label: tr('Sao chép từ một nguồn', 'Copy from a source'),
            },
          ]}
        />
        {mode === 'COPY' && (
          <>
            <Select
              style={{ width: '100%' }}
              placeholder={tr('Chọn nguồn', 'Choose source')}
              value={criteria.sourceId}
              options={options.map((a) => ({
                value: a.applicationId,
                label: label(a.applicationId),
              }))}
              onChange={(sourceId) => {
                narrow({ code: criteria.code, sourceId })
                choose(['SELECTION'])
                replace(false)
              }}
            />
            <Space wrap>
              {(['SELECTION', 'EVIDENCE', 'NOTES'] as const).map((f) => (
                <Checkbox
                  key={f}
                  checked={fields.includes(f)}
                  disabled={
                    f === 'NOTES'
                      ? !source?.notes?.trim()
                      : f === 'EVIDENCE' && !hasEvidence
                  }
                  onChange={(e) => {
                    clear()
                    choose(
                      e.target.checked
                        ? [...fields, f]
                        : fields.filter((x) => x !== f),
                    )
                  }}
                >
                  {captions[f]}
                </Checkbox>
              ))}
            </Space>
            <small>
              {tr(
                'Chỉ sao chép trường đã chọn. Vị trí, ảnh, lý do ngoại lệ và liên kết riêng giữ nguyên.',
                'Only selected fields are copied. Locations, photos, exceptions and links stay unchanged.',
              )}
            </small>
          </>
        )}
        <Space wrap>
          <Select
            style={{ width: 180 }}
            allowClear
            placeholder={tr('Loại đối tượng', 'Object type')}
            value={criteria.typeCode}
            options={types.map((value) => ({ value, label: value }))}
            onChange={(typeCode) => narrow({ ...criteria, typeCode })}
          />
          <Select
            style={{ width: 230 }}
            allowClear
            placeholder={tr('Dịch vụ', 'Service')}
            value={criteria.serviceId}
            options={services.map((value) => {
              const n = body.serviceNames[value]
              return { value, label: n ? tr(n.vi, n.en) : value }
            })}
            onChange={(serviceId) => narrow({ ...criteria, serviceId })}
          />
          <Select
            style={{ width: 160 }}
            allowClear
            placeholder={tr('Trạng thái', 'Status')}
            value={
              criteria.selected === undefined
                ? undefined
                : Number(criteria.selected)
            }
            options={[
              { value: 1, label: tr('Đã chọn', 'Selected') },
              { value: 0, label: tr('Chưa chọn', 'Unselected') },
            ]}
            onChange={(v) =>
              narrow({
                ...criteria,
                selected: v === undefined ? undefined : !!v,
              })
            }
          />
        </Space>
        <Checkbox
          checked={overwrite}
          onChange={(e) => {
            clear()
            replace(e.target.checked)
          }}
        >
          {tr(
            'Cho phép ghi đè các trường đã tùy chỉnh',
            'Overwrite customized fields',
          )}
        </Checkbox>
        <Checkbox
          disabled={!rows.length}
          checked={!!rows.length && ids.length === rows.length}
          indeterminate={!!ids.length && ids.length < rows.length}
          onChange={(e) => {
            clear()
            pick(e.target.checked ? rows.map((a) => a.applicationId) : [])
          }}
        >
          {tr('Chọn tất cả', 'Select all')} ({ids.length}/{rows.length})
        </Checkbox>
        <div style={{ maxHeight: 240, overflow: 'auto' }}>
          {rows.map((a) => {
            const id = a.applicationId
            const result = review?.after.bulkResults?.find(
              (l) => l.applicationId === id,
            )
            return (
              <div
                key={id}
                style={{ paddingBlock: 6, borderTop: '1px solid #e8edf5' }}
              >
                <Checkbox
                  checked={ids.includes(id)}
                  onChange={(e) => {
                    clear()
                    pick(
                      e.target.checked
                        ? [...ids, id]
                        : ids.filter((x) => x !== id),
                    )
                  }}
                >
                  {label(id)}
                </Checkbox>
                {result && (
                  <Tag color={result.status === 'CHANGED' ? 'green' : 'orange'}>
                    {status[result.status]}
                  </Tag>
                )}
                {review && result?.status === 'CHANGED' && (
                  <div
                    style={{ paddingInlineStart: 24, overflowWrap: 'anywhere' }}
                  >
                    <small>
                      {describe(body, id)} → {describe(review.after.body, id)}
                    </small>
                  </div>
                )}
                {result?.status === 'INCOMPATIBLE' &&
                  mode === 'COPY' &&
                  fields.includes('EVIDENCE') && (
                    <div>
                      <small>
                        {tr(
                          'Kiểm tra định mức và chọn đủ các nguồn của công việc đã gộp.',
                          'Check limits and include every source of the merged task.',
                        )}
                      </small>
                    </div>
                  )}
              </div>
            )
          })}
          {!rows.length && tr('Không có đích phù hợp.', 'No matching targets.')}
        </div>
        {error && (
          <Alert
            type="error"
            message={tr(
              'Không thể xem trước. Kiểm tra cấu hình, liên kết và phiên bản hiện tại.',
              'Preview failed. Check rules, links and draft version.',
            )}
          />
        )}
        {review && (
          <>
            {!valid && (
              <Alert
                type="warning"
                message={tr(
                  'Chưa thể áp dụng. Kiểm tra các đích và giới hạn của đơn.',
                  'Check targets and order limits before applying.',
                )}
                action={
                  changes.length > 0 && changes.length < ids.length ? (
                    <Button
                      onClick={() => {
                        pick(changes)
                        clear()
                      }}
                    >
                      {tr('Chỉ giữ mục sẽ cập nhật', 'Keep changed only')}
                    </Button>
                  ) : undefined
                }
              />
            )}
            <Compare before={body} after={review.after.body} tr={tr} />
          </>
        )}
      </Space>
    </Modal>
  )
}

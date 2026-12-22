import { ServiceIllustration } from './ServiceIllustration'
import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Drawer, Grid, Input } from 'antd'
import { apiRequest } from '../../../../../shared/api/httpClient'
import type { BodyV2, Draft, Tr } from '../objects/draft'
import {
  serviceLabel,
  type Application,
  type ServiceOptions,
  type Issue,
} from './contract'
import { normalizeSearch, type selectionRows } from './selection'
import { applyChange, ChangeSummary, type Impact } from './DraftChanges'

type Key = { source: Application['sourceType']; id: string }
type Need = {
  objectId: string
  serviceId: string
  otherServiceId: string | null
}
type Mode = 'ADD' | 'REMOVE' | 'COPY' | 'REPLACE'
export type BulkCommand = {
  mode: Mode
  targets: string[]
  selections: Key[]
  sourceObjectId: string | null
  replaceCustom: boolean
  explanations: (Need & { reason: string })[]
}
type Preview = Impact & {
  bulk: {
    orderLimit: number
    rows: {
      objectId: string
      added: number
      removed: number
      existing: number
      total: number
      needs: Need[]
      blocked: Issue[]
    }[]
  }
}
type Props = {
  body: BodyV2
  options: ServiceOptions
  tr: Tr
  rows: ReturnType<typeof selectionRows>
  label: Record<'done' | 'attention' | 'empty', string>
}
function has(apps: Application[], key: Key) {
  return apps.some(
    (a) =>
      a.sourceType === key.source &&
      (a.serviceId ?? a.customRequestId) === key.id,
  )
}
function entries({ body, options, tr }: Props) {
  const list: { key: Key; name: string }[] = options.services.map((s) => ({
    key: { source: 'CATALOG', id: s.id },
    name: tr(s.nameVi, s.nameEn),
  }))
  for (const r of body.customServiceRequests)
    list.push({
      key: { source: 'CUSTOM', id: r.requestId },
      name: tr('Khác', 'Custom') + ' · ' + r.name,
    })
  for (const a of body.serviceApplications)
    if (
      a.serviceId &&
      !list.some((e) => e.key.id === a.serviceId && e.key.source === 'CATALOG')
    )
      list.push({
        key: { source: 'CATALOG', id: a.serviceId },
        name:
          serviceLabel('SERVICE_INACTIVE', tr) +
          ' · ' +
          a.serviceId.slice(0, 8),
      })
  return list
}
const token = (k: Key) => k.source + k.id
const needKey = (n: Need) =>
  [n.objectId, n.serviceId, n.otherServiceId].join('/')
export function ServiceMatrix(props: Props & { open: (id: string) => void }) {
  const { rows, body, tr, label, open } = props
  const columns = entries(props)
  const done = rows.filter((r) => r.status === 'done').length
  return (
    <div className="osp-summary">
      <strong>
        {done}/{rows.length} {tr('đối tượng hoàn tất', 'objects completed')} ·{' '}
        {body.serviceApplications.length}/{props.options.limits.perOrder}{' '}
        {tr('lượt dịch vụ', 'selections')}
      </strong>
      {rows.map(({ item, apps, status }) => (
        <button key={item.id} type="button" onClick={() => open(item.id)}>
          <span>
            <strong>
              {item.name} ({apps.length})
            </strong>
            <small data-status={status}>{label[status]}</small>
          </span>
          {apps.map((a) => (
            <span key={a.applicationId}>
              <i aria-hidden="true">✓</i>
              {columns.find((c) => has([a], c.key))?.name}
              {a.reason && <small>{a.reason}</small>}
            </span>
          ))}
          <b>
            {apps.length
              ? tr('Xem lựa chọn', 'View selections')
              : tr('Chọn dịch vụ', 'Choose services')}{' '}
            →
          </b>
        </button>
      ))}
    </div>
  )
}

export function BulkPanel(
  props: Props & {
    saved: Draft
    initial: string
    types: Record<string, string>
    close: () => void
    applied: (d: Draft) => void
  },
) {
  const { rows, label, options, initial, saved, types, close, applied, tr } =
    props
  const desktop = Grid.useBreakpoint().md
  const [mode, setMode] = useState<Mode>('ADD')
  const [source, setSource] = useState(
    rows.find((r) => r.item.id === initial && r.apps.length)?.item.id ??
      rows.find((r) => r.apps.length)?.item.id ??
      '',
  )
  const [targets, setTargets] = useState<string[]>([])
  const [keys, setKeys] = useState<string[]>([])
  const [replace, setReplace] = useState(false)
  const [search, find] = useState('')
  const [type, filter] = useState('')
  const [status, show] = useState('')
  const [info, setInfo] = useState<Preview>()
  const summary = useRef<HTMLElement>(null)
  useEffect(() => {
    if (info) summary.current?.focus()
  }, [info])
  const [confirmed, confirm] = useState<BulkCommand>()
  const [busy, lock] = useState(false)
  const [failed, fail] = useState(false)
  const [answers, answer] = useState<Record<string, Need & { reason: string }>>(
    {},
  )
  const all = entries(props)
  const choices = all.filter(({ key }) =>
    mode === 'COPY'
      ? has(rows.find((r) => r.item.id === source)?.apps ?? [], key)
      : mode === 'REMOVE'
        ? has(props.body.serviceApplications, key)
        : key.source === 'CUSTOM'
          ? options.allowCustom
          : options.services.some((s) => s.id === key.id),
  )
  const selected = rows.filter((r) => targets.includes(r.item.id))
  const visible = rows.filter(
    (r) =>
      (mode !== 'COPY' || r.item.id !== source) &&
      (!type || r.item.typeCode === type) &&
      (!status || r.status === status) &&
      normalizeSearch(r.item.name).includes(normalizeSearch(search)),
  )
  const canTarget = (id: string, action: Mode) =>
    options.limits.perObject !== 1 ||
    (action !== 'ADD' && action !== 'COPY') ||
    !rows.find((r) => r.item.id === id)?.apps.length
  const ids = visible.map((r) => r.item.id).filter((id) => canTarget(id, mode))
  const hidden = targets.filter((id) => !ids.includes(id))
  const complete = ids.every((id) => targets.includes(id))
  const modes: Record<Mode, string> = {
    ADD: tr('Thêm', 'Add'),
    REMOVE: tr('Gỡ', 'Remove'),
    REPLACE: tr('Thay thế', 'Replace'),
    COPY: tr('Sao chép', 'Copy'),
  }
  function reset() {
    setInfo(undefined)
    confirm(undefined)
    fail(false)
    answer({})
  }
  function target(next: string[]) {
    reset()
    setTargets(next)
  }
  async function submit() {
    if (busy) return
    lock(true)
    fail(false)
    try {
      if (info?.canApply && confirmed) {
        applied(
          await applyChange(saved.id, info, undefined, undefined, confirmed),
        )
        return
      }
      const bulk = {
        mode,
        targets,
        selections: choices
          .filter((c) => keys.includes(token(c.key)))
          .map((c) => c.key),
        sourceObjectId: mode === 'COPY' ? source : null,
        replaceCustom: replace,
        explanations: Object.values(answers),
      }
      const next = await apiRequest<Preview>(
        '/api/order-drafts/' + saved.id + '/changes/preview',
        {
          method: 'POST',
          body: { version: saved.version, operation: 'BULK', bulk },
        },
      )
      setInfo(next)
      confirm(bulk)
    } catch {
      fail(true)
      confirm(undefined)
    } finally {
      lock(false)
    }
  }
  const name = (id: string) =>
    all.find((c) => c.key.source === 'CATALOG' && c.key.id === id)?.name ?? id
  const valid =
    info?.bulk.rows.filter((r) => !r.blocked.length && !r.needs.length) ?? []
  const blocked = (info?.bulk.rows.length ?? 0) - valid.length
  const needs = info?.bulk.rows.flatMap((r) => r.needs) ?? []
  return (
    <Drawer
      open
      width={desktop ? 760 : '100%'}
      title={tr('Chọn dịch vụ cho nhiều đối tượng', 'Bulk services')}
      onClose={close}
      closable={!busy}
      keyboard={!busy}
      maskClosable={!busy}
      footer={
        <div className="osp-content">
          {failed && (
            <Alert
              type="error"
              message={tr(
                'Không xác nhận được thay đổi. Kiểm tra bản nháp trước khi thử lại.',
                'Unable to confirm. Check your draft before retrying.',
              )}
            />
          )}
          <Button
            type="primary"
            loading={busy}
            disabled={
              !keys.length ||
              !targets.length ||
              !!(confirmed && !info?.canApply)
            }
            onClick={submit}
          >
            {(confirmed && info?.canApply
              ? tr('Xác nhận áp dụng', 'Confirm changes')
              : tr('Xem trước', 'Preview')) +
              (targets.length ? ' (' + targets.length + ')' : '')}
          </Button>
        </div>
      }
    >
      <fieldset className="osp-nav osp-bulk" disabled={busy}>
        <strong>{tr('1. Bạn muốn làm gì?', '1. Choose an action')}</strong>
        <select
          aria-label={tr('Thao tác', 'Action')}
          value={mode}
          onChange={(e) => {
            const m = e.target.value as Mode
            setMode(m)
            setKeys([])
            setReplace(false)
            target(
              targets.filter(
                (id) => (m !== 'COPY' || id !== source) && canTarget(id, m),
              ),
            )
          }}
        >
          {Object.entries(modes).map(([m, text]) => (
            <option key={m} value={m} disabled={m === 'COPY' && !source}>
              {text}
            </option>
          ))}
        </select>
        <small>
          {mode === 'ADD'
            ? tr(
                'Chọn một dịch vụ cho các đối tượng còn trống. Để đổi dịch vụ đã chọn, dùng Thay thế.',
                'Choose one service for empty objects. Use Replace to switch services.',
              )
            : mode === 'REMOVE'
              ? tr(
                  'Chỉ gỡ các dịch vụ bạn đánh dấu.',
                  'Remove only the services you check.',
                )
              : mode === 'REPLACE'
                ? tr(
                    'Các dịch vụ không được chọn sẽ bị gỡ.',
                    'Unselected catalog services will be removed.',
                  )
                : null}
        </small>
        {mode === 'COPY' && (
          <>
            <label>
              {tr('Sao chép từ', 'Copy from')}{' '}
              <select
                value={source}
                onChange={(e) => {
                  setSource(e.target.value)
                  setKeys([])
                  target(targets.filter((id) => id !== e.target.value))
                }}
              >
                {rows
                  .filter((r) => r.apps.length)
                  .map((r) => (
                    <option key={r.item.id} value={r.item.id}>
                      {r.item.name}
                    </option>
                  ))}
              </select>
            </label>
            {tr(
              'Giữ dịch vụ đã có. Chỉ sao chép đầu ra và lựa chọn tư vấn. Yêu cầu riêng dùng chung nội dung.',
              'Keep existing selections. Copy outputs and advice only. Custom requests share their content.',
            )}
          </>
        )}
        {mode === 'REPLACE' && (
          <label>
            <input
              type="checkbox"
              checked={replace}
              onChange={(e) => {
                reset()
                setReplace(e.target.checked)
              }}
            />{' '}
            {tr(
              'Gỡ cả yêu cầu riêng không được chọn',
              'Also remove unselected custom requests',
            )}
          </label>
        )}
        <strong>
          {tr('2. Chọn đối tượng', '2. Choose objects')} · {targets.length}{' '}
          {tr('đã chọn', 'selected')}
          {!!hidden.length && (
            <>
              {' '}
              · {hidden.length} {tr('đang ẩn', 'hidden')}
            </>
          )}
        </strong>
        <div className="osp-filters">
          <Input
            placeholder={tr('Lọc đối tượng', 'Filter objects')}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <select
            aria-label={tr('Loại', 'Type')}
            value={type}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">{tr('Mọi loại', 'All types')}</option>
            {[...new Set(rows.map((r) => r.item.typeCode))].map((t) => (
              <option key={t} value={t}>
                {types[t] ?? t}
              </option>
            ))}
          </select>
          <select
            aria-label={tr('Trạng thái', 'Status')}
            value={status}
            onChange={(e) => show(e.target.value)}
          >
            <option value="">{tr('Mọi trạng thái', 'All statuses')}</option>
            {Object.entries(label).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="osp-bulk-actions">
          <Button
            type="link"
            disabled={!ids.length}
            onClick={() => target(complete ? hidden : [...hidden, ...ids])}
          >
            {complete && ids.length
              ? tr('Bỏ chọn đang hiện', 'Deselect visible')
              : tr('Chọn tất cả đang hiện', 'Select visible')}{' '}
            ({ids.length})
          </Button>{' '}
          <Button
            type="link"
            disabled={!targets.length}
            onClick={() => target([])}
          >
            {tr('Bỏ chọn hết', 'Clear all')}
          </Button>
        </div>
        <div className="osp-bulk-list">
          {visible.map(({ item, status }) => (
            <label key={item.id}>
              <input
                type="checkbox"
                disabled={!canTarget(item.id, mode)}
                checked={targets.includes(item.id)}
                onChange={(e) =>
                  target(
                    e.target.checked
                      ? [...targets, item.id]
                      : targets.filter((i) => i !== item.id),
                  )
                }
              />{' '}
              {item.name} ·{' '}
              {canTarget(item.id, mode)
                ? label[status]
                : tr('Đã có dịch vụ chính', 'Already has a primary service')}
            </label>
          ))}
        </div>
        <strong>{tr('3. Chọn dịch vụ', '3. Choose services')}</strong>
        {!targets.length && (
          <p>
            {tr(
              'Chọn đối tượng ở trên để xem dịch vụ áp dụng được.',
              'Select objects above to check eligibility.',
            )}
          </p>
        )}
        <div className="osp-bulk-list">
          {choices.map(({ key, name }) => {
            const profile =
              key.source === 'CUSTOM'
                ? undefined
                : options.services.find((s) => s.id === key.id)
            const k = token(key)
            const count = selected.filter((r) => has(r.apps, key)).length
            const fit = selected.filter((r) =>
              key.source === 'CUSTOM'
                ? options.allowCustom
                : r.choices.some(
                    (c) =>
                      c.service.id === key.id &&
                      (mode === 'REPLACE' || !c.block),
                  ),
            ).length
            return (
              <label className="osp-bulk-service" key={k}>
                <input
                  type={
                    options.limits.perObject === 1 && mode !== 'REMOVE'
                      ? 'radio'
                      : 'checkbox'
                  }
                  disabled={!targets.length}
                  checked={keys.includes(k)}
                  onChange={(e) => {
                    reset()
                    setKeys(
                      e.target.checked
                        ? options.limits.perObject === 1 && mode !== 'REMOVE'
                          ? [k]
                          : [...keys, k]
                        : keys.filter((i) => i !== k),
                    )
                  }}
                />{' '}
                {profile && <ServiceIllustration code={profile.code} tr={tr} />}
                <span>
                  {name}
                  {targets.length > 0 && (
                    <small>
                      {tr('Đã áp dụng', 'Applied')} {count}/{targets.length} ·{' '}
                      {tr('Phù hợp', 'Eligible')} {fit}/{targets.length}
                    </small>
                  )}
                </span>
              </label>
            )
          })}
        </div>
        {info && (
          <section
            ref={summary}
            tabIndex={-1}
            className="osp-content"
            aria-live="polite"
          >
            <strong>
              {tr('Tác động dự kiến', 'Expected impact')} ·{' '}
              {info.totalApplications}/{info.bulk.orderLimit}
            </strong>
            {tr('Đã có', 'Existing')}{' '}
            {info.bulk.rows.reduce((n, r) => n + r.existing, 0)} ·{' '}
            {tr('Cần lý do', 'Reasons needed')} {needs.length} ·{' '}
            {tr('Bị chặn', 'Blocked')}{' '}
            {info.bulk.rows.filter((r) => r.blocked.length).length}
            {!info.applications.added && !info.applications.removed && (
              <Alert message={tr('Không có thay đổi', 'No changes')} />
            )}
            {info.bulk.rows.map((r) => (
              <div className="osp-card" key={r.objectId}>
                <strong>
                  {rows.find((x) => x.item.id === r.objectId)?.item.name} · +
                  {r.added} / −{r.removed} · {tr('Tổng', 'Total')} {r.total}
                </strong>
                {r.blocked.map((code) => (
                  <span key={code}>{serviceLabel(code, tr)}</span>
                ))}
                {r.needs.map((n) => {
                  const k = needKey(n)
                  return (
                    <label key={k}>
                      {name(n.serviceId)}{' '}
                      {n.otherServiceId && ' + ' + name(n.otherServiceId)} ·{' '}
                      {tr('Lý do (10–500 ký tự)', 'Reason (10–500 characters)')}
                      <Input.TextArea
                        maxLength={500}
                        value={answers[k]?.reason ?? ''}
                        onChange={(e) => {
                          confirm(undefined)
                          answer({
                            ...answers,
                            [k]: { ...n, reason: e.target.value },
                          })
                        }}
                      />
                    </label>
                  )
                })}
              </div>
            ))}
            {!!blocked && !!valid.length && (
              <Button
                onClick={() => {
                  const subset = valid.map((r) => r.objectId)
                  target(subset)
                  answer(
                    Object.fromEntries(
                      Object.entries(answers).filter(([, a]) =>
                        subset.includes(a.objectId),
                      ),
                    ),
                  )
                }}
              >
                {tr('Chỉ chọn đích hợp lệ', 'Select valid targets only')} (
                {valid.length})
              </Button>
            )}
            <ChangeSummary info={info} tr={tr} />
          </section>
        )}
      </fieldset>
    </Drawer>
  )
}

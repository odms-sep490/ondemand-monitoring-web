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
import { applyChange, type Impact } from './DraftChanges'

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
  const single = props.options.limits.perObject === 1
  return (
    <div className="osp-summary">
      <strong>
        {done}/{rows.length} {tr('đối tượng hoàn tất', 'objects completed')}
        {!single && (
          <>
            {' '}
            · {body.serviceApplications.length}/{props.options.limits.perOrder}{' '}
            {tr('lượt dịch vụ', 'selections')}
          </>
        )}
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

function serviceFallbackImage(code: string) {
  if (/EXTERIOR_INSPECTION|ROOF_INSPECTION|CONSTRUCTION_PROGRESS|FACTORY_INSPECTION|CONSTRUCTION_MONITORING/.test(code)) {
    return '/images/landing/construction-640.webp'
  }
  if (/FOREST_MONITORING|LANDSCAPE_MONITORING|CROP_MONITORING/.test(code)) {
    return '/images/landing/highland-overview.webp'
  }
  if (/AREA_MONITORING|WATER_MONITORING|INFRASTRUCTURE_INSPECTION/.test(code)) {
    return '/images/landing/infrastructure-640.webp'
  }
  return undefined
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
  const single = options.limits.perObject === 1
  const emptyCount = rows.filter((r) => !r.apps.length).length
  const assignedCount = rows.filter((r) => r.apps.length > 0).length
  const [mode, setMode] = useState<Mode>(() =>
    single && emptyCount === 0 && assignedCount > 0 ? 'REPLACE' : 'ADD',
  )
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
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const markFailed = (url: string) =>
    setFailedUrls((prev) => (prev.includes(url) ? prev : [...prev, url]))
  const resolveImage = (service: ServiceOptions['services'][number]) => {
    const fallback = serviceFallbackImage(service.code)
    return [service.imageUrl, fallback].find(
      (src): src is string => Boolean(src) && !failedUrls.includes(src!),
    )
  }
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
  const modes: { id: Mode; label: string }[] = [
    ...(!single || emptyCount > 0
      ? [
          {
            id: 'ADD' as Mode,
            label: single
              ? tr('Gán cho mục chưa có', 'Assign to empty')
              : tr('Thêm', 'Add'),
          },
        ]
      : []),
    {
      id: 'REPLACE',
      label: single
        ? tr('Đổi dịch vụ đồng loạt', 'Switch service')
        : tr('Thay thế', 'Replace'),
    },
    ...(assignedCount > 0
      ? [
          {
            id: 'REMOVE' as Mode,
            label: tr('Gỡ dịch vụ', 'Remove'),
          },
        ]
      : []),
    ...(!single && source
      ? [
          {
            id: 'COPY' as Mode,
            label: tr('Sao chép từ mục khác', 'Copy from object'),
          },
        ]
      : []),
  ]
  function switchMode(m: Mode) {
    setMode(m)
    setKeys([])
    setReplace(false)
    target(
      targets.filter(
        (id) => (m !== 'COPY' || id !== source) && canTarget(id, m),
      ),
    )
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
        <p className="osp-bulk-lead">
          {tr(
            'Áp dụng hoặc đổi cùng một dịch vụ cho nhiều đối tượng cùng lúc thay vì chọn lẻ từng mục.',
            'Apply or switch one service across multiple objects at once instead of editing them one by one.',
          )}
        </p>
        <strong>{tr('1. Chọn thao tác', '1. Choose an action')}</strong>
        <div className="osp-bulk-modes" role="group" aria-label={tr('Thao tác', 'Action')}>
          {modes.map((m) => (
            <Button
              key={m.id}
              type={mode === m.id ? 'primary' : 'default'}
              aria-pressed={mode === m.id}
              onClick={() => switchMode(m.id)}
            >
              {m.label}
            </Button>
          ))}
        </div>
        <small>
          {mode === 'ADD'
            ? tr(
                'Chọn các đối tượng chưa có dịch vụ bên dưới rồi chọn dịch vụ để gán hàng loạt.',
                'Select objects without a service below, then pick a service to assign.',
              )
            : mode === 'REMOVE'
              ? tr(
                  'Chọn các đối tượng và đánh dấu dịch vụ bạn muốn gỡ bỏ.',
                  'Select objects and check the services you want to remove.',
                )
              : mode === 'REPLACE'
                ? tr(
                    'Chọn các đối tượng muốn đổi (hoặc thêm mới), rồi chọn dịch vụ áp dụng chung.',
                    'Select objects to update, then choose one service to apply to all of them.',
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
        <div className="osp-bulk-step-head">
          <strong>
            {tr('2. Chọn đối tượng', '2. Choose objects')} · {targets.length}/
            {rows.length} {tr('đã chọn', 'selected')}
            {!!hidden.length && (
              <>
                {' '}
                · {hidden.length} {tr('đang ẩn', 'hidden')}
              </>
            )}
          </strong>
          <div className="osp-bulk-actions">
            <Button
              type="link"
              size="small"
              disabled={!ids.length}
              onClick={() => target(complete ? hidden : [...hidden, ...ids])}
            >
              {complete && ids.length
                ? tr('Bỏ chọn đang hiện', 'Deselect visible')
                : tr('Chọn tất cả', 'Select visible')}{' '}
              ({ids.length})
            </Button>
            <Button
              type="link"
              size="small"
              disabled={!targets.length}
              onClick={() => target([])}
            >
              {tr('Bỏ chọn hết', 'Clear all')}
            </Button>
          </div>
        </div>
        {rows.length > 4 ? (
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
        ) : (
          <Input
            size="small"
            placeholder={tr('Lọc đối tượng', 'Filter objects')}
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        )}
        <div className="osp-bulk-list">
          {visible.map(({ item, apps, status }) => {
            const currentNames = apps
              .map((a) => all.find((c) => has([a], c.key))?.name)
              .filter(Boolean)
              .join(', ')
            const enabled = canTarget(item.id, mode)
            return (
              <label key={item.id}>
                <input
                  type="checkbox"
                  disabled={!enabled}
                  checked={targets.includes(item.id)}
                  onChange={(e) =>
                    target(
                      e.target.checked
                        ? [...targets, item.id]
                        : targets.filter((i) => i !== item.id),
                    )
                  }
                />{' '}
                <span>
                  <b>{item.name}</b>
                  <small>
                    {currentNames
                      ? tr('Đang chọn: ', 'Current: ') + currentNames
                      : label[status]}
                  </small>
                </span>
              </label>
            )
          })}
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
            const matchedChoices =
              key.source === 'CUSTOM'
                ? []
                : selected
                    .map((r) => ({
                      row: r,
                      choice: r.choices.find(
                        (c) =>
                          c.service.id === key.id &&
                          (mode === 'REPLACE' || !c.block),
                      ),
                    }))
                    .filter((x) => !!x.choice)
            const recommendedCount = matchedChoices.filter(
              (x) => x.choice!.link.compatibility === 'RECOMMENDED',
            ).length
            const directCount =
              key.source === 'CUSTOM'
                ? options.allowCustom
                  ? targets.length
                  : 0
                : matchedChoices.filter(
                    (x) => x.choice!.link.compatibility !== 'REVIEW_REQUIRED',
                  ).length
            const reviewCount =
              key.source === 'CUSTOM'
                ? 0
                : matchedChoices.filter(
                    (x) => x.choice!.link.compatibility === 'REVIEW_REQUIRED',
                  ).length
            const statusSummary = (() => {
              if (!targets.length) return null
              const parts: string[] = []
              if (count > 0) {
                parts.push(
                  `${tr('Đang chọn', 'Selected')} ${count}/${targets.length}`,
                )
              }
              if (recommendedCount === targets.length) {
                parts.push(serviceLabel('RECOMMENDED', tr))
              } else if (directCount === targets.length) {
                parts.push(serviceLabel('AVAILABLE', tr))
              } else if (reviewCount === targets.length) {
                parts.push(
                  `${serviceLabel('REVIEW_REQUIRED', tr)} (${reviewCount}/${targets.length})`,
                )
              } else {
                if (directCount > 0) {
                  parts.push(
                    `${tr('Phù hợp', 'Eligible')} ${directCount}/${targets.length}`,
                  )
                }
                if (reviewCount > 0) {
                  parts.push(
                    `${serviceLabel('REVIEW_REQUIRED', tr)} ${reviewCount}/${targets.length}`,
                  )
                }
                if (directCount === 0 && reviewCount === 0) {
                  parts.push(tr('Không phù hợp', 'Not eligible'))
                }
              }
              return parts.join(' · ')
            })()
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
                {profile &&
                  (() => {
                    const thumb = resolveImage(profile)
                    return thumb ? (
                      <img
                        className="osp-bulk-thumb"
                        src={thumb}
                        alt=""
                        loading="lazy"
                        onError={() => markFailed(thumb)}
                      />
                    ) : (
                      <ServiceIllustration code={profile.code} tr={tr} />
                    )
                  })()}
                <span>
                  {name}
                  {statusSummary && <small>{statusSummary}</small>}
                </span>
              </label>
            )
          })}
        </div>
        {info && (
          <section
            ref={summary}
            tabIndex={-1}
            className="osp-bulk-preview"
            aria-live="polite"
          >
            <strong>
              {tr('Xem trước thay đổi', 'Review changes')}
            </strong>
            {!info.applications.added && !info.applications.removed && (
              <Alert message={tr('Không có thay đổi', 'No changes')} />
            )}
            {info.bulk.rows.map((r) => {
              const objName =
                rows.find((x) => x.item.id === r.objectId)?.item.name ?? ''
              const pickedNames = choices
                .filter((c) => keys.includes(token(c.key)))
                .map((c) => c.name)
                .join(', ')
              const tone = r.blocked.length
                ? 'blocked'
                : r.removed > 0 && r.added === 0
                  ? 'remove'
                  : r.added === 0 && r.removed === 0
                    ? 'muted'
                    : 'apply'
              const outcomeText = r.blocked.length
                ? tr('Không thể áp dụng', 'Cannot apply')
                : r.added > 0 && r.removed > 0
                  ? tr('Đổi sang ', 'Switch to ') + pickedNames
                  : r.added > 0
                    ? tr('Gán ', 'Assign ') + pickedNames
                    : r.removed > 0
                      ? tr('Sẽ gỡ ', 'Remove ') + (pickedNames || tr('dịch vụ', 'service'))
                      : tr('Giữ nguyên', 'Unchanged')
              return (
                <div className="osp-bulk-preview-row" key={r.objectId}>
                  <div className="osp-bulk-preview-head">
                    <strong>{objName}</strong>
                    <span className="osp-bulk-tag" data-tone={tone}>
                      {outcomeText}
                    </span>
                  </div>
                  {r.blocked.map((code) => (
                    <span className="osp-bulk-err" key={code}>
                      {serviceLabel(code, tr)}
                    </span>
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
              )
            })}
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
            {mode === 'REMOVE' &&
              info.applications.removed > 0 &&
              info.validation.blockingIssues.some(
                (i) => i.code === 'SERVICE_REQUIRED',
              ) && (
                <Alert
                  type="info"
                  message={tr(
                    'Sau khi gỡ, bạn cần chọn dịch vụ mới cho đối tượng này trước khi sang bước hạng mục.',
                    'After removing, pick a new service for these objects before continuing to items.',
                  )}
                />
              )}
          </section>
        )}
      </fieldset>
    </Drawer>
  )
}

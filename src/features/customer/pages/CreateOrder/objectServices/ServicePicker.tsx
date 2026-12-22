import type { ItemExtras } from './ItemChecklist'
import { ServiceChecks } from './ServiceChecks'
import {
  CheckCircleFilled,
  SearchOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import { ServiceIllustration } from './ServiceIllustration'
import { exampleFor } from '../objects/objectExamples'
import { serviceExample } from './serviceExamples'
import { cachedOrder, rememberOrder } from '../objects/orderSession'
import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Drawer, Grid, Input, Spin, Tag } from 'antd'
import { api, type BodyV2, type Draft, type Tr } from '../objects/draft'
import { serviceLabel, type Application, type ServiceOptions } from './contract'
import { adaptServices, serviceDelay } from './serviceDraft'
import {
  choose,
  serviceTitle,
  normalizeSearch,
  removeSelection,
  selectionRows,
} from './selection'
import './ServicePicker.css'
import { loadChecklistFeatures } from '../objectChecklists/contract'
import { ItemChecklist } from './ItemChecklist'
import {
  ChecklistPreview,
  type Choice,
} from '../objectChecklists/ChecklistPreview'
import { BulkPanel, ServiceMatrix } from './BulkPanel'
import { ServiceRequirements, type PhotoProps } from './ServiceRequirements'

type Props = PhotoProps & {
  onServices?: (services: ServiceOptions['services']) => void
  editObjects?: () => void
  upgrade?: (
    choices: import('../objectChecklists/ChecklistPreview').Choice[],
    extras?: ItemExtras,
  ) => void
  onApplied?: (draft: Draft) => void
  body: BodyV2
  saved: Draft
  tr: Tr
  change: (body: BodyV2, delay?: number) => void
  busy: boolean
  failed: boolean
  types: Record<string, string>
}
export function ServicePicker(props: Props) {
  const { tr, saved, body, change, onServices } = props
  const [options, set] = useState<ServiceOptions>()
  const [error, fail] = useState(false)
  const [retry, reload] = useState(0)
  useEffect(() => {
    if (options) return
    const c = new AbortController()
    api
      .serviceOptions(saved.id, saved.version, c.signal)
      .then((data) => {
        if (c.signal.aborted) return
        adaptServices(saved, data)
        if (!data.limits || !data.rules) throw new Error('Incomplete catalog')
        onServices?.(data.services)
        set(data)
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true)
      })
    return () => c.abort()
  }, [saved, retry, options, onServices])
  return (
    <section className="od-panel osp-picker">
      {props.editObjects &&
        (error ||
          (options &&
            (!options.writable ||
              options.serviceConfigVersion !== body.serviceConfigVersion))) && (
          <Button
            disabled={props.busy || props.failed}
            onClick={props.editObjects}
          >
            {tr('Chỉnh sửa đối tượng', 'Edit objects')}
          </Button>
        )}
      {error ? (
        <Alert
          type="warning"
          message={tr(
            'Chưa tải được danh mục dịch vụ.',
            'Could not load services.',
          )}
          action={
            <Button
              onClick={() => {
                fail(false)
                reload((n) => n + 1)
              }}
            >
              {tr('Thử lại', 'Retry')}
            </Button>
          }
        />
      ) : !options ? (
        <Spin />
      ) : !options.writable ||
        options.serviceConfigVersion !== body.serviceConfigVersion ? (
        <Alert
          type="warning"
          message={tr(
            'Cấu hình đã thay đổi. Vui lòng kiểm tra lại.',
            'Settings changed. Reopen the draft to review.',
          )}
          action={
            options.writable ? (
              <Button
                onClick={() =>
                  change({
                    ...body,
                    step: 'SERVICES',
                    serviceConfigVersion: options.serviceConfigVersion,
                  })
                }
              >
                {tr('Kiểm tra lại', 'Revalidate')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Picker {...props} options={options} />
      )}
    </section>
  )
}

function Picker({
  editObjects,
  upgrade,
  onApplied,
  photoLimits,
  lockUpload,
  body,
  saved,
  tr,
  change,
  busy,
  failed,
  types,
  options,
}: Props & { options: ServiceOptions }) {
  const [direct, setDirect] = useState(false)
  const [editingChecklist, editChecklist] = useState(
    () => cachedOrder(saved.id)?.editingChecklist,
  )
  const [checks, setChecks] = useState(
    () => cachedOrder(saved.id)?.itemChecks ?? {},
  )
  function extrasFor(entries: typeof checks, except?: string): ItemExtras {
    const active = body.serviceApplications.filter(
      (a) => a.applicationId !== except,
    )
    const requests = active.flatMap(
      (a) => entries[a.applicationId]?.extras?.requests ?? [],
    )
    const photos = active.flatMap(
      (a) => entries[a.applicationId]?.extras?.photos ?? [],
    )
    return {
      ...(requests.length ? { requests } : {}),
      ...(photos.length ? { photos } : {}),
    }
  }
  const submittedExtras = useRef<ItemExtras>({})
  const submittedChoices = useRef<Choice[]>([])
  const requested = useRef(false)
  const heading = useRef<HTMLDivElement>(null)
  const canLaunch = !!upgrade
  useEffect(() => {
    if (!canLaunch) return
    let live = true
    void loadChecklistFeatures().then((flags) => {
      if (live) setDirect(flags.enabled && flags.writeV3)
    })
    return () => {
      live = false
    }
  }, [canLaunch])
  // Wait for the persisted revision before previewing its checklist.
  useEffect(() => {
    if (failed || (!busy && body.step !== 'SERVICES_READY')) requested.current = false
    if (!requested.current || busy || saved.body.step !== 'SERVICES_READY')
      return
    requested.current = false
    upgrade?.(submittedChoices.current, submittedExtras.current)
  }, [busy, failed, body.step, saved, upgrade])
  const rows = selectionRows(body, options)
  const [active, setActive] = useState(
    () =>
      rows.find((r) => r.item.id === cachedOrder(saved.id)?.service)?.item.id ??
      rows.find((r) => r.status !== 'done')?.item.id ??
      rows[0]?.item.id,
  )
  const [search, find] = useState('')
  const [query, filter] = useState('')
  const [type, kind] = useState('')
  const [status, show] = useState('')
  const [summary, summarize] = useState(false)
  const [bulk, batching] = useState(false)
  const [list, browse] = useState(false)
  const [detail, view] = useState('')

  const [brokenImage, setBrokenImage] = useState('')
  const [checking, check] = useState(false)
  const [error, fail] = useState('')
  const desktop = Grid.useBreakpoint().md
  const row = rows.find((r) => r.item.id === active) ?? rows[0]
  if (!row)
    return (
      <Alert type="warning" message={serviceLabel('SERVICE_REQUIRED', tr)} />
    )
  const { item, apps, choices, pairs, missing, full, near } = row
  const { Icon: ObjectIcon } = exampleFor(item.typeCode, tr)
  const { perObject, perOrder } = options.limits
  const single = perObject === 1
  const swapping = single && apps.length === 1
  const unavailable = full && !swapping
  const total = body.serviceApplications.length
  const done = rows.filter((r) => r.status === 'done').length
  const ready = body.step === 'SERVICES_READY'
  const locked = checking || ready
  const label = {
    empty: tr('○ Chưa chọn', '○ Not selected'),
    attention: tr('! Cần xử lý', '! Needs attention'),
    done: tr('✓ Hoàn tất', '✓ Complete'),
  }
  const name = (id: string) => {
    const s = options.services.find((x) => x.id === id)
    return s ? tr(s.nameVi, s.nameEn) : serviceLabel('SERVICE_INACTIVE', tr)
  }
  function open(id: string) {
    editChecklist(undefined)
    rememberOrder(saved.id, { service: id, editingChecklist: undefined })
    setActive(id)
    find('')
    heading.current?.scrollIntoView?.({ block: 'start' })
    view('')
    browse(false)
    summarize(false)
  }
  function edit(next: BodyV2, delay: number = serviceDelay.selection) {
    fail('')
    change({ ...next, step: 'SERVICES' }, delay)
  }
  function remove(app: Application) {
    edit(removeSelection(body, app.applicationId), 0)
  }
  async function proceed(
    selected: Choice[] = collected(checks),
    extras = extrasFor(checks),
  ) {
    submittedExtras.current = extras
    submittedChoices.current = selected
    const next: BodyV2 = { ...body, step: 'SERVICES_READY' }
    check(true)
    fail('')
    try {
      const result = await api.validateServices(saved, next)
      if (result.valid) {
        requested.current = direct
        change(next)
      } else {
        const issue = result.blockingIssues[0]
        if (issue?.objectId) open(issue.objectId)
        fail(serviceLabel(issue?.code ?? 'SERVICE_REQUIRED', tr))
      }
    } catch {
      fail(
        tr(
          'Chưa xác thực được. Vui lòng thử lại.',
          'Validation failed. Check the draft version and retry.',
        ),
      )
    } finally {
      check(false)
    }
  }
  const navigation = (
    <div className="osp-nav">
      <strong>
        {tr('Đối tượng giám sát', 'Monitored objects')} · {rows.length}
      </strong>
      {rows.length > 4 && (
        <>
          <Input
            allowClear
            placeholder={tr('Tìm đối tượng', 'Find object')}
            value={query}
            onChange={(e) => filter(e.target.value)}
          />
          <select
            aria-label={tr('Loại đối tượng', 'Object type')}
            value={type}
            onChange={(e) => kind(e.target.value)}
          >
            <option value="">{tr('Tất cả loại', 'All types')}</option>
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
            <option value="">{tr('Tất cả trạng thái', 'All statuses')}</option>
            {Object.entries(label).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </>
      )}
      {rows
        .filter(
          (r) =>
            (!type || r.item.typeCode === type) &&
            (!status || r.status === status) &&
            normalizeSearch(r.item.name).includes(normalizeSearch(query)),
        )
        .map((r) => (
          <button
            type="button"
            key={r.item.id}
            aria-pressed={r === row}
            onClick={() => open(r.item.id)}
          >
            <strong>{r.item.name}</strong>
            {single &&
              r.status === 'done' &&
              checks[r.apps[0]?.applicationId]?.complete && (
                <span className="osp-finished">
                  ✓ {tr('Đã chọn checklist', 'Checklist selected')}
                </span>
              )}
            <small>
              {r.apps.length === 1
                ? serviceTitle(r.apps[0], body, options.services, tr)
                : r.apps.length > 1
                  ? tr('Cần chọn lại dịch vụ chính', 'Choose a primary service')
                  : tr('Chưa chọn dịch vụ', 'No service selected')}
            </small>
          </button>
        ))}
    </div>
  )
  const details = choices.find((c) => c.service.id === detail)
  const matches = choices.filter(({ service: s }) =>
    normalizeSearch(
      [
        s.nameVi,
        s.nameEn,
        s.code,
        s.descriptionVi,
        s.descriptionEn,
        serviceExample(s.code, tr, item.typeCode).example,
      ].join(' '),
    ).includes(normalizeSearch(search)),
  )
  const collapsed = matches.filter(
    (c) =>
      !c.app &&
      c.link.compatibility === 'REVIEW_REQUIRED' &&
      !normalizeSearch(search),
  )
  const outputs = choices[0]?.service.outputs ?? []
  const commonOutputs =
    choices.length > 1 &&
    outputs.length > 0 &&
    choices.every(
      ({ service }) =>
        service.outputs.length === outputs.length &&
        outputs.every((o, i) => service.outputs[i].name === o.name),
    )
  function card({ service: s, app, link, block }: (typeof choices)[number]) {
    const { example } = serviceExample(s.code, tr, item.typeCode)
    return (
      <article key={s.id} className="osp-card" data-picked={!!app}>
        <div className="osp-card-top">
          <ServiceIllustration code={s.code} tr={tr} />
          <div className="osp-card-caption">
            {app ? (
              <span className="osp-picked">
                <CheckCircleFilled /> {tr('Đã chọn', 'Selected')}
              </span>
            ) : (
              link.compatibility !== 'AVAILABLE' && (
                <span className="osp-badge" data-kind={link.compatibility}>
                  {serviceLabel(link.compatibility, tr)}
                </span>
              )
            )}
            <h4>{name(s.id)}</h4>
          </div>
        </div>
        <p>{tr(s.descriptionVi, s.descriptionEn)}</p>
        {example && (
          <div className="osp-example">
            <b>{tr('Ví dụ', 'Example')}</b> · {example}
          </div>
        )}
        {!commonOutputs && !!s.outputs.length && (
          <div className="osp-outputs">
            {s.outputs.map((o) => (
              <span key={o.id}>{o.name}</span>
            ))}
          </div>
        )}
        <div className="od-bar">
          <Button type="link" onClick={() => view(s.id)}>
            {tr('Chi tiết', 'Details')}
          </Button>
          <Button
            icon={
              !app && !swapping ? (
                <PlusOutlined aria-hidden="true" />
              ) : undefined
            }
            type={app || swapping ? 'default' : 'primary'}
            disabled={locked || (!app && (!!block || unavailable))}
            onClick={() =>
              app ? remove(app) : edit(choose(body, item.id, s.id, options))
            }
          >
            {app
              ? tr('Gỡ', 'Remove')
              : swapping
                ? tr('Đổi sang dịch vụ này', 'Switch to this service')
                : tr('Chọn', 'Select')}
          </Button>
        </div>
        {block && !app && <small>{tr(block.messageVi, block.messageEn)}</small>}
      </article>
    )
  }
  function reason(title: string, value: string, onChange: (v: string) => void) {
    return (
      <label>
        {title} · {serviceLabel('REASON_REQUIRED', tr)}
        <Input.TextArea
          disabled={locked}
          maxLength={500}
          value={value ?? ''}
          status={(value ?? '').trim().length < 10 ? 'warning' : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    )
  }
  const sequential = single && direct
  const currentApp = apps[0]
  const collected = (entries: typeof checks) =>
    body.serviceApplications.flatMap(
      (a) => entries[a.applicationId]?.choices ?? [],
    )
  function page(applicationId?: string) {
    editChecklist(applicationId)
    rememberOrder(saved.id, {
      service: item.id,
      editingChecklist: applicationId,
    })
    heading.current?.scrollIntoView?.({ block: 'start' })
  }
  if (
    sequential &&
    !ready &&
    currentApp &&
    apps.length === 1 &&
    currentApp.applicationId === editingChecklist
  ) {
    const following = [
      ...rows.slice(rows.indexOf(row) + 1),
      ...rows.slice(0, rows.indexOf(row)),
    ].find(
      (other) =>
        other.status !== 'done' ||
        !checks[other.apps[0]?.applicationId]?.complete,
    )
    return (
      <>
        {error && <Alert type="error" message={error} />}
        <ItemChecklist
          key={currentApp.applicationId}
          id={saved.id}
          version={saved.version}
          body={body}
          app={currentApp}
          serviceName={name}
          tr={tr}
          extras={checks[currentApp.applicationId]?.extras}
          others={extrasFor(checks, currentApp.applicationId)}
          allowPhotos={options.allowPhotos}
          initial={checks[currentApp.applicationId]?.choices ?? []}
          disabled={checking || busy || failed}
          back={() => page()}
          finishLabel={
            following
              ? tr('Tiếp theo · ', 'Next · ') + following.item.name + ' →'
              : tr('Rà soát tất cả đối tượng', 'Review all objects')
          }
          save={(choices, finish, extras) => {
            const entries = {
              ...checks,
              [currentApp.applicationId]: { choices, complete: finish, extras },
            }
            setChecks(entries)
            rememberOrder(saved.id, { itemChecks: entries })
            if (!finish) return
            if (following) {
              page()
              open(following.item.id)
            } else void proceed(collected(entries), extrasFor(entries))
          }}
        />
      </>
    )
  }
  const next = [
    ...rows.slice(rows.indexOf(row) + 1),
    ...rows.slice(0, rows.indexOf(row)),
  ].find((r) => r.status !== 'done')
  return (
    <>
      <div ref={heading} className="od-bar osp-heading">
        <div>
          <h3>{tr('Dịch vụ theo đối tượng', 'Services by object')}</h3>
          <p>
            {sequential && !ready
              ? tr(
                  'Chọn dịch vụ, sau đó hoàn tất checklist cho từng đối tượng.',
                  'Choose a service and complete its checklist before moving on.',
                )
              : ready
                ? tr(
                    'Kiểm tra lựa chọn trước khi sang checklist.',
                    'Review your choices before continuing.',
                  )
                : tr(
                    'Chọn một dịch vụ chính cho mỗi đối tượng. Bạn có thể thêm yêu cầu ở bước checklist.',
                    'Choose one primary service per object. Add extra requests in the checklist step.',
                  )}
          </p>
        </div>
        {rows.length > 1 && (
          <strong>
            {done}/{rows.length} {tr('đối tượng hoàn tất', 'objects completed')}
          </strong>
        )}
        {rows.length > 1 && !desktop && (
          <Button onClick={() => browse(true)}>
            {tr('Danh sách đối tượng', 'Objects')}
          </Button>
        )}
        <div className="osp-tools">
          {' '}
          {options.allowBulk && onApplied && !ready && rows.length > 1 && (
            <>
              <Button disabled={busy || locked} onClick={() => batching(true)}>
                {tr('Chọn cho nhiều đối tượng', 'Apply to multiple objects')}
              </Button>
              {bulk && (
                <BulkPanel
                  key={saved.version}
                  {...{ body, saved, options, tr, types, label, rows }}
                  initial={item.id}
                  close={() => batching(false)}
                  applied={(result) => {
                    batching(false)
                    onApplied(result)
                    summarize(true)
                  }}
                />
              )}
            </>
          )}
          <Button onClick={() => summarize(true)}>
            {tr('Xem tổng hợp', 'Summary')}
          </Button>
        </div>
      </div>
      <div className="osp-layout">
        {rows.length > 1 && desktop && navigation}
        <section className="osp-content">
          <div className="osp-current">
            <ObjectIcon aria-hidden="true" />
            <strong>{item.name}</strong>
            {types[item.typeCode] &&
              types[item.typeCode] !== item.name.replace(/\s+\d+$/, '') && (
                <span>{types[item.typeCode]}</span>
              )}
            <small>
              {single ? (
                swapping ? (
                  tr('Đã chọn dịch vụ chính', 'Primary service selected')
                ) : (
                  tr('Chọn 1 dịch vụ chính', 'Choose one primary service')
                )
              ) : (
                <>
                  {tr('Đã chọn', 'Selected')} {apps.length}/{perObject}{' '}
                  {tr('dịch vụ', 'services')}
                </>
              )}
            </small>
          </div>
          {single && apps.length > 1 && (
            <Alert
              type="warning"
              message={tr(
                'Bạn đã chọn nhiều dịch vụ trước đây. Hãy giữ lại một dịch vụ chính cho đối tượng này. Các công việc khác có thể thêm ở bước checklist.',
                'Remove services until one primary service remains.',
              )}
            />
          )}
          {near && !single && (
            <Alert
              type="warning"
              message={
                full
                  ? tr(
                      'Đã đạt giới hạn. Gỡ một dịch vụ để đổi.',
                      'Limit reached. Remove a service to switch.',
                    )
                  : serviceLabel('LIMIT_WARNING', tr)
              }
            />
          )}
          <ServiceRequirements
            remove={remove}
            key={item.id}
            item={item}
            saved={saved}
            body={body}
            options={options}
            tr={tr}
            locked={locked}
            busy={busy}
            failed={failed}
            edit={edit}
            photoLimits={photoLimits}
            lockUpload={lockUpload}
          />
          {missing.length > 0 && (
            <Alert
              type="error"
              message={serviceLabel('UNSUPPORTED', tr)}
              description={missing.map((a) => (
                <Button
                  key={a.applicationId}
                  disabled={locked}
                  onClick={() => remove(a)}
                >
                  {tr('Gỡ', 'Remove')} · {name(a.serviceId!)}
                </Button>
              ))}
            />
          )}
          {choices.map(
            ({ app, link, service }) =>
              app &&
              link.compatibility === 'REVIEW_REQUIRED' && (
                <div key={app.applicationId}>
                  {reason(name(service.id), app.reason, (v) =>
                    edit(
                      {
                        ...body,
                        serviceApplications: body.serviceApplications.map(
                          (a) => (a === app ? { ...a, reason: v } : a),
                        ),
                      },
                      serviceDelay.text,
                    ),
                  )}
                </div>
              ),
          )}
          {pairs.map(({ a, b, rule, reason: value, objectId }) => (
            <div key={a + b}>
              <Alert
                type={rule.action === 'BLOCK' ? 'error' : 'warning'}
                message={name(rule.a) + ' + ' + name(rule.b)}
                description={tr(rule.messageVi, rule.messageEn)}
              />
              {rule.action === 'REQUIRE_REASON' &&
                reason(tr('Lý do kết hợp', 'Combination reason'), value, (v) =>
                  edit(
                    {
                      ...body,
                      pairReasons: [
                        ...body.pairReasons.filter(
                          (r) => r.a !== a || r.b !== b,
                        ),
                        { objectId, a, b, reason: v },
                      ],
                    },
                    serviceDelay.text,
                  ),
                )}
            </div>
          ))}
          {!ready && (
            <>
              <Input
                prefix={<SearchOutlined />}
                aria-label={tr('Tìm dịch vụ', 'Find service')}
                allowClear
                value={search}
                placeholder={tr('Tìm dịch vụ', 'Find service')}
                onChange={(e) => find(e.target.value)}
              />
              {commonOutputs && matches.length > 0 && (
                <div className="osp-shared">
                  <strong>
                    {tr('Sản phẩm có thể chọn', 'Available deliverables')}
                  </strong>
                  {outputs.map((o) => (
                    <span key={o.id}>{o.name}</span>
                  ))}
                </div>
              )}
              {!matches.length && (
                <p>
                  {tr('Không có dịch vụ phù hợp.', 'No matching services.')}
                </p>
              )}
              <div className="osp-grid">
                {matches.filter((c) => !collapsed.includes(c)).map(card)}
              </div>
              {!!collapsed.length && (
                <details key={item.id} className="osp-review">
                  <summary>
                    {tr(
                      'Dịch vụ khác cần quản lý xem xét',
                      'Other services requiring review',
                    )}{' '}
                    ({collapsed.length})
                  </summary>
                  <p>
                    {tr(
                      'Bạn có thể chọn các dịch vụ này. Quản lý sẽ xem xét mức độ phù hợp với đối tượng.',
                      'You can select these services. A manager will review their suitability.',
                    )}
                  </p>
                  <div className="osp-grid">{collapsed.map(card)}</div>
                </details>
              )}
            </>
          )}
        </section>
      </div>
      {error && <Alert type="error" message={error} />}
      {ready && !busy && (
        <Alert
          type="success"
          message={tr('Đã xác nhận dịch vụ.', 'Services confirmed.')}
        />
      )}
      {ready &&
        !direct &&
        !busy &&
        !failed &&
        saved.body.step === 'SERVICES_READY' && (
          <ChecklistPreview
            upgrade={upgrade}
            key={saved.id + '/' + saved.version}
            id={saved.id}
            version={saved.version}
            body={body}
            tr={tr}
            serviceName={name}
          />
        )}
      <footer className="od-bar osp-footer">
        <Button
          disabled={busy || checking || failed}
          onClick={editObjects ?? (() => change({ ...body, step: 'READY' }))}
        >
          {editObjects
            ? tr('Chỉnh sửa đối tượng', 'Edit objects')
            : tr('Quay lại', 'Back')}
        </Button>
        <span role="status">
          {failed
            ? tr('Lưu lỗi', 'Save failed')
            : busy
              ? tr('Đang cập nhật…', 'Updating…')
              : null}
        </span>
        {!ready && row.status !== 'done' && (
          <span className="osp-hint">
            {row.status === 'empty'
              ? tr('Chọn dịch vụ để tiếp tục', 'Select a service to continue')
              : tr(
                  'Bổ sung thông tin còn thiếu',
                  'Complete the missing details',
                )}
          </span>
        )}
        {ready ? (
          <Button disabled={busy} onClick={() => edit(body, 0)}>
            {tr('Chỉnh sửa dịch vụ', 'Edit services')}
          </Button>
        ) : sequential ? (
          <Button
            type="primary"
            disabled={busy || failed || checking || row.status !== 'done'}
            onClick={() => page(currentApp.applicationId)}
          >
            {tr('Chọn checklist', 'Choose checklist')} · {item.name} →
          </Button>
        ) : next ? (
          <Button
            type={row.status === 'done' ? 'primary' : 'default'}
            disabled={checking}
            onClick={() => open(next.item.id)}
          >
            {tr('Tiếp theo', 'Next')} · {next.item.name} →
          </Button>
        ) : (
          <Button
            type="primary"
            loading={checking}
            disabled={busy || done !== rows.length || total > perOrder}
            onClick={() => void proceed()}
          >
            {direct
              ? tr('Chọn checklist', 'Choose checklist')
              : tr('Tiếp tục', 'Continue')}
          </Button>
        )}
        {ready && direct && (
          <Button
            type="primary"
            disabled={busy || failed || saved.body.step !== 'SERVICES_READY'}
            onClick={() => upgrade?.(collected(checks), extrasFor(checks))}
          >
            {tr('Chọn checklist', 'Choose checklist')}
          </Button>
        )}
      </footer>
      <Drawer
        open={list}
        title={tr('Đối tượng', 'Objects')}
        onClose={() => browse(false)}
      >
        {navigation}
      </Drawer>
      <Drawer
        open={summary}
        width={desktop ? 540 : '100%'}
        title={tr('Tổng hợp dịch vụ', 'Service summary')}
        onClose={() => summarize(false)}
      >
        <ServiceMatrix {...{ rows, body, options, tr, label, open }} />
      </Drawer>
      <Drawer
        open={!!details}
        width={desktop ? 460 : '100%'}
        footer={
          details &&
          !details.app && (
            <Button
              type="primary"
              block
              disabled={locked || !!details.block || unavailable}
              onClick={() => {
                edit(choose(body, item.id, details.service.id, options))
                view('')
              }}
            >
              {swapping
                ? tr('Đổi sang dịch vụ này', 'Switch to this service')
                : tr('Chọn dịch vụ này', 'Select this service')}
            </Button>
          )
        }
        title={
          detail && (
            <>
              <small className="osp-owner">{item.name}</small>
              {name(detail)}
            </>
          )
        }
        onClose={() => view('')}
      >
        {details && (
          <div className="osp-info">
            {(!details.service.imageUrl ||
              brokenImage === details.service.imageUrl) && (
              <ServiceIllustration code={details.service.code} tr={tr} />
            )}
            {details.service.imageUrl &&
              brokenImage !== details.service.imageUrl && (
                <img
                  className="osp-detail-image"
                  loading="lazy"
                  src={details.service.imageUrl}
                  alt=""
                  onError={(e) => {
                    setBrokenImage(e.currentTarget.getAttribute('src') ?? '')
                  }}
                />
              )}

            <strong>{item.name}</strong>
            <p>
              {tr(details.service.descriptionVi, details.service.descriptionEn)}
            </p>
            {serviceExample(details.service.code, tr, item.typeCode)
              .example && (
              <div className="osp-example">
                <b>{tr('Ví dụ', 'Example')}</b> ·{' '}
                {
                  serviceExample(details.service.code, tr, item.typeCode)
                    .example
                }
              </div>
            )}
            <p>{tr(details.link.guidanceVi, details.link.guidanceEn)}</p>
            {!!details.service.outputs.length && (
              <section>
                <h4>{tr('Sản phẩm bàn giao', 'Deliverables')}</h4>
                {details.service.outputs.map((o) => (
                  <Tag key={o.id}>{o.name}</Tag>
                ))}
              </section>
            )}
            <ServiceChecks
              service={details.service}
              objectId={item.id}
              tr={tr}
            />
          </div>
        )}
      </Drawer>
    </>
  )
}

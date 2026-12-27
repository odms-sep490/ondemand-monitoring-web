import { orderV2Flag } from '../../config/env'
import { useState, useEffect } from 'react'
import { Alert, Button, Modal, Space, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'
import { ScopeHistory } from './ScopeHistory'
import { SupplementMerge } from './SupplementMerge'
import { SurveyReport } from './SurveyReport'
import { ScopeOffers } from './ScopeOffers'
import { PolygonEdit } from './ProposalPolygon'
import { ProposalObjects, type Group } from './ProposalObjects'
import { ProposalServices, type Choice } from './ProposalServices'

type Field = { key: string; label: string; original: string; limit: number }
type Change = { field: string; value: string; impact: string; reason: string }
type Delta = {
  field: string
  added: number
  removed: number
  outside: boolean
  services: number
  tasks: number
  points: number
  label?: string
  geometry?: string
  source?: string
  pointsToReview?: number
  surveyedServices?: number
  accessReview?: boolean
}
type Body = {
  internal: string
  changes: Change[]
  groups?: Group[]
  choices?: Choice[]
}
type Page = {
  scope: string
  checklist: number
  fields: Field[]
  draft: { id: string | null; version: number; impact: string; body: Body }
  checkpoints: number[]
  reworkAvailable?: boolean
}
const levels: Record<string, string[]> = {
  INTERNAL: ['Nội bộ', 'Internal'],
  NORMALIZATION: ['Chuẩn hóa', 'Normalization'],
  MATERIAL: ['Thay đổi phạm vi', 'Material'],
  BLOCKING: ['Cần xử lý', 'Blocking'],
}
const names: Record<string, string[]> = {
  area: ['Khu vực', 'Area'],
  boundary: ['Ranh giới', 'Boundary'],
  address: ['Địa chỉ', 'Address'],
  name: ['Tên đối tượng', 'Object name'],
  description: ['Mô tả', 'Description'],
  purpose: ['Mục đích', 'Purpose'],
  output: ['Sản phẩm bàn giao', 'Deliverables'],
  task: ['Công việc', 'Task'],
}
export function ManagerPlan({
  id,
  scope,
  refresh,
}: {
  id: string
  scope: string
  refresh?: () => void
}) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  const t = (vi: string, en: string) => [vi, en][i]
  const [open, toggle] = useState(false)
  const [page, set] = useState<Page>()
  const [body, edit] = useState<Body>()
  const [pending, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [tab, view] = useState('edit')
  const [undo, remember] = useState<Body[]>([])
  const [focus, select] = useState('address')
  const path = '/api/order-intake/' + encodeURIComponent(id) + '/plan'
  const dirty = body !== page?.draft.body
  const [preview, show] = useState<{
    body: Body
    rows: Delta[]
    approved: boolean
  }>()
  const area =
    body?.changes.find((x) => x.field === 'area')?.value ??
    page?.fields.find((f) => f.key === 'area')?.original
  const objects =
    page?.fields
      .filter((f) => f.key.startsWith('name/'))
      .map((f) => ({ value: f.key.slice(5), label: f.label })) ?? []
  const geometry =
    !!body?.groups?.length ||
    body?.changes.some(
      (x) => x.field === 'area' || x.field.startsWith('boundary/'),
    )
  const blocked = geometry && (preview?.body !== body || !preview?.approved)
  const rebuild =
    !!geometry ||
    !!body?.choices?.length ||
    !!body?.changes.some((e) => e.field.startsWith('output/'))
  const allowRework =
    page?.reworkAvailable &&
    orderV2Flag(import.meta.env.VITE_ORDER_V2_REWORK_ENABLED) &&
    rebuild &&
    body?.changes.every(
      (e) =>
        (e.field === 'area' ||
          e.field.startsWith('boundary/') ||
          e.field.startsWith('output/')) &&
        e.reason.trim() &&
        e.value.trim(),
    )
  async function compare() {
    if (!page || !body) return
    wait(true)
    fail(false)
    try {
      const rows = await apiRequest<Delta[]>(path + '/preview', {
        method: 'POST',
        body: {
          scope,
          draft: page.draft.id,
          version: page.draft.version,
          body,
        },
      })
      show({ body, rows, approved: false })
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  async function load(checkpoint?: number, resolution?: object) {
    wait(true)
    fail(false)
    try {
      const next = resolution
        ? await apiRequest<Page>(path + '/merge', {
            method: 'POST',
            body: {
              scope,
              draft: page?.draft.id,
              version: page?.draft.version,
              ...resolution,
            },
          })
        : checkpoint == null
          ? await apiRequest<Page>(path + '?scope=' + scope)
          : await apiRequest<Page>(path + '/restore', {
              method: 'POST',
              body: {
                scope,
                checkpoint,
                draft: page?.draft.id,
                version: page?.draft.version,
              },
            })
      set(next)
      edit(next.draft.body)
      remember([])
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    if (!page || !body || !dirty || pending || failed || blocked) return
    const timer = setTimeout(() => {
      wait(true)
      void apiRequest<Page>(path, {
        method: 'PUT',
        body: {
          scope,
          draft: page.draft.id,
          version: page.draft.version,
          body,
        },
      })
        .then((next) => {
          set(next)
          edit((old) => (old === body ? next.draft.body : old))
        })
        .catch(() => fail(true))
        .finally(() => wait(false))
    }, 700)
    return () => clearTimeout(timer)
  }, [body, dirty, page, path, pending, scope, failed, blocked])
  const label = (field: Field) =>
    names[field.key.split('/')[0]]?.[i] + ' · ' + field.label
  const field = page?.fields.find((v) => v.key === focus)
  const row = body?.changes.find((x) => x.field === focus)
  const map = focus === 'area' || focus.startsWith('boundary/')
  function change(next: Body) {
    if (body) remember((u) => [...u.slice(-19), body])
    edit(next)
  }
  function update(delta: Partial<Change>) {
    if (!body || !field) return
    const current = row ?? {
      field: focus,
      value: field.original,
      impact: 'INTERNAL',
      reason: '',
    }
    change({
      ...body,
      changes: [
        ...body.changes.filter((x) => x.field !== focus),
        { ...current, ...delta },
      ],
    })
  }
  const tabs = {
    edit: t('Nháp', 'Draft'),
    diff: t('Khác biệt', 'Differences'),
    issues: t('Vấn đề', 'Issues'),
    preview: t('Khách xem', 'Customer view'),
  }
  return (
    <>
      <Button
        onClick={() => {
          toggle(true)
          if (!page) void load()
        }}
      >
        {t('Soạn phương án', 'Prepare proposal')}
      </Button>
      <Modal
        title={t('Phương án trước báo giá', 'Pre-quote proposal')}
        open={open}
        width={800}
        footer={null}
        maskClosable={false}
        onCancel={() => toggle(false)}
      >
        {failed && (
          <Alert
            type="error"
            message={t(
              'Không đồng bộ được. Kiểm tra phiên bản, khu vực và các đối tượng nằm ngoài vùng.',
              'Cannot sync. Check version and area coverage.',
            )}
            action={
              <Button onClick={() => (page ? fail(false) : void load())}>
                {t('Thử lại', 'Retry')}
              </Button>
            }
          />
        )}
        {page && body && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Space wrap>
              <ScopeHistory order={id} current={scope} pinned />
              {orderV2Flag(import.meta.env.VITE_ORDER_V2_REPORT_ENABLED) && (
                <SurveyReport id={id} manager />
              )}
              <Tag color={dirty ? 'orange' : 'green'}>
                {dirty ? t('Chưa lưu', 'Unsaved') : t('Đã lưu', 'Saved')} · v
                {page.draft.version}
              </Tag>
              <Tag>{levels[page.draft.impact]?.[i]}</Tag>
            </Space>
            <Space wrap>
              {Object.entries(tabs).map(([key, name]) => (
                <Button
                  key={key}
                  type={tab === key ? 'primary' : 'default'}
                  onClick={() => view(key)}
                >
                  {name}
                </Button>
              ))}
            </Space>
            {tab === 'edit' &&
              orderV2Flag(import.meta.env.VITE_ORDER_V2_FIELD_REQUEST_ENABLED) && (
                <SupplementMerge
                  path={path}
                  scope={scope}
                  key={page.draft.id + '/' + page.draft.version}
                  i={i}
                  disabled={dirty || pending}
                  resolve={(r) => void load(undefined, r)}
                />
              )}
            {tab === 'preview' && rebuild && (
              <Alert
                type={allowRework ? 'info' : 'warning'}
                message={
                  allowRework
                    ? t(
                        'Khách hàng sẽ rà lại đối tượng, dịch vụ và checklist trước khi gửi lại đơn.',
                        'The customer must review objects, services and checklists before resubmitting.',
                      )
                    : t(
                        'Tách phần chỉnh văn bản khỏi thay đổi cấu trúc và kiểm tra quyền gửi lại.',
                        'Separate text edits from structural changes and check revision access.',
                      )
                }
              />
            )}
            {tab === 'preview' &&
              orderV2Flag(import.meta.env.VITE_ORDER_V2_OFFER_ENABLED) && (
                <ScopeOffers
                  id={id}
                  manager
                  publish={{
                    scope,
                    draft: page.draft.id,
                    version: page.draft.version,
                    unchanged: !body.changes.length && !rebuild,
                  }}
                  disabled={
                    dirty ||
                    pending ||
                    ((rebuild || page.draft.impact === 'BLOCKING') &&
                      !allowRework)
                  }
                  refresh={() => {
                    toggle(false)
                    refresh?.()
                  }}
                />
              )}
            <ProposalServices
              key={page.draft.version}
              path={path}
              scope={scope}
              draft={page.draft.id}
              version={page.draft.version}
              body={body}
              i={i}
              disabled={pending}
              apply={
                tab === 'edit'
                  ? (choices) => change({ ...body, choices })
                  : undefined
              }
            />
            {area && (
              <ProposalObjects
                key={area}
                path={path}
                scope={scope}
                area={area}
                objects={objects}
                groups={body.groups ?? []}
                i={i}
                edit={
                  tab === 'edit'
                    ? (groups) => change({ ...body, groups })
                    : undefined
                }
              />
            )}
            {geometry && (
              <section>
                <Alert
                  type="warning"
                  message={t(
                    'Cần rà lại lối tiếp cận và phạm vi khảo sát. Phần mở rộng chưa được khảo sát.',
                    'Review access and survey coverage. Extensions are not surveyed.',
                  )}
                />
                <Button disabled={pending} onClick={() => void compare()}>
                  {t('Kiểm tra tác động', 'Check impact')}
                </Button>
                {preview?.body === body && (
                  <>
                    {area && (
                      <PolygonEdit
                        disabled
                        field={{
                          key: 'map',
                          label: '',
                          limit: 65536,
                          original: JSON.stringify({
                            type: 'GeometryCollection',
                            geometries: page.fields
                              .filter(
                                (f) =>
                                  f.key === 'area' ||
                                  f.key.startsWith('boundary/'),
                              )
                              .map((f) => JSON.parse(f.original)),
                          }),
                        }}
                        value={JSON.stringify({
                          type: 'GeometryCollection',
                          geometries: preview.rows.flatMap((d) =>
                            d.geometry ? [JSON.parse(d.geometry)] : [],
                          ),
                        })}
                        i={i}
                        apply={() => {}}
                      />
                    )}
                    {preview.rows.map((d) => (
                      <div key={d.field}>
                        {page.fields.find((f) => f.key === d.field)?.label ??
                          d.label}{' '}
                        · +{d.added.toFixed(1)} m² / −{d.removed.toFixed(1)} m²
                        {d.field !== 'area' && (
                          <>
                            {' '}
                            · {d.services} {t('dịch vụ', 'services')} ·{' '}
                            {d.tasks} {t('công việc', 'tasks')} · {d.points} POI
                          </>
                        )}
                        {!!d.pointsToReview && (
                          <Tag color="orange">
                            {d.pointsToReview}{' '}
                            {t('POI cần định vị lại', 'POIs to relocate')}
                          </Tag>
                        )}
                        {!!d.surveyedServices && (
                          <Tag color="gold">
                            {d.surveyedServices}{' '}
                            {t(
                              'dịch vụ cần rà soát khảo sát',
                              'services to recheck for survey coverage',
                            )}
                          </Tag>
                        )}
                        {d.accessReview && (
                          <Tag color="orange">
                            {t(
                              'Kiểm tra lại lối tiếp cận',
                              'Recheck site access',
                            )}
                          </Tag>
                        )}
                        {d.outside && (
                          <Tag color="red">
                            {t(
                              'Ngoài vùng, cần vẽ lại',
                              'Outside area, redraw',
                            )}
                          </Tag>
                        )}
                      </div>
                    ))}
                    <Button
                      disabled={
                        !dirty || pending || preview.rows.some((d) => d.outside)
                      }
                      onClick={() => show({ ...preview, approved: true })}
                    >
                      {t('Lưu vào nháp', 'Save to draft')}
                    </Button>
                  </>
                )}
              </section>
            )}
            {tab === 'edit' ? (
              <>
                <label>
                  {t('Ghi chú nội bộ', 'Internal note')}
                  <textarea
                    className="ant-input"
                    value={body.internal}
                    maxLength={3000}
                    onChange={(e) =>
                      change({ ...body, internal: e.target.value })
                    }
                  />
                </label>
                <select
                  aria-label={t('Phần điều chỉnh', 'Field')}
                  value={focus}
                  onChange={(e) => select(e.target.value)}
                  style={{ maxWidth: '100%' }}
                >
                  {page.fields
                    .filter(
                      (f) =>
                        !f.key.startsWith('output/') ||
                        orderV2Flag(import.meta.env.VITE_ORDER_V2_REWORK_ENABLED),
                    )
                    .map((f) => (
                      <option value={f.key} key={f.key}>
                        {label(f)}
                      </option>
                    ))}
                </select>
                {field &&
                  (map ? (
                    <PolygonEdit
                      key={focus}
                      field={field}
                      value={row?.value ?? field.original}
                      apply={(value) => update({ value })}
                      i={i}
                      disabled={false}
                    />
                  ) : (
                    <>
                      <p>
                        {t('Bản khách gửi', 'Original')} ·{' '}
                        {field.original || '—'}
                      </p>
                      {field.key.startsWith('output/') && (
                        <p>
                          {t(
                            'Khách hàng cần chọn sản phẩm bàn giao trong bước Dịch vụ và gửi lại đơn.',
                            'The customer must select deliverables under Services and resubmit.',
                          )}
                        </p>
                      )}
                      <label>
                        {t('Giá trị đề xuất', 'Proposed value')}
                        <textarea
                          className="ant-input"
                          maxLength={field.limit}
                          value={row?.value ?? field.original}
                          onChange={(e) => update({ value: e.target.value })}
                        />
                      </label>
                    </>
                  ))}
                {row && (
                  <>
                    <label>
                      {t('Lý do thay đổi', 'Reason')}
                      <input
                        className="ant-input"
                        maxLength={500}
                        value={row.reason}
                        onChange={(e) =>
                          update({
                            reason: e.target.value,
                            impact: row.reason ? row.impact : 'INTERNAL',
                          })
                        }
                      />
                    </label>
                    <select
                      aria-label={t('Mức ảnh hưởng', 'Impact')}
                      value={row.impact}
                      onChange={(e) => update({ impact: e.target.value })}
                    >
                      {Object.entries(levels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v[i]}
                        </option>
                      ))}
                    </select>
                    <Button
                      onClick={() =>
                        change({
                          ...body,
                          changes: body.changes.filter(
                            (x) => x.field !== focus,
                          ),
                        })
                      }
                    >
                      {t('Khôi phục trường này', 'Reset field')}
                    </Button>
                  </>
                )}
                <Space wrap>
                  <Button
                    disabled={!undo.length}
                    onClick={() => {
                      edit(undo.at(-1))
                      remember(undo.slice(0, -1))
                    }}
                  >
                    {t('Hoàn tác', 'Undo')}
                  </Button>
                  {page.checkpoints.length > 0 && (
                    <select
                      disabled={pending || dirty}
                      aria-label={t(
                        'Khôi phục thành nháp mới',
                        'Restore as new draft',
                      )}
                      value=""
                      onChange={(e) => void load(Number(e.target.value))}
                    >
                      <option disabled value="">
                        {t('Khôi phục thành nháp mới', 'Restore as new draft')}
                      </option>
                      {page.checkpoints.map((n) => (
                        <option key={n} value={n}>
                          v{n}
                        </option>
                      ))}
                    </select>
                  )}
                </Space>
              </>
            ) : (
              <>
                {body.changes
                  .filter((x) => tab !== 'issues' || x.impact === 'BLOCKING')
                  .map((x) => {
                    const f = page.fields.find((v) => v.key === x.field)
                    return f ? (
                      <section key={x.field}>
                        <h4>{label(f)}</h4>
                        {x.field === 'area' ||
                        x.field.startsWith('boundary/') ? (
                          <PolygonEdit
                            disabled
                            field={f}
                            value={x.value}
                            i={i}
                            apply={() => {}}
                          />
                        ) : (
                          <p>
                            {f.original} → {x.value}
                          </p>
                        )}
                        <p>{x.reason}</p>
                        {tab !== 'preview' && <Tag>{levels[x.impact][i]}</Tag>}
                      </section>
                    ) : null
                  })}
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}

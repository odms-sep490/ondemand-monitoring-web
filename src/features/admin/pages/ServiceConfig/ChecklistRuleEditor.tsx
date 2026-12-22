import { useEffect, useState } from 'react'
import { Button, Spin } from 'antd'
import { apiRequest } from '../../../../shared/api/httpClient'
import { useLanguage } from '../../../../shared/i18n'

const url = '/api/admin/monitoring-objects/checklist-rules'
type Props = {
  profileId: string
  code: string
  revision: number
  typeCode: string
  typeName: string
  video: boolean
  deferred: boolean
}
type Range = { min: number; standard: number; max: number }
type Condition = {
  field: string
  op: 'GTE' | 'LTE' | 'EQ'
  value: string | boolean | number
}
type Mode =
  'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL' | 'CONDITIONAL' | 'NOT_APPLICABLE'
type Policy = {
  library?:
    'SERVICE_ONLY' | 'ADD_ON_ALLOWED' | 'REVIEW_REQUIRED' | 'INTERNAL_ONLY'
  allowException?: boolean
  mode: Mode
  count: Range
  seconds?: Range | null
  condition?: Condition | null
}
type State = 'PUBLISHED' | 'DRAFT' | 'RETIRED'
type Row = {
  id: number
  revision: number
  state: State
  policy: Policy
  actorId: string
  changedAt: string
}
type Field = {
  code: string
  nameVi: string
  nameEn: string
  kind: string
  options: { code: string; nameVi: string; nameEn: string }[]
}
type View = {
  version: number
  published?: Row | null
  fallback?: Row | null
  history: Row[]
  fields: Field[]
}
type Impact = {
  next: Policy
  affectedTypes: string[]
  warnings: string[]
  previewToken: string
}
const invalid = (r: Range, limit: number) =>
  ![r.min, r.standard, r.max].every(Number.isInteger) ||
  r.min < 1 ||
  r.standard < r.min ||
  r.max < r.standard ||
  r.max > limit
function initial(f: Field): Condition {
  return {
    field: f.code,
    op: 'EQ',
    value:
      f.kind === 'BOOLEAN'
        ? true
        : f.kind === 'SINGLE'
          ? (f.options[0]?.code ?? '')
          : 0,
  }
}

export function ChecklistRuleEditor(props: Props) {
  const { lang } = useLanguage()
  const [open, toggle] = useState(false)
  const [general, scope] = useState(false)
  return (
    <div className="od-rule">
      <Button aria-expanded={open} onClick={() => toggle(!open)}>
        {open
          ? lang === 'vi'
            ? 'Đóng cấu hình'
            : 'Close settings'
          : lang === 'vi'
            ? 'Cấu hình quy tắc'
            : 'Configure rule'}
      </Button>
      {open && (
        <>
          <label>
            {lang === 'vi' ? 'Phạm vi' : 'Scope'}
            <select
              value={general ? 'all' : 'type'}
              onChange={(e) => scope(e.target.value === 'all')}
            >
              <option value="type">{props.typeName}</option>
              <option value="all">
                {lang === 'vi' ? 'Mặc định dịch vụ' : 'Service default'}
              </option>
            </select>
          </label>
          <Form key={String(general)} {...props} general={general} />
        </>
      )}
    </div>
  )
}
function Form({
  profileId,
  code,
  revision,
  typeCode,
  video,
  deferred,
  general,
}: Props & { general: boolean }) {
  const { lang } = useLanguage()
  const t = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [view, load] = useState<View>()
  const [policy, set] = useState<Policy>({
    mode: 'RECOMMENDED',
    count: { min: 1, standard: 1, max: video ? 3 : 10 },
    seconds: video ? { min: 5, standard: 15, max: 120 } : null,
  })
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [done, finish] = useState<State>()
  const [preview, show] = useState<Impact & { state: State }>()
  useEffect(() => {
    const ctrl = new AbortController()
    void apiRequest<View>(url, {
      query: {
        profileId,
        code,
        revision,
        typeCode: general ? undefined : typeCode,
      },
      signal: ctrl.signal,
    })
      .then((v) => {
        if (ctrl.signal.aborted) return
        load(v)
        const latest = v.history[0] ?? v.fallback
        if (latest) set(latest.policy)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [profileId, code, revision, typeCode, general, attempt])
  if (!view)
    return error ? (
      <Button
        onClick={() => {
          fail(false)
          retry(attempt + 1)
        }}
      >
        {t('Thử lại', 'Retry')}
      </Button>
    ) : (
      <Spin />
    )
  const current = view.published ?? view.fallback
  const field = view.fields.find((f) => f.code === policy.condition?.field)
  const numeric = field?.kind === 'INTEGER' || field?.kind === 'DECIMAL'
  const condition = policy.condition
  const modes = {
    REQUIRED: t('Bắt buộc', 'Required'),
    RECOMMENDED: t('Đề xuất', 'Recommended'),
    OPTIONAL: t('Tùy chọn', 'Optional'),
    NOT_APPLICABLE: t('Không áp dụng', 'Not applicable'),
    CONDITIONAL: t('Theo điều kiện', 'Conditional'),
  }
  const actions = {
    DRAFT: t('Lưu nháp', 'Save draft'),
    PUBLISHED: t('Phát hành', 'Publish'),
    RETIRED: t('Ngừng áp dụng', 'Retire'),
  }
  const warnings: Record<string, string> = {
    SIMILAR: t('Có công việc tương tự', 'Similar task'),
    CONFLICT: t(
      'Giới hạn xung đột với dịch vụ khác',
      'Conflicting limits across services',
    ),
    SOFT_LIMIT: t('Vượt ngưỡng khuyến nghị', 'Above recommended limit'),
    INACTIVE: t('Dịch vụ chưa bật', 'Inactive service'),
    OVERRIDE: t(
      'Có mặc định dịch vụ. Khi ngừng quy tắc riêng sẽ dùng lại mặc định.',
      'Retiring this override restores the service default.',
    ),
  }
  function edit(change: Partial<Policy>) {
    set({ ...policy, ...change })
    show(undefined)
    finish(undefined)
    fail(false)
  }
  const bad =
    invalid(policy.count, video ? 5 : 50) ||
    (video && (!policy.seconds || invalid(policy.seconds, 300))) ||
    (policy.mode === 'CONDITIONAL' && (!field || condition?.value === ''))
  function describe(p?: Policy) {
    const fmt = (r: Range) => [r.min, r.standard, r.max].join(' / ')
    if (!p) return t('Chưa có', 'None')
    return [
      modes[p.mode],
      p.library === 'ADD_ON_ALLOWED' && t('Cho phép thêm', 'Allow add-on'),
      p.library === 'REVIEW_REQUIRED' &&
        t('Thêm và yêu cầu xem xét', 'Request review'),
      p.library === 'INTERNAL_ONLY' && t('Chỉ nội bộ', 'Internal only'),
      p.allowException &&
        t('Cho phép yêu cầu ngoại lệ', 'Exception requests allowed'),
      p.condition &&
        [p.condition.field, p.condition.op, String(p.condition.value)].join(
          ' ',
        ),
      fmt(p.count) + (video ? ' video' : t(' ảnh', ' photos')),
      p.seconds && fmt(p.seconds) + ' s',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  async function submit(state: State, token?: string) {
    if (!view || busy) return
    wait(true)
    fail(false)
    finish(undefined)
    const body = {
      key: { profileId, code, revision, typeCode: general ? null : typeCode },
      version: view.version,
      state,
      policy: state === 'RETIRED' ? null : policy,
      previewToken: token,
    }
    try {
      if (token) {
        const saved = await apiRequest<View>(url, { method: 'PUT', body })
        load(saved)
        show(undefined)
        finish(state)
      } else
        show({
          ...(await apiRequest<Impact>(url + '/preview', {
            method: 'POST',
            body,
          })),
          state,
        })
    } catch {
      show(undefined)
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <fieldset disabled={busy}>
      <p>
        {t('Đang áp dụng', 'Current')} · {describe(current?.policy)}
      </p>
      {view.history[0]?.state === 'DRAFT' && (
        <small>{t('Đang sửa bản nháp', 'Editing draft')}</small>
      )}
      <label>
        {t('Mức áp dụng', 'Requirement')}
        <select
          value={policy.mode}
          onChange={(e) => {
            const mode = e.target.value as Mode
            edit({
              mode,
              library: 'SERVICE_ONLY',
              allowException: false,
              condition:
                mode === 'CONDITIONAL' ? initial(view.fields[0]) : null,
            })
          }}
        >
          {Object.entries(modes).map(([key, text]) => (
            <option
              key={key}
              value={key}
              disabled={key === 'CONDITIONAL' && !view.fields.length}
            >
              {text}
            </option>
          ))}
        </select>
      </label>
      {policy.mode === 'OPTIONAL' && (
        <label>
          {t('Thư viện công việc', 'Task library')}
          <select
            value={policy.library ?? 'SERVICE_ONLY'}
            onChange={(e) =>
              edit({ library: e.target.value as Policy['library'] })
            }
          >
            <option value="SERVICE_ONLY">
              {t('Chỉ trong dịch vụ', 'Service only')}
            </option>
            <option value="ADD_ON_ALLOWED">
              {t('Cho phép thêm', 'Allow add-on')}
            </option>
            <option value="REVIEW_REQUIRED">
              {t('Thêm và yêu cầu xem xét', 'Request review')}
            </option>
            <option value="INTERNAL_ONLY">
              {t('Chỉ nội bộ', 'Internal only')}
            </option>
          </select>
        </label>
      )}
      {(policy.mode === 'REQUIRED' || policy.mode === 'CONDITIONAL') && (
        <label>
          <input
            type="checkbox"
            checked={policy.allowException ?? false}
            onChange={(e) => edit({ allowException: e.target.checked })}
          />
          {t('Cho phép khách yêu cầu ngoại lệ', 'Allow exception requests')}
        </label>
      )}
      {condition && (
        <div className="od-check-legend">
          <label>
            {t('Trường', 'Field')}
            <select
              value={condition.field}
              onChange={(e) =>
                edit({
                  condition: initial(
                    view.fields.find((f) => f.code === e.target.value)!,
                  ),
                })
              }
            >
              {view.fields.map((f) => (
                <option key={f.code} value={f.code}>
                  {t(f.nameVi, f.nameEn)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('So sánh', 'Operator')}
            <select
              value={condition.op}
              onChange={(e) =>
                edit({
                  condition: {
                    ...condition,
                    op: e.target.value as Condition['op'],
                  },
                })
              }
            >
              <option value="EQ">=</option>
              {numeric && (
                <>
                  <option value="GTE">≥</option>
                  <option value="LTE">≤</option>
                </>
              )}
            </select>
          </label>
          <label>
            {t('Giá trị', 'Value')}
            {numeric ? (
              <input
                type="number"
                value={String(condition.value)}
                onChange={(e) =>
                  edit({
                    condition: {
                      ...condition,
                      value:
                        e.target.value === '' ? '' : Number(e.target.value),
                    },
                  })
                }
              />
            ) : (
              <select
                value={String(condition.value)}
                onChange={(e) =>
                  edit({
                    condition: {
                      ...condition,
                      value:
                        field?.kind === 'BOOLEAN'
                          ? e.target.value === 'true'
                          : e.target.value,
                    },
                  })
                }
              >
                {field?.kind === 'BOOLEAN' ? (
                  <>
                    <option value="true">{t('Có', 'Yes')}</option>
                    <option value="false">{t('Không', 'No')}</option>
                  </>
                ) : (
                  field?.options.map((o) => (
                    <option key={o.code} value={o.code}>
                      {t(o.nameVi, o.nameEn)}
                    </option>
                  ))
                )}
              </select>
            )}
          </label>
          <small>
            {t(
              'Đúng → bắt buộc · Sai → không áp dụng · Thiếu dữ liệu → tư vấn',
              'True → required · False → excluded · Unknown → consult',
            )}
          </small>
        </div>
      )}
      {(['count', 'seconds'] as const).map((key) => {
        const r = policy[key]
        if (!r) return null
        return (
          <div key={key}>
            <p>
              {key === 'seconds'
                ? t('Giây mỗi video', 'Seconds per video')
                : video
                  ? t('Số video', 'Videos')
                  : t('Số ảnh', 'Photos')}
            </p>
            <div className="od-check-legend">
              {(['min', 'standard', 'max'] as const).map((k, i) => (
                <label key={k}>
                  {
                    [
                      t('Tối thiểu', 'Minimum'),
                      t('Mặc định', 'Default'),
                      t('Tối đa', 'Maximum'),
                    ][i]
                  }
                  <input
                    type="number"
                    min={1}
                    max={key === 'seconds' ? 300 : video ? 5 : 50}
                    value={r[k] || ''}
                    onChange={(e) =>
                      edit({ [key]: { ...r, [k]: Number(e.target.value) } })
                    }
                  />
                </label>
              ))}
            </div>
          </div>
        )
      })}
      {bad && (
        <p role="alert">
          {t(
            'Kiểm tra điều kiện và giới hạn. Cần tối thiểu ≤ mặc định ≤ tối đa.',
            'Check condition and bounds. Minimum ≤ default ≤ maximum.',
          )}
        </p>
      )}
      <div className="od-check-legend">
        {(['DRAFT', 'PUBLISHED', 'RETIRED'] as const).map((s) => (
          <Button
            key={s}
            disabled={
              s === 'RETIRED'
                ? !view.published
                : !!bad || (s === 'PUBLISHED' && deferred)
            }
            onClick={() => void submit(s)}
          >
            {actions[s]}…
          </Button>
        ))}
      </div>
      {preview && (
        <section>
          <strong>
            {t('Xem trước', 'Preview')} · {actions[preview.state]}
          </strong>
          <p>
            {describe(current?.policy)} →{' '}
            {describe(
              preview.state === 'RETIRED'
                ? view.fallback?.policy
                : preview.next,
            )}
          </p>
          <p>
            {t('Phạm vi', 'Scope')} · {preview.affectedTypes.join(', ') || '—'}
          </p>
          {preview.warnings.map((w) => {
            const [k, id] = w.split(':')
            return (
              <p key={w} className="od-rule-warning">
                {warnings[k] ?? k} {id}
              </p>
            )
          })}
          <Button
            type="primary"
            onClick={() => void submit(preview.state, preview.previewToken)}
          >
            {t('Xác nhận', 'Confirm')} · {actions[preview.state]}
          </Button>
        </section>
      )}
      {error && (
        <p role="alert">
          {t(
            'Không thể áp dụng. Kiểm tra dữ liệu hoặc mở lại cấu hình để tải phiên bản mới.',
            'Check inputs or reopen settings to load the latest version.',
          )}
        </p>
      )}
      {done && (
        <p role="status">
          {actions[done]} · {t('Thành công', 'Success')}
        </p>
      )}
      {!!view.history.length && (
        <details>
          <summary>{t('Lịch sử gần đây', 'Recent history')}</summary>
          {view.history.map((h) => (
            <p key={h.id}>
              #{h.id} · {actions[h.state]} · {h.actorId} ·{' '}
              {new Date(h.changedAt).toLocaleString(lang)} ·{' '}
              {describe(h.policy)}
            </p>
          ))}
        </details>
      )}
    </fieldset>
  )
}

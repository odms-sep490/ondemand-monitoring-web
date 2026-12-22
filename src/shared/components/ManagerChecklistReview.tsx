import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  Modal,
  Select,
  Space,
  Tag,
} from 'antd'
import { apiRequest } from '../api/httpClient'
import { ChecklistReadiness } from './ChecklistReadiness'
import {
  ChecklistSuggestion,
  type GuidanceOutput as Output,
} from './ChecklistSuggestion'
import { useLanguage } from '../i18n'
import { loadChecklistFeatures } from '../../features/customer/pages/CreateOrder/objectChecklists/contract'

type Plan = { kind: string; link?: string; outputs: Output[] }
type Decision = {
  stage: string
  reason: string
  internalNote: string
  responseFields: string[]
  plan?: Plan
  members: string[]
  guidanceVersion: number
  guidanceConfirmedVersion?: number
}
type Source = {
  serviceName?: string
  code: string
  notes?: string
  exceptionReason?: string
  splitReason?: string
  intent?: string
}
type Target = {
  key: string
  objectId?: string
  objectName?: string
  title: string
  risk: string
  decision?: Decision
  original: Partial<Source> & {
    sources?: Source[]
    description?: string
    reason?: string
    expectedResult?: string
    images?: number
    videos?: number
    points?: string[]
    focusArea?: string
    adviceFields?: string[]
  }
}
type Review = {
  trial?: boolean
  version: number
  editable: boolean
  targets: Target[]
  options: { objectId: string; link: string; label: string }[]
}
type Change = {
  keys: string[]
  action: string
  plan?: Plan
  reason?: string
  internalNote?: string
  responseFields?: string[]
}
const pending = (t: Target) =>
  !t.decision ||
  ['DRAFT', 'PROPOSED', 'NEEDS_INFO', 'REOPENED'].includes(t.decision.stage)
const standard = (t: Target) => !t.decision && t.risk === 'STANDARD'
const blank = (): Output => ({
  guidance: {
    description: '',
    executionSteps: [],
    inputRequirements: [],
    expectedOutputs: [],
  },
  criteria: '',
  aiCriteria: '',
})

function useLabels() {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const labels: Record<string, string> = {
    STANDARD: tr('Tiêu chuẩn', 'Standard'),
    SERVICE_REVIEW: tr('Dịch vụ cần xem xét', 'Service review'),
    EXCEPTION: tr('Ngoại lệ', 'Exception'),
    CUSTOMIZED: tr('Tùy chỉnh', 'Customized'),
    POI: tr('Điểm kiểm tra', 'Inspection point'),
    ADVICE: tr('Cần tư vấn', 'Advice requested'),
    CUSTOM: tr('Tự tạo', 'Custom'),
    ACCEPT: tr('Chấp nhận', 'Accept'),
    DRAFT: tr('Lưu nháp', 'Save draft'),
    PROPOSE: tr('Lưu đề xuất', 'Save proposal'),
    CONFIRM: tr('Xác nhận hướng dẫn', 'Confirm guidance'),
    ADVISE: tr('Trả lời tư vấn', 'Provide advice'),
    REQUEST_INFO: tr('Yêu cầu bổ sung', 'Request information'),
    REJECT: tr('Từ chối mục này', 'Reject item'),
    NORMALIZE: tr('Chuẩn hóa', 'Normalize'),
    SPLIT: tr('Tách', 'Split'),
    MERGE: tr('Gộp', 'Merge'),
    LINK: tr('Liên kết thư viện', 'Link library'),
    CHANGE_SERVICE: tr('Đổi dịch vụ', 'Change service'),
    REPLACE: tr('Thay thế', 'Replace'),
    GOAL: tr('Mục tiêu', 'Goal'),
    LOCATION: tr('Vị trí', 'Location'),
    EVIDENCE: tr('Bằng chứng', 'Evidence'),
    SERVICE: tr('Dịch vụ', 'Service'),
    REFERENCE: tr('Ảnh tham khảo', 'Reference'),
    SCOPE: tr('Phạm vi', 'Scope'),
    ACCEPTED: tr('Đã chấp nhận', 'Accepted'),
    PROPOSED: tr('Chờ xác nhận', 'Proposed'),
    CONFIRMED: tr('Đã xác nhận hướng dẫn', 'Guidance confirmed'),
    NEEDS_INFO: tr('Cần bổ sung', 'Needs information'),
    REJECTED: tr('Đã từ chối', 'Rejected'),
    ADVISED: tr('Đã tư vấn', 'Advised'),
    REOPENED: tr('Đã mở lại', 'Reopened'),
    IMAGES: tr('Số ảnh', 'Photo count'),
    VIDEOS: tr('Số video', 'Video count'),
    SECONDS: tr('Thời lượng', 'Duration'),
    MEDIA: tr('Loại dữ liệu', 'Media type'),
    CRITERIA: tr('Tiêu chí', 'Criteria'),
    ANGLE: tr('Góc chụp', 'Angle'),
    RESULT: tr('Kết quả', 'Result'),
  }
  return {
    tr,
    labels,
    options: (keys: string[]) =>
      keys.map((value) => ({ value, label: labels[value] })),
  }
}

export function ManagerChecklistReview({
  order,
  scope,
}: {
  order: string
  scope: string
}) {
  const { tr, labels } = useLabels()
  const [review, set] = useState<Review>()
  const [aiEnabled, enableAi] = useState(false)
  const [selected, select] = useState<string[]>([])
  const [only, filter] = useState(true)
  const [target, open] = useState<Target>()
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(false)
  const [retry, reload] = useState(0)
  const url =
    '/api/orders/' +
    encodeURIComponent(order) +
    '/scope-revisions/' +
    encodeURIComponent(scope) +
    '/checklist-review'
  useEffect(() => {
    const ctrl = new AbortController()
    void loadChecklistFeatures()
      .then(async (flags) => {
        if (!flags.review || ctrl.signal.aborted) return
        enableAi(flags.ai === true)
        const data = await apiRequest<Review>(url, { signal: ctrl.signal })
        if (!ctrl.signal.aborted) set(data)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [url, retry])
  const error = failed && (
    <Alert
      type="error"
      message={tr(
        'Không thể xử lý. Kiểm tra nội dung hoặc tải lại phiên bản mới.',
        'Check your input or reload the latest version.',
      )}
      action={
        <Button
          disabled={busy}
          onClick={() => {
            fail(false)
            open(undefined)
            select([])
            set(undefined)
            reload(retry + 1)
          }}
        >
          {tr('Tải lại', 'Reload')}
        </Button>
      }
    />
  )
  if (!review?.targets.length) return error || null
  async function save(change: Change) {
    if (!review?.editable || busy) return
    wait(true)
    fail(false)
    try {
      const next = await apiRequest<Review>(url, {
        method: 'POST',
        body: {
          operationId: crypto.randomUUID(),
          version: review.version,
          ...change,
        },
      })
      set(next)
      select([])
      open(undefined)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const tasks = review.targets.filter(pending)
  return (
    <Card
      size="small"
      title={tr('Xem xét checklist', 'Checklist review')}
      extra={
        <Tag>
          {tasks.length}/{review.targets.length} {tr('cần xử lý', 'pending')}
        </Tag>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        {!target && error}
        {review.trial === true && order.startsWith('sandbox-') && (
          <ChecklistReadiness
            key={review.version}
            url={url + '/readiness'}
            version={review.version}
            editable={review.editable}
            targets={review.targets}
            inspect={open}
          />
        )}
        <div id="review" />
        <Space wrap>
          <Checkbox checked={only} onChange={(e) => filter(e.target.checked)}>
            {tr('Chỉ hiện mục cần xử lý', 'Pending only')}
          </Checkbox>
          {review.editable && (
            <Button
              loading={busy}
              disabled={!selected.length}
              onClick={() => void save({ action: 'ACCEPT', keys: selected })}
            >
              {tr('Xác nhận nhóm tiêu chuẩn', 'Accept standard items')} (
              {selected.length})
            </Button>
          )}
        </Space>
        {(only ? tasks : review.targets).map((t) => (
          <Card key={t.key} size="small">
            <Space wrap>
              {review.editable && standard(t) && (
                <Checkbox
                  aria-label={t.title}
                  disabled={
                    busy || (selected.length >= 50 && !selected.includes(t.key))
                  }
                  checked={selected.includes(t.key)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, t.key]
                        : selected.filter((k) => k !== t.key),
                    )
                  }
                />
              )}
              <strong>
                {t.objectName || tr('Toàn đơn', 'Order')} ·{' '}
                {t.title || labels[t.risk]}
              </strong>
              <Tag color={t.risk === 'STANDARD' ? 'blue' : 'orange'}>
                {labels[t.risk]}
              </Tag>
              {t.decision && (
                <Tag>
                  {t.decision.stage === 'DRAFT'
                    ? tr('Bản nháp', 'Draft')
                    : labels[t.decision.stage]}
                </Tag>
              )}
              <Button type="link" disabled={busy} onClick={() => open(t)}>
                {tr('Xem chi tiết', 'Details')}
              </Button>
            </Space>
          </Card>
        ))}
      </Space>
      {target && (
        <Editor
          key={target.key}
          suggestionUrl={
            aiEnabled && review.editable ? url + '/suggestions' : undefined
          }
          review={review}
          item={target}
          busy={busy}
          save={save}
          close={() => open(undefined)}
          error={error}
        />
      )}
    </Card>
  )
}
function Editor({
  suggestionUrl,
  review,
  item,
  busy,
  save,
  close,
  error,
}: {
  review: Review
  suggestionUrl?: string
  item: Target
  busy: boolean
  save: (change: Change) => void
  close: () => void
  error: React.ReactNode
}) {
  const { tr, labels, options } = useLabels()
  const d = item.decision
  const o = item.original
  const locked = (d?.members.length ?? 0) > 1
  const [reason, explain] = useState(d?.reason ?? '')
  const [note, annotate] = useState(d?.internalNote ?? '')
  const [fields, ask] = useState(d?.responseFields ?? [])
  const [kind, choose] = useState(d?.plan?.kind ?? 'NORMALIZE')
  const [link, connect] = useState(d?.plan?.link)
  const [outputs, edit] = useState(d?.plan?.outputs ?? [blank()])
  const [members, join] = useState(
    d?.members.filter((k) => k !== item.key) ?? [],
  )
  const keys = kind === 'MERGE' ? [item.key, ...members] : [item.key]
  const candidates = review.targets.filter(
    (t) =>
      t.objectId === item.objectId &&
      item.objectId &&
      t.key !== item.key &&
      (!t.decision ||
        t.decision.stage === 'REOPENED' ||
        members.includes(t.key)),
  )
  const needsLink = ['LINK', 'CHANGE_SERVICE'].includes(kind)
  const active = kind === 'SPLIT' ? outputs : outputs.slice(0, 1)
  const invalid = (kind === 'MERGE' && !members.length) || (needsLink && !link)
  const send = (action: string) =>
    save({
      action,
      keys: ['DRAFT', 'PROPOSE'].includes(action) ? keys : [item.key],
      reason,
      internalNote: note,
      responseFields: ['REQUEST_INFO', 'DRAFT', 'PROPOSE'].includes(action)
        ? fields
        : [],
      plan: ['DRAFT', 'PROPOSE'].includes(action)
        ? { kind, outputs: active, link: needsLink ? link : undefined }
        : undefined,
    })
  const guidanceLabels = {
    description: tr('Mô tả', 'Description'),
    executionSteps: tr('Các bước thực hiện', 'Steps'),
    inputRequirements: tr('Đầu vào', 'Inputs'),
    expectedOutputs: tr('Sản phẩm bàn giao', 'Outputs'),
  }
  return (
    <Modal
      open
      width={760}
      title={item.title || labels[item.risk]}
      onCancel={() => !busy && close()}
      footer={null}
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        <Card size="small" title={tr('Yêu cầu gốc', 'Original request')}>
          <strong>{item.objectName}</strong>
          {[
            o.description,
            o.reason,
            o.focusArea,
            o.expectedResult,
            o.notes,
            o.exceptionReason,
            ...(o.adviceFields ?? []).map((field) => labels[field] ?? field),
          ]
            .filter(Boolean)
            .join(' · ')}
          {o.images != null && (
            <div>
              {o.images} {tr('ảnh', 'photos')} · {o.videos ?? 0} video ·{' '}
              {o.points?.length ?? 0} POI
            </div>
          )}
          {o.sources?.map((s, i) => (
            <div key={i}>
              {[
                s.serviceName,
                s.code,
                s.notes,
                s.exceptionReason,
                s.splitReason,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          ))}
        </Card>
        {d && (
          <Card
            size="small"
            title={
              tr('Phương án đã lưu', 'Saved review') +
              ' · v' +
              d.guidanceVersion
            }
          >
            <p>{d.reason}</p>
            {d.plan && (
              <strong>
                {labels[d.plan.kind]} ·{' '}
                {d.plan.outputs
                  .map((x) => x.guidance.expectedOutputs.join(', '))
                  .join(' / ')}
              </strong>
            )}
            {d.stage === 'PROPOSED' && review.editable && (
              <div>
                <Button
                  loading={busy}
                  onClick={() => save({ action: 'CONFIRM', keys: d.members })}
                >
                  {labels.CONFIRM} v{d.guidanceVersion}
                </Button>
              </div>
            )}
          </Card>
        )}
        <fieldset
          disabled={!review.editable || busy}
          style={{ border: 0, padding: 0 }}
        >
          <Space direction="vertical" style={{ width: '100%' }}>
            <label>
              {tr('Lý do hoặc nội dung tư vấn', 'Reason or advice')}
              <Input.TextArea
                maxLength={2000}
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
            <label>
              {tr('Ghi chú nội bộ', 'Internal note')}
              <Input.TextArea
                maxLength={2000}
                value={note}
                onChange={(e) => annotate(e.target.value)}
              />
            </label>
            <strong>
              {tr('Trường cần khách hàng phản hồi', 'Customer feedback fields')}
            </strong>
            <Checkbox.Group
              disabled={!review.editable || busy}
              options={options([
                'GOAL',
                'LOCATION',
                'EVIDENCE',
                'SERVICE',
                'REFERENCE',
                'SCOPE',
              ])}
              value={fields}
              onChange={ask}
            />
            {locked && review.editable && (
              <Button
                disabled={!reason.trim() || busy}
                onClick={() =>
                  save({
                    action: 'REOPEN',
                    keys: d!.members,
                    reason,
                    internalNote: note,
                  })
                }
              >
                {tr(
                  'Mở lại từng mục trong nhóm',
                  'Reopen group as individual items',
                )}
              </Button>
            )}
            {!locked && review.editable && (
              <Space wrap>
                {!['CUSTOM', 'ADVICE'].includes(item.risk) && (
                  <Button
                    disabled={!standard(item) && !reason.trim()}
                    onClick={() => send('ACCEPT')}
                  >
                    {labels.ACCEPT}
                  </Button>
                )}
                {item.risk === 'ADVICE' && (
                  <Button
                    disabled={!reason.trim()}
                    onClick={() => send('ADVISE')}
                  >
                    {labels.ADVISE}
                  </Button>
                )}
                <Button
                  disabled={!fields.length || !reason.trim()}
                  onClick={() => send('REQUEST_INFO')}
                >
                  {labels.REQUEST_INFO}
                </Button>
                <Button
                  danger
                  disabled={!reason.trim()}
                  onClick={() => send('REJECT')}
                >
                  {labels.REJECT}
                </Button>
              </Space>
            )}
            <Select
              style={{ width: '100%' }}
              disabled={locked || busy || !review.editable}
              value={kind}
              options={options([
                'NORMALIZE',
                'SPLIT',
                ...(candidates.length ? ['MERGE'] : []),
                'LINK',
                'CHANGE_SERVICE',
                'REPLACE',
              ])}
              onChange={(v) => {
                choose(v)
                connect(undefined)
                if (v === 'SPLIT' && outputs.length === 1)
                  edit([...outputs, blank()])
                if (v !== 'NORMALIZE' && !fields.includes('SCOPE'))
                  ask([...fields, 'SCOPE'])
              }}
            />
            {needsLink && (
              <Select
                disabled={busy || !review.editable}
                style={{ width: '100%' }}
                value={link}
                options={review.options
                  .filter(
                    (x) =>
                      x.objectId === item.objectId &&
                      x.link.startsWith(kind + ':'),
                  )
                  .map((x) => ({ value: x.link, label: x.label }))}
                onChange={connect}
              />
            )}
            {kind === 'MERGE' && (
              <Checkbox.Group
                disabled={locked || busy || !review.editable}
                value={members}
                options={candidates.map((t) => ({
                  value: t.key,
                  label: t.title,
                }))}
                onChange={join}
              />
            )}
            {active.map((out, i) => {
              const update = (x: Output) =>
                edit(outputs.map((v, j) => (j === i ? x : v)))
              return (
                <Card
                  size="small"
                  key={i}
                  title={tr('Hướng dẫn', 'Guidance') + ' ' + (i + 1)}
                >
                  {suggestionUrl && (
                    <ChecklistSuggestion
                      key={JSON.stringify([
                        kind,
                        members,
                        link,
                        outputs.length,
                        i,
                      ])}
                      url={suggestionUrl}
                      version={review.version}
                      target={item.key}
                      number={i + 1}
                      current={out}
                      update={update}
                      disabled={busy}
                    />
                  )}
                  {(
                    Object.keys(
                      guidanceLabels,
                    ) as (keyof typeof guidanceLabels)[]
                  ).map((k) => (
                    <label key={k}>
                      {guidanceLabels[k]}
                      <Input.TextArea
                        rows={2}
                        value={
                          k === 'description'
                            ? out.guidance.description
                            : out.guidance[k].join('\n')
                        }
                        onChange={(e) =>
                          update({
                            ...out,
                            guidance: {
                              ...out.guidance,
                              [k]:
                                k === 'description'
                                  ? e.target.value
                                  : e.target.value.split('\n'),
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                  <label>
                    {tr('Tiêu chí nghiệm thu', 'Acceptance criteria')}
                    <Input.TextArea
                      maxLength={2000}
                      value={out.criteria}
                      onChange={(e) =>
                        update({ ...out, criteria: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    {tr('Tiêu chí AI (nếu có)', 'AI criteria (optional)')}
                    <Input.TextArea
                      maxLength={2000}
                      value={out.aiCriteria}
                      onChange={(e) =>
                        update({ ...out, aiCriteria: e.target.value })
                      }
                    />
                  </label>
                  {active.length > 2 && (
                    <Button
                      onClick={() => edit(outputs.filter((_, j) => i !== j))}
                    >
                      {tr('Bỏ mục', 'Remove')}
                    </Button>
                  )}
                </Card>
              )
            })}
            {kind === 'SPLIT' && outputs.length < 10 && (
              <Button onClick={() => edit([...outputs, blank()])}>
                {tr('Thêm mục', 'Add item')}
              </Button>
            )}
            {review.editable && (
              <Space>
                <Button disabled={invalid} onClick={() => send('DRAFT')}>
                  {labels.DRAFT}
                </Button>
                <Button
                  type="primary"
                  disabled={
                    invalid ||
                    !reason.trim() ||
                    (kind !== 'NORMALIZE' && !fields.includes('SCOPE')) ||
                    active.some(
                      (x) =>
                        !x.criteria.trim() ||
                        [
                          x.guidance.executionSteps,
                          x.guidance.inputRequirements,
                          x.guidance.expectedOutputs,
                        ].some((lines) => !lines.some((l) => l.trim())),
                    )
                  }
                  onClick={() => send('PROPOSE')}
                >
                  {labels.PROPOSE}
                </Button>
              </Space>
            )}
          </Space>
        </fieldset>
        {error}
      </Space>
    </Modal>
  )
}

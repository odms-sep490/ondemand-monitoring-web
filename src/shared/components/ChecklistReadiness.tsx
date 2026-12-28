import { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  Input,
  Progress,
  Select,
  Space,
  Tag,
} from 'antd'
import { useLanguage } from '../i18n'
import { apiRequest } from '../api/httpClient'

type Target = {
  key: string
  title: string
  objectName?: string
  decision?: { reason: string }
}
type Simulation = {
  survey: string
  reason: string
  serviceClarified: boolean
  consent: string[]
}
type Report = {
  checks: { code: string; passed: boolean; targets: string[]; path: string }[]
  requests: Record<string, string[]>
  changes: string[]
  locked: string[]
  approvals: string[]
  waiverAllowed: boolean
  simulation: Simulation
  receipt?: string
  token?: string
  payload: {
    revision: number
    work: { key: string; members: string[]; output?: { criteria: string } }[]
  }
}
type Props<T extends Target> = {
  url: string
  version: number
  editable: boolean
  targets: T[]
  inspect: (target: T) => void
}
export function ChecklistReadiness<T extends Target>({
  url,
  version,
  editable,
  targets,
  inspect,
}: Props<T>) {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const names: Record<string, string> = {
    AREA: tr('Khu vực và đối tượng hợp lệ', 'Valid area and objects'),
    WORK: tr('Có công việc khả thi', 'Feasible work'),
    SERVICE: tr('Phạm vi dịch vụ rõ ràng', 'Service scope clarified'),
    REQUIRED: tr(
      'Đã xử lý mục bắt buộc và ngoại lệ',
      'Required items and exceptions reviewed',
    ),
    CUSTOM: tr('Đã xử lý yêu cầu riêng', 'Custom work reviewed'),
    DUPLICATES: tr('Không tính trùng công việc', 'No duplicate tasks'),
    MEDIA: tr(
      'Đủ loại và số lượng bằng chứng',
      'Evidence types and quantities',
    ),
    DURATION: tr('Đủ thời lượng video', 'Video duration'),
    POI: tr('Đủ điểm kiểm tra bắt buộc', 'Required inspection points'),
    CRITERIA: tr('Có tiêu chí nghiệm thu', 'Acceptance criteria'),
    GUIDANCE: tr(
      'Đã xác nhận đúng phiên bản hướng dẫn',
      'Current guidance confirmed',
    ),
    ADVICE: tr('Đã xử lý tư vấn', 'Advice addressed'),
    SUPPLEMENT: tr(
      'Đã xử lý bổ sung và phạm vi khóa',
      'Clarifications and locks resolved',
    ),
    SURVEY: tr('Đã khảo sát hoặc được miễn', 'Survey completed or waived'),
    CONSENT: tr(
      'Khách đã đồng ý thay đổi quan trọng',
      'Customer approval received',
    ),
    VERSION: tr(
      'Phiên bản hiện hành và danh mục hợp lệ',
      'Current revision and catalog',
    ),
    MANAGER: tr('Manager đã chốt thử', 'Trial confirmed by manager'),
    GOAL: tr('Mục tiêu', 'Goal'),
    LOCATION: tr('Vị trí', 'Location'),
    EVIDENCE: tr('Bằng chứng', 'Evidence'),
    REFERENCE: tr('Ảnh tham khảo', 'References'),
    SCOPE: tr('Phạm vi', 'Scope'),
    area: tr('Khu vực', 'Area'),
    objects: tr('Đối tượng', 'Objects'),
    serviceApplications: tr('Dịch vụ', 'Services'),
    pois: tr('Điểm kiểm tra', 'Inspection points'),
    checklistPhotos: tr('Ảnh tham khảo', 'References'),
  }
  const [data, set] = useState<Report>()
  const [draft, edit] = useState<Simulation>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    void apiRequest<Report>(url, {
      method: 'POST',
      body: { version },
      signal: ctrl.signal,
    })
      .then((next) => {
        if (!ctrl.signal.aborted) {
          set(next)
          edit(next.simulation)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [url, version, attempt])
  async function send(confirm?: string) {
    wait(true)
    fail(false)
    try {
      const next = await apiRequest<Report>(url, {
        method: 'POST',
        body: { version, simulation: draft, confirm },
      })
      set(next)
      edit(next.simulation)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  if (failed)
    return (
      <Alert
        type="warning"
        message={tr(
          'Không thể xác minh phiên bản. Tải lại đơn nếu checklist đã thay đổi.',
          'Could not verify version. Reload the order if the checklist changed.',
        )}
        action={
          <Button
            onClick={() => {
              fail(false)
              retry(attempt + 1)
            }}
          >
            {tr('Thử lại', 'Retry')}
          </Button>
        }
      />
    )
  if (!data || !draft) return <Card loading size="small" />
  const byKey = new Map(targets.map((t) => [t.key, t]))
  function label(key: string) {
    const target = byKey.get(key)
    return target
      ? [target.objectName, target.title].filter(Boolean).join(' · ')
      : (names[key] ?? key)
  }
  function link(key: string) {
    const target = byKey.get(key)
    return target ? (
      <Button
        key={key}
        type="link"
        size="small"
        onClick={() => inspect(target)}
      >
        {label(key)}
      </Button>
    ) : null
  }
  function change(key: string) {
    const [id, field] = key.split('/')
    return [label(id), names[field]].filter(Boolean).join(' · ')
  }
  const passed = data.checks.filter((c) => c.passed).length
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.simulation)
  const disabled = busy || !!data.receipt || !editable
  return (
    <Card
      id="trial"
      size="small"
      title={tr('Điều kiện báo giá', 'Quote readiness')}
      extra={
        <Tag color="purple">
          {tr('Giả lập', 'Simulation')} · v{data.payload.revision}
        </Tag>
      }
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        <Progress
          percent={Math.round((100 * passed) / data.checks.length)}
          format={() => passed + '/' + data.checks.length}
        />
        <Collapse
          size="small"
          items={[
            {
              key: 'checks',
              label: tr('Xem từng điều kiện', 'Review each check'),
              children: data.checks.map((c) => (
                <div key={c.code}>
                  <Tag color={c.passed ? 'green' : 'orange'}>
                    {c.passed ? tr('Đạt', 'Pass') : tr('Thiếu', 'Missing')}
                  </Tag>
                  {c.passed ? (
                    names[c.code]
                  ) : (
                    <a href={c.path}>{names[c.code]}</a>
                  )}
                  {c.targets.map(link)}
                </div>
              )),
            },
          ]}
        />
        <div id="supplements">
          {Object.entries(data.requests).map(([field, keys]) => (
            <div key={field}>
              <strong>
                {tr('Cần bổ sung', 'Clarification')} · {names[field]}
              </strong>
              {keys.map((k) => (
                <div key={k}>
                  {link(k)} {byKey.get(k)?.decision?.reason}
                </div>
              ))}
            </div>
          ))}
        </div>
        {!!data.changes.length && (
          <Alert
            type="info"
            message={tr('Khách đã thay đổi', 'Customer changes')}
            description={data.changes.map(change).join(', ')}
          />
        )}
        {!!data.locked.length && (
          <Alert
            type="warning"
            message={tr(
              'Thay đổi ngoài phần được mở. Cần Manager xem xét lại phạm vi.',
              'Changes outside the unlocked fields require scope review.',
            )}
            description={data.locked.map(change).join(', ')}
          />
        )}
        <strong>
          {tr('Giả lập khảo sát và phản hồi', 'Simulate survey and feedback')}
        </strong>
        <Select
          aria-label={tr('Khảo sát', 'Survey')}
          style={{ width: '100%' }}
          disabled={disabled}
          value={draft.survey}
          onChange={(survey) => edit({ ...draft, survey })}
          options={[
            { value: 'UNKNOWN', label: tr('Chưa xác minh', 'Unverified') },
            {
              value: 'VISITED',
              label: tr('Đã khảo sát hiện trường', 'Site visited'),
            },
            ...(data.waiverAllowed
              ? [
                  {
                    value: 'WAIVED',
                    label: tr('Miễn theo chính sách', 'Policy waiver'),
                  },
                ]
              : []),
          ]}
        />
        {draft.survey !== 'UNKNOWN' && (
          <Input.TextArea
            disabled={disabled}
            placeholder={tr(
              'Kết luận khảo sát hoặc lý do miễn',
              'Survey conclusion or waiver reason',
            )}
            maxLength={1000}
            value={draft.reason}
            onChange={(e) => edit({ ...draft, reason: e.target.value })}
          />
        )}
        <Checkbox
          disabled={disabled}
          checked={draft.serviceClarified}
          onChange={(e) =>
            edit({ ...draft, serviceClarified: e.target.checked })
          }
        >
          {tr('Đã làm rõ phạm vi dịch vụ', 'Service scope clarified')}
        </Checkbox>
        {data.approvals.map((k) => (
          <div key={k}>
            <Checkbox
              disabled={disabled}
              checked={draft.consent.includes(k)}
              onChange={(e) =>
                edit({
                  ...draft,
                  consent: e.target.checked
                    ? [...draft.consent, k]
                    : draft.consent.filter((x) => x !== k),
                })
              }
            >
              {tr('Khách đồng ý', 'Customer agrees')} · {label(k)}
            </Checkbox>{' '}
            {byKey.get(k)?.decision?.reason}
          </div>
        ))}
        <Collapse
          size="small"
          items={[
            {
              key: 'work',
              label:
                tr('Công việc dự kiến', 'Draft work') +
                ' (' +
                data.payload.work.length +
                ')',
              children: data.payload.work.map((w) => (
                <div key={w.key}>
                  {w.members.map(link)} {w.output?.criteria}
                </div>
              )),
            },
          ]}
        />
        {data.receipt ? (
          <Alert
            type="success"
            message={tr(
              'Đã lưu bản chốt thử. Chưa phát hành báo giá.',
              'Trial snapshot saved. No quote issued.',
            )}
          />
        ) : (
          <Space wrap>
            <Button disabled={disabled} onClick={() => void send()}>
              {tr('Kiểm tra lại', 'Recheck')}
            </Button>
            <Button
              type="primary"
              disabled={disabled || dirty || !data.token}
              onClick={() => void send(data.token)}
            >
              {tr('Chốt thử checklist', 'Confirm trial checklist')}
            </Button>
            {dirty &&
              tr(
                'Kiểm tra lại để cập nhật tiến độ.',
                'Recheck to refresh progress.',
              )}
          </Space>
        )}
      </Space>
    </Card>
  )
}

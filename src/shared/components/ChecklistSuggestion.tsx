import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Space, Tag } from 'antd'
import { useLanguage } from '../i18n'
import { apiRequest } from '../api/httpClient'

export type GuidanceOutput = {
  guidance: {
    description: string
    executionSteps: string[]
    inputRequirements: string[]
    expectedOutputs: string[]
  }
  criteria: string
  aiCriteria: string
}
type Props = {
  url: string
  target: string
  number: number
  version: number
  current: GuidanceOutput
  update: (output: GuidanceOutput) => void
  disabled: boolean
}
type Suggestion = { status: string; simulated: boolean; output: GuidanceOutput }
type Field = keyof GuidanceOutput['guidance'] | 'criteria' | 'aiCriteria'
function valid(x: GuidanceOutput) {
  const safe = (s: unknown) =>
    typeof s === 'string' &&
    s.trim().length > 0 &&
    !/[<>]|https?:|javascript:/i.test(s)
  return (
    safe(x?.guidance?.description) &&
    safe(x.criteria) &&
    (x.aiCriteria === '' || safe(x.aiCriteria)) &&
    [
      x.guidance.executionSteps,
      x.guidance.inputRequirements,
      x.guidance.expectedOutputs,
    ].every((a) => Array.isArray(a) && a.length > 0 && a.every(safe))
  )
}
function value(output: GuidanceOutput, field: Field) {
  if (field === 'criteria' || field === 'aiCriteria') return output[field]
  const v = output.guidance[field]
  return Array.isArray(v) ? v.join('\n') : v
}

export function ChecklistSuggestion({
  url,
  target,
  number,
  version,
  current,
  update,
  disabled,
}: Props) {
  const { lang } = useLanguage()
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [reply, set] = useState<Suggestion>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [url, target, number, version])
  const labels: Record<Field, string> = {
    description: tr('Mô tả', 'Description'),
    executionSteps: tr('Các bước thực hiện', 'Steps'),
    inputRequirements: tr('Đầu vào', 'Inputs'),
    expectedOutputs: tr('Sản phẩm bàn giao', 'Outputs'),
    criteria: tr('Tiêu chí nghiệm thu', 'Acceptance criteria'),
    aiCriteria: tr('Tiêu chí AI', 'AI criteria'),
  }
  async function request() {
    if (busy || disabled) return
    const controller = new AbortController()
    active.current = controller
    wait(true)
    fail(false)
    set(undefined)
    try {
      const data = await apiRequest<Suggestion>(url, {
        method: 'POST',
        body: { key: target, version, outputNumber: number },
        signal: controller.signal,
        timeoutMs: 15000,
      })
      if (controller.signal.aborted) return
      if (data.status === 'OK' && valid(data.output)) set(data)
      else fail(true)
    } catch {
      if (!controller.signal.aborted) fail(true)
    } finally {
      if (!controller.signal.aborted) wait(false)
    }
  }
  function apply(field: Field, output: GuidanceOutput) {
    if (field === 'criteria' || field === 'aiCriteria')
      update({ ...current, [field]: output[field] })
    else
      update({
        ...current,
        guidance: { ...current.guidance, [field]: output.guidance[field] },
      })
  }
  return (
    <Space direction="vertical" style={{ width: '100%', marginBottom: 12 }}>
      <Space wrap>
        <Button
          loading={busy}
          disabled={disabled}
          onClick={() => void request()}
        >
          {tr('Gợi ý chuẩn hóa bằng AI', 'Suggest guidance with AI')}
        </Button>
        {reply && (
          <Button type="text" onClick={() => set(undefined)}>
            {tr('Đóng gợi ý', 'Dismiss suggestions')}
          </Button>
        )}
      </Space>
      {failed && (
        <Alert
          type="warning"
          message={tr(
            'Chưa lấy được gợi ý hợp lệ. Bạn vẫn có thể nhập thủ công.',
            'No valid suggestion available. You can still edit manually.',
          )}
        />
      )}
      {reply && (
        <Card
          size="small"
          title={tr('So sánh hướng dẫn', 'Compare guidance')}
          extra={
            <Tag color="blue">
              {reply.simulated ? tr('Mô phỏng', 'Mock') : 'OpenRouter'}
            </Tag>
          }
        >
          <p>
            {tr(
              'Kiểm tra từng đề xuất trước khi áp dụng. Thay đổi chỉ được lưu khi bạn lưu phương án.',
              'Review each field before applying. Changes are saved only when you save the plan.',
            )}
          </p>
          {(Object.keys(labels) as Field[]).map((field) => {
            const proposed = value(reply.output, field)
            const original = value(current, field)
            if (!proposed) return null
            return (
              <div
                key={field}
                style={{
                  paddingBlock: 10,
                  borderTop: '1px solid #e7edf4',
                  overflowWrap: 'anywhere',
                }}
              >
                <strong>{labels[field]}</strong>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit,minmax(185px,1fr))',
                    gap: 12,
                    whiteSpace: 'pre-wrap',
                    marginBlock: 8,
                  }}
                >
                  <div>
                    <Tag>{tr('Hiện tại', 'Current')}</Tag>
                    {original || '—'}
                  </div>
                  <div>
                    <Tag color="blue">{tr('Đề xuất', 'Suggested')}</Tag>
                    {proposed}
                  </div>
                </div>
                <Button
                  size="small"
                  aria-label={tr('Áp dụng ', 'Apply ') + labels[field]}
                  disabled={disabled || original === proposed}
                  onClick={() => apply(field, reply.output)}
                >
                  {original === proposed
                    ? tr('Đã khớp', 'Matched')
                    : tr('Áp dụng', 'Apply')}
                </Button>
              </div>
            )
          })}
        </Card>
      )}
    </Space>
  )
}

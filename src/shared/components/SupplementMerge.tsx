import { useState } from 'react'
import { Alert, Button, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
type Diff = {
  field: string
  key: string
  label: string
  base: string
  manager: string
  customer: string
  conflict: boolean
}
type Resolution = {
  field: string
  decision: string
  reason: string
  custom?: string
}
export function SupplementMerge({
  path,
  scope,
  i,
  disabled,
  resolve,
}: {
  path: string
  scope: string
  i: number
  disabled: boolean
  resolve: (answer: Resolution) => void
}) {
  const t = (vi: string, en: string) => [vi, en][i]
  const [diffs, show] = useState<Diff[]>()
  const [error, fail] = useState(false)
  const [loading, wait] = useState(false)
  async function load() {
    wait(true)
    fail(false)
    try {
      show(await apiRequest<Diff[]>(path + '/responses?scope=' + scope))
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  return (
    <section>
      <Button loading={loading} disabled={disabled} onClick={() => void load()}>
        {t('Đối chiếu phản hồi đã duyệt', 'Compare accepted corrections')}
      </Button>
      {error && (
        <Alert
          type="warning"
          message={t('Không tải được phản hồi', 'Unable to load responses')}
        />
      )}
      {diffs?.length === 0 && (
        <p>
          {t('Không có phản hồi cần hợp nhất.', 'No corrections to merge.')}
        </p>
      )}
      {diffs?.map((d) => (
        <Correction
          key={d.field}
          diff={d}
          i={i}
          disabled={disabled}
          resolve={resolve}
        />
      ))}
    </section>
  )
}
function Correction({
  diff: d,
  i,
  disabled,
  resolve,
}: {
  diff: Diff
  i: number
  disabled: boolean
  resolve: (answer: Resolution) => void
}) {
  const [decision, pick] = useState('')
  const [reason, explain] = useState('')
  const [custom, edit] = useState('')
  const t = (vi: string, en: string) => [vi, en][i]
  return (
    <article
      style={{ border: '1px solid #cad8e9', padding: 14, borderRadius: 12 }}
    >
      <strong>{d.label}</strong>{' '}
      {d.conflict && <Tag color="orange">{t('Xung đột', 'Conflict')}</Tag>}
      <p>
        {t('Gốc', 'Original')} · {d.base}
      </p>
      <p>
        {t('Khách đề xuất', 'Customer')} · {d.customer}
      </p>
      <p>
        {t('Nháp Manager', 'Manager draft')} · {d.manager}
      </p>
      <select
        className="ant-input"
        value={decision}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">{t('Chọn cách xử lý', 'Select resolution')}</option>
        <option value="CUSTOMER">
          {t('Theo khách', 'Use customer value')}
        </option>
        <option value="MANAGER">{t('Giữ nháp', 'Keep draft')}</option>
        <option value="CUSTOM">{t('Nhập giá trị khác', 'Custom value')}</option>
      </select>
      {decision === 'CUSTOM' && (
        <textarea
          className="ant-input"
          value={custom}
          maxLength={1000}
          onChange={(e) => edit(e.target.value)}
        />
      )}
      <input
        className="ant-input"
        placeholder={t('Lý do', 'Reason')}
        value={reason}
        maxLength={500}
        onChange={(e) => explain(e.target.value)}
      />
      <Button
        disabled={
          disabled ||
          !decision ||
          !reason.trim() ||
          (decision === 'CUSTOM' && !custom.trim())
        }
        onClick={() =>
          resolve({
            field: d.field,
            decision,
            reason,
            custom: decision === 'CUSTOM' ? custom : undefined,
          })
        }
      >
        {t('Ghi vào nháp', 'Merge into draft')}
      </Button>
    </article>
  )
}

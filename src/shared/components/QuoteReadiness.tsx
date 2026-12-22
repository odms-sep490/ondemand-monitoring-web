import { useState } from 'react'
import { Alert, Button, Checkbox, Space, Input, Select, Popconfirm } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'

const labels: Record<string, string[]> = {
  ORDER_STATE: ['Giai đoạn xử lý', 'Processing stage'],
  OWNERSHIP: ['Người phụ trách', 'Owner'],
  CUSTOMER_INFORMATION: ['Thông tin liên hệ', 'Contact details'],
  AREA: ['Khu vực bay', 'Flight area'],
  OBJECT: ['Đối tượng giám sát', 'Monitoring objects'],
  SERVICE: ['Dịch vụ', 'Services'],
  WORK: ['Công việc hiệu lực', 'Active tasks'],
  REQUIRED: ['Checklist bắt buộc', 'Required checklist'],
  CUSTOM: ['Yêu cầu riêng', 'Custom requests'],
  DUPLICATES: ['Công việc trùng', 'Duplicate tasks'],
  MEDIA: ['Số lượng bằng chứng', 'Evidence count'],
  DURATION: ['Thời lượng video', 'Video duration'],
  POI: ['Điểm kiểm tra', 'Points of interest'],
  CRITERIA: ['Tiêu chí nghiệm thu', 'Acceptance criteria'],
  GUIDANCE: ['Hướng dẫn thực hiện', 'Instructions'],
  ADVICE: ['Tư vấn', 'Advice'],
  SURVEY: ['Kết quả khảo sát', 'Survey results'],
  FEASIBILITY: ['Khả năng thực hiện', 'Feasibility'],
  AUTHORIZATION: ['Căn cứ kiểm tra vùng bay', 'Flight area verification'],
  SCHEDULE: ['Thời gian dự kiến', 'Requested time'],
  SUPPLEMENT: ['Thông tin cần bổ sung', 'Outstanding information'],
  CONSENT: ['Xác nhận của khách hàng', 'Customer confirmation'],
  OPEN_ACTIONS: ['Phản hồi đang chờ', 'Pending responses'],
  VERSION: ['Phiên bản phạm vi', 'Scope version'],
  INTEGRITY: ['Tính toàn vẹn dữ liệu', 'Data integrity'],
  DELIVERABLE: ['Sản phẩm bàn giao', 'Deliverables'],
  PRICING_INPUT: ['Khối lượng cho báo giá', 'Quotation inputs'],
  MANAGER: ['Xác nhận của quản lý', 'Manager confirmation'],
}
type Result = {
  blocked: string[]
  work: number
  images: number
  videos: number
  seconds: number
  token: string | null
  receipt: string | null
  workflowVersion: number
  orderVersion: number
}
export function QuoteReadiness({
  id,
  refresh,
}: {
  id: string
  refresh: () => void
}) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const [state, setState] = useState<Result>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [checked, setChecked] = useState(false)
  const [operation, setOperation] = useState('')
  const [stage, setStage] = useState('SCOPE_PREPARATION')
  const [reason, setReason] = useState('')
  async function reopen() {
    if (!state || busy || !reason.trim()) return
    setBusy(true)
    try {
      await apiRequest(
        '/api/order-readiness/' + encodeURIComponent(id) + '/reopen',
        {
          method: 'POST',
          body: {
            operation: crypto.randomUUID(),
            orderVersion: state.orderVersion,
            workflowVersion: state.workflowVersion,
            stage,
            reason: reason.trim(),
          },
        },
      )
      setState(undefined)
      refresh()
    } catch {
      setError(true)
      setState(undefined)
    } finally {
      setBusy(false)
    }
  }
  async function load(save = false) {
    if (busy || (save && (!state?.token || !checked || state.blocked.length)))
      return
    setBusy(true)
    setError(false)
    setChecked(false)
    try {
      const data = await apiRequest<Result>(
        '/api/order-readiness/' + encodeURIComponent(id),
        save
          ? {
              method: 'POST',
              body: { operation, token: state?.token, confirmed: true },
            }
          : undefined,
      )
      setState(data)
      if (!save) setOperation(crypto.randomUUID())
      if (save) refresh()
    } catch {
      setState(undefined)
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Space direction="vertical">
      <Button loading={busy} onClick={() => void load()}>
        {vi ? 'Kiểm tra trước báo giá' : 'Check quotation readiness'}
      </Button>
      {error && (
        <Alert
          type="warning"
          message={
            vi
              ? 'Chưa thể xác minh phạm vi. Hãy tải lại đơn và kiểm tra.'
              : 'Reload the order and check the scope again.'
          }
        />
      )}
      {state && (
        <>
          <div>
            {vi
              ? `${state.work} công việc · ${state.images} ảnh · ${state.videos} video (${state.seconds} giây)`
              : `${state.work} tasks · ${state.images} photos · ${state.videos} videos (${state.seconds}s)`}
          </div>
          {state.blocked.length > 0 ? (
            <Alert
              type="warning"
              message={
                vi ? 'Cần xử lý trước khi báo giá' : 'Resolve before quoting'
              }
              description={
                <ul>
                  {state.blocked.map((code) => (
                    <li key={code}>{labels[code]?.[vi ? 0 : 1] ?? code}</li>
                  ))}
                </ul>
              }
            />
          ) : state.receipt ? (
            <Alert
              type="success"
              message={vi ? 'Đã chốt phạm vi' : 'Scope locked'}
              description={state.receipt}
            />
          ) : (
            state.token && (
              <>
                <Checkbox
                  checked={checked}
                  disabled={busy}
                  onChange={(e) => setChecked(e.target.checked)}
                >
                  {vi
                    ? 'Tôi đã đối chiếu phạm vi với xác nhận của khách hàng.'
                    : 'I checked this scope against customer confirmation.'}
                </Checkbox>
                <Button
                  type="primary"
                  disabled={!checked || busy}
                  onClick={() => void load(true)}
                >
                  {vi ? 'Chốt phạm vi để báo giá' : 'Lock scope for quotation'}
                </Button>
              </>
            )
          )}
          <details>
            <summary>{vi ? 'Mở lại để xem xét' : 'Reopen review'}</summary>
            <Space direction="vertical">
              <Select
                style={{ minWidth: 240 }}
                value={stage}
                onChange={setStage}
                options={[
                  {
                    value: 'SCOPE_PREPARATION',
                    label: vi ? 'Điều chỉnh phương án' : 'Revise proposal',
                  },
                  {
                    value: 'FEASIBILITY_REVIEW',
                    label: vi ? 'Kiểm tra lại khả thi' : 'Recheck feasibility',
                  },
                  {
                    value: 'SURVEY',
                    label: vi ? 'Khảo sát lại' : 'Repeat survey',
                  },
                ]}
              />
              <Input.TextArea
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={vi ? 'Lý do mở lại' : 'Reason for reopening'}
              />
              <Popconfirm
                title={
                  vi
                    ? 'Mở lại sẽ yêu cầu khách xác nhận lại phạm vi.'
                    : 'Reopening requires a new customer confirmation.'
                }
                onConfirm={reopen}
                disabled={!reason.trim() || busy}
                okText={vi ? 'Mở lại' : 'Reopen'}
                cancelText={vi ? 'Hủy' : 'Cancel'}
              >
                <Button disabled={!reason.trim() || busy}>
                  {vi ? 'Mở lại' : 'Reopen'}
                </Button>
              </Popconfirm>
            </Space>
          </details>
        </>
      )}
    </Space>
  )
}

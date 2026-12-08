import { Alert, Button, Card, Form, InputNumber } from 'antd'
import { useState } from 'react'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'

type Settings = { preflightPercent: number; postflightPercent: number }
const endpoint = '/api/admin/config/battery-check'

export function BatteryCheckSettings({ vi }: { vi: boolean }) {
  const query = useApiQuery((signal) => apiRequest<Settings>(endpoint, { signal }), [])
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<'saved' | 'error' | null>(null)

  async function save(values: Settings) {
    setSaving(true)
    setResult(null)
    try {
      await apiRequest<Settings>(endpoint, { method: 'PUT', body: values })
      setResult('saved')
      query.reload()
    } catch {
      setResult('error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="adm-battery" size="small" loading={query.loading && !query.data} title={vi ? 'Cấu hình ngưỡng pin' : 'Battery thresholds'}>
      {Boolean(query.error) && (
        <Alert type="error" message={vi ? 'Không tải được cấu hình pin.' : 'Could not load battery settings.'}
          action={<Button size="small" onClick={query.reload}>{vi ? 'Thử lại' : 'Retry'}</Button>} />
      )}
      {query.data && (
        <Form key={JSON.stringify(query.data)} layout="vertical" initialValues={query.data}
          onFinish={save} disabled={saving}>
          <div className="adm-battery-grid">
            <div className="adm-battery-field">
              <Form.Item
                name="preflightPercent"
                label={vi ? 'Trước khi bay' : 'Before takeoff'}
                extra={vi ? 'Pin phải cao hơn mức này mới được bay.' : 'Battery must be above this level to fly.'}
                rules={[{ required: true, type: 'integer', min: 0, max: 99 }]}
              >
                <InputNumber min={0} max={99} precision={0} suffix="%" />
              </Form.Item>
            </div>
            <div className="adm-battery-field">
              <Form.Item
                name="postflightPercent"
                label={vi ? 'Khi hạ cánh' : 'On landing'}
                extra={vi ? 'Mức pin tối thiểu còn lại. Nhập 0 để không kiểm tra.' : 'Minimum remaining battery. Enter 0 to skip this check.'}
                rules={[{ required: true, type: 'integer', min: 0, max: 100 }]}
              >
                <InputNumber min={0} max={100} precision={0} suffix="%" />
              </Form.Item>
            </div>
          </div>
          <div className="adm-battery-actions">
            <Button type="primary" htmlType="submit" loading={saving}>
              {vi ? 'Lưu cấu hình pin' : 'Save battery settings'}
            </Button>
          </div>
        </Form>
      )}
      {result === 'saved' && <Alert type="success" message={vi ? 'Đã lưu cấu hình pin.' : 'Battery settings saved.'} />}
      {result === 'error' && <Alert type="error" message={vi ? 'Không lưu được cấu hình pin.' : 'Could not save battery settings.'} />}
    </Card>
  )
}

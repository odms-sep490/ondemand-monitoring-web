import { useState } from 'react'
import { Alert, Button, Checkbox, Input, InputNumber, Modal, Space } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'

type Policy = { autoClosure: boolean; retention: boolean; graceDays: number }
type Preview = {
  current: Policy
  revision: number
  cleanupAvailable: boolean
  closureAvailable: boolean
  orders: number
  files: number
  token: string
}
const defaults = { autoClosure: false, retention: false, graceDays: 14 }

export function LifecyclePolicy() {
  const { lang } = useLanguage()
  const t = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  const [open, toggle] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [reason, note] = useState('')
  const [policy, set] = useState<Policy>(defaults)
  const [preview, show] = useState<Preview>()
  const [confirmed, confirm] = useState(false)
  const [approved, finish] = useState(false)
  const [review, reviewed] = useState(false)
  function edit(change: Partial<Policy>) {
    set({ ...policy, ...change })
    reviewed(false)
    confirm(false)
    finish(false)
  }
  async function load(mode: 'open' | 'preview' | 'approve') {
    wait(true)
    fail(false)
    confirm(false)
    reviewed(false)
    finish(false)
    if (mode === 'open') {
      toggle(true)
      show(undefined)
      note('')
    }
    try {
      const value = await apiRequest<Preview>(
        '/api/order-progress/lifecycle/' +
          (mode === 'approve' ? 'approve' : 'preview'),
        {
          method: 'POST',
          body:
            mode === 'approve'
              ? { policy, reason: reason.trim(), token: preview?.token }
              : mode === 'open'
                ? defaults
                : policy,
        },
      )
      show(value)
      if (mode === 'preview') reviewed(true)
      else set(value.current)
      if (mode === 'approve') {
        finish(true)
        note('')
      }
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  const title = t('Chính sách xử lý quá hạn', 'Expiry policy')
  return (
    <>
      <Button onClick={() => void load('open')}>{title}</Button>
      <Modal
        title={title}
        open={open}
        onCancel={() => toggle(false)}
        footer={null}
        closable={!busy}
        maskClosable={!busy}
        keyboard={!busy}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          {error && (
            <Alert
              type="error"
              message={t(
                'Không thể cập nhật. Hãy mở lại chính sách để kiểm tra phiên bản.',
                'Unable to update. Reopen the policy to check its version.',
              )}
            />
          )}
          {approved && (
            <Alert
              type="success"
              message={t(
                'Đã lưu chính sách. Chưa chạy tác vụ.',
                'Policy saved. No job has run.',
              )}
            />
          )}
          {preview && (
            <>
              <strong>
                {t('Phiên bản hiện hành', 'Current revision')} ·{' '}
                {preview.revision}
              </strong>
              <Checkbox
                disabled={
                  busy || (!preview.cleanupAvailable && !policy.retention)
                }
                checked={policy.retention}
                onChange={(e) => edit({ retention: e.target.checked })}
              >
                {t(
                  'Dọn lượt tải chưa hoàn tất đã hết hạn lúc 03:25 (giờ Việt Nam)',
                  'Remove incomplete expired uploads at 03:25 ICT',
                )}
              </Checkbox>
              <Checkbox
                disabled={
                  busy || (!preview.closureAvailable && !policy.autoClosure)
                }
                checked={policy.autoClosure}
                onChange={(e) => edit({ autoClosure: e.target.checked })}
              >
                {t(
                  'Tự động từ chối đơn khi khách không phản hồi đề xuất lúc 03:40 (giờ Việt Nam)',
                  'Automatically reject orders with unanswered proposals at 03:40 ICT',
                )}
              </Checkbox>
              <label>
                {t(
                  'Số ngày chờ sau khi khách đã đọc nhắc quá hạn và chính sách có hiệu lực',
                  'Days after the overdue reminder was read and policy activation',
                )}{' '}
                <InputNumber
                  disabled={busy || !policy.autoClosure}
                  min={7}
                  max={90}
                  precision={0}
                  value={policy.graceDays}
                  onChange={(value) => edit({ graceDays: value ?? 14 })}
                />
              </label>
              <Button loading={busy} onClick={() => void load('preview')}>
                {t('Xem trước tác động', 'Preview impact')}
              </Button>
              {review && (
                <>
                  <Alert
                    type="warning"
                    message={t(
                      'Số mục đủ điều kiện theo tuổi dữ liệu, tối đa một đợt',
                      'Age-qualified items, up to one batch',
                    )}
                    description={
                      t('Lượt tải', 'Uploads') +
                      ' · ' +
                      (policy.retention ? preview.files : 0) +
                      ' / 25 · ' +
                      t('Đơn', 'Orders') +
                      ' · ' +
                      (policy.autoClosure ? preview.orders : 0) +
                      ' / 20'
                    }
                  />
                  <Input.TextArea
                    value={reason}
                    placeholder={t('Lý do thay đổi', 'Reason for change')}
                    maxLength={500}
                    onChange={(e) => note(e.target.value)}
                  />
                  <Checkbox
                    checked={confirmed}
                    onChange={(e) => confirm(e.target.checked)}
                  >
                    {t(
                      'Tôi đã kiểm tra tác động và lịch chạy.',
                      'I reviewed the impact and schedule.',
                    )}
                  </Checkbox>
                  <Button
                    disabled={!confirmed || !reason.trim() || busy}
                    onClick={() => void load('approve')}
                  >
                    {t('Lưu chính sách', 'Save policy')}
                  </Button>
                </>
              )}
            </>
          )}
        </Space>
      </Modal>
    </>
  )
}

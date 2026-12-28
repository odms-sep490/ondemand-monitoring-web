import { useEffect, useState } from 'react'
import './PendingRevision.css'
import '../objects/objects.css'
import { EditOutlined, InfoCircleOutlined } from '@ant-design/icons'
import { Alert, Button, Modal } from 'antd'
import { orderCapabilities } from '../../../../../shared/api/orderWorkflowApi'
import { apiRequest } from '../../../../../shared/api/httpClient'
import { ChecklistWorkspace } from './ChecklistWorkspace'
import { forgetOrder } from '../objects/orderSession'
import type { Tr } from '../objects/draft'

export default function PendingRevision({
  code,
  order,
  version,
  tr,
}: {
  code: string
  order: string
  version: number
  tr: Tr
}) {
  const [enabled, enable] = useState(false)
  const [draft, set] = useState<string>()
  const [failed, fail] = useState(false)
  const [confirm, ask] = useState(false)
  const [locked, lock] = useState(false)
  const [busy, wait] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    void orderCapabilities(ctrl.signal)
      .then((c) => enable(c.submit))
      .catch(() => enable(false))
    return () => ctrl.abort()
  }, [])
  async function open() {
    wait(true)
    fail(false)
    try {
      const data = await apiRequest<{ id: string }>(
        '/api/orders/' +
          encodeURIComponent(order) +
          '/pending-revision?version=' +
          version,
        { method: 'POST', timeoutMs: 15000 },
      )
      set(data.id)
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  async function discardAndExit() {
    if (locked || cancelling) return
    const activeDraft = draft
    setCancelling(true)
    try {
      await apiRequest(
        '/api/orders/' +
          encodeURIComponent(order) +
          '/pending-revision?version=' +
          version,
        { method: 'DELETE', timeoutMs: 15000 },
      )
    } catch {
      // Even if the discard request fails transiently, reopening via POST resets to the submitted snapshot.
    } finally {
      if (activeDraft) forgetOrder(activeDraft)
      setCancelling(false)
      ask(false)
      set(undefined)
    }
  }
  if (!enabled) return null
  function cancel() {
    if (!locked && !cancelling) ask(true)
  }
  return (
    <>
      {failed && (
        <Alert
          type="warning"
          message={tr(
            'Không mở được bản sửa. Hãy tải lại để kiểm tra trạng thái đơn.',
            'Reload to check the current order status.',
          )}
        />
      )}
      <Button
        icon={<EditOutlined />}
        loading={busy}
        onClick={() => void open()}
      >
        {tr('Chỉnh sửa đơn', 'Edit order')}
      </Button>
      {draft && (
        <>
          <Modal
            open
            centered
            width={1160}
            className="pending-editor"
            footer={null}
            closable={false}
            maskClosable={false}
            keyboard={!locked && !cancelling && !confirm}
            onCancel={cancel}
            title={
              <div className="pending-head">
                <div>
                  <span>{tr('Chỉnh sửa đơn hàng', 'Edit order')}</span>
                  <small>{code}</small>
                </div>
                <Button disabled={locked || cancelling} onClick={cancel}>
                  {tr('Hủy chỉnh sửa', 'Cancel editing')}
                </Button>
              </div>
            }
          >
            <div className="od-wizard pending-content">
              <p className="pending-note">
                <InfoCircleOutlined />
                <span>
                  {tr(
                    'Đơn đã gửi vẫn giữ nguyên đến khi bạn gửi thay đổi. Vui lòng đính kèm lại giấy tờ cần thiết.',
                    'Your submitted order stays unchanged until you submit your edits. Reattach any required documents.',
                  )}
                </span>
              </p>
              <ChecklistWorkspace
                launch={{ id: draft }}
                tr={tr}
                exit={cancel}
                onEditorBusy={lock}
              />
            </div>
          </Modal>
          <Modal
            open={confirm}
            centered
            title={tr('Hủy chỉnh sửa?', 'Cancel editing?')}
            maskClosable={false}
            cancelText={tr('Tiếp tục chỉnh sửa', 'Keep editing')}
            okText={tr('Thoát chỉnh sửa', 'Leave editor')}
            cancelButtonProps={{ disabled: cancelling }}
            okButtonProps={{ disabled: locked, loading: cancelling }}
            onCancel={() => {
              if (!cancelling) ask(false)
            }}
            onOk={() => void discardAndExit()}
          >
            <p>
              {tr(
                'Đơn đã gửi sẽ giữ nguyên. Mọi thay đổi trong phiên chỉnh sửa này sẽ bị hủy bỏ.',
                'Your submitted order stays unchanged. All changes made in this edit session will be discarded.',
              )}
            </p>
          </Modal>
        </>
      )}
    </>
  )
}

import { apiRequest } from '../../../../../shared/api/httpClient'
import { ArrowLeftOutlined, CloseCircleOutlined } from '@ant-design/icons'
import { Button, Form, Input, Modal, message } from 'antd'
import { useState } from 'react'

import { WorkflowStepper } from '../../../components/common/WorkflowStepper'
import { getOrderStatusLabel } from '../../../../../shared/lib/statusTone'
import { orderStageToReviewStep } from '../../../components/common/workflowModel'
import { PageHeader } from '../../../components/common/PageHeader'
import { StatusTag } from '../../../components/common/StatusTag'
import { orderStatusTone } from '../../../../../shared/lib/statusTone'
import { formatOrderCode } from '../../../components/common/format'
import { managerHref } from '../../../routes'
import { orderReviewPageMessages } from '../OrderReviewPage.messages'
import { useI18n } from '../../../../../shared/i18n'
import { OrderDetailsDrawer } from '../../../components/common/OrderDetailsDrawer'
import { OrderIcon } from '../../../components/common/OrderIcon'
import type { OrderProgress } from '../../../components/common/workflowModel'
import type { OrderDetail } from '../../../types/orders'

function OrderStatusBadge({
  order,
  lang,
}: {
  order: OrderDetail
  lang: 'vi' | 'en'
}) {
  return (
    <StatusTag
      tone={
        order.status === 'PENDING' ? 'yellow' : orderStatusTone[order.status]
      }
    >
      {getOrderStatusLabel(order.status, lang)}
    </StatusTag>
  )
}

export function ReviewTop({
  showExecutionPlan,
  stepperProgress,
  order,
  viewStage,
  openStage,
  onCancelOrder,
  onHoursUpdated,
}: {
  showExecutionPlan: boolean
  stepperProgress: OrderProgress
  order: OrderDetail
  viewStage: 'intake' | 'criteria' | 'decision' | 'deposit' | 'planning' | null
  openStage: (
    stage: 'intake' | 'criteria' | 'decision' | 'deposit' | 'planning',
  ) => void
  onHoursUpdated?: () => void
  onCancelOrder?: (reason: string) => Promise<void>
}) {
  const { t, lang } = useI18n(orderReviewPageMessages)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const vi = lang === 'vi'
  const [hoursOpen, setHoursOpen] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [savingHours, setSavingHours] = useState(false)
  const [hoursError, setHoursError] = useState<string | null>(null)
  const hoursValid = Boolean(startTime && endTime && startTime < endTime)
  const datesValid = Boolean(dateFrom && dateTo && dateFrom <= dateTo)
  const hoursTitle = vi ? 'Dời lịch đơn hàng' : 'Reschedule order'

  async function saveHours() {
    if (!datesValid || !hoursValid || order.status !== 'APPROVED') return
    setSavingHours(true)
    setHoursError(null)
    try {
      await apiRequest('/api/orders/' + encodeURIComponent(order.id) + '/preferred-schedule', {
        method: 'PATCH',
        body: { dateFrom, dateTo, startTime, endTime },
      })
      setHoursOpen(false)
      onHoursUpdated?.()
      message.success(vi ? 'Đã cập nhật lịch đơn hàng.' : 'Order schedule updated.')
    } catch (error) {
      setHoursError(error instanceof Error ? error.message : vi ? 'Không cập nhật được lịch đơn hàng.' : 'Could not update the order schedule.')
    } finally {
      setSavingHours(false)
    }
  }

  const isTerminalStatus =
    order.status === 'CANCELLED' ||
    order.status === 'COMPLETED' ||
    order.status === 'REJECTED'
  const showCancelButton = Boolean(onCancelOrder)
  const canCancel = showCancelButton && !isTerminalStatus

  const submitCancellation = async () => {
    const reason = cancelReason.trim()
    if (!reason || !onCancelOrder) {
      setCancelError(t.cancelOrderReasonRequired)
      return
    }
    setCancelling(true)
    setCancelError(null)
    try {
      await onCancelOrder(reason)
      setCancelModalOpen(false)
      setCancelReason('')
      message.success(t.cancelOrderSuccess)
    } catch (error) {
      setCancelError(
        error instanceof Error ? error.message : t.cancelOrderFailed,
      )
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div className="odm-or-review-top">
      <PageHeader
        as={showExecutionPlan ? 'h2' : 'h1'}
        crumb={
          <a href={managerHref({ screen: 'orderQueue' })}>
            <ArrowLeftOutlined aria-hidden="true" /> {t.backToOrders}
          </a>
        }
        title={
          showExecutionPlan ? (
            <span className="mgr-title-row">
              <span className="odm-mono">{formatOrderCode(order.code)}</span>
              <OrderStatusBadge order={order} lang={lang} />
            </span>
          ) : (
            <span className="odm-or-hero-title">
              <span className="odm-or-hero-icon">
                <OrderIcon name="doc" size={26} />
              </span>
              <span>{t.orderManagementTitle}</span>
            </span>
          )
        }
        description={
          showExecutionPlan ? (
            `${t.pageTitle} · ${order.serviceName}`
          ) : (
            t.orderManagementSubtitle
          )
        }
        actions={
          <div className="odm-or-order-page-actions">
            {order.status === 'APPROVED' && onHoursUpdated && (
              <Button onClick={() => {
                const [start = '', end = ''] = order.preferredWindow?.match(/\d{2}:\d{2}/g) ?? []
                setDateFrom((order.preferredDateFrom ?? order.preferredDate).slice(0, 10))
                setDateTo((order.preferredDateTo ?? order.preferredDateFrom ?? order.preferredDate).slice(0, 10))
                setStartTime(start)
                setEndTime(end)
                setHoursError(null)
                setHoursOpen(true)
              }}>
                {vi ? 'Dời lịch' : 'Reschedule'}
              </Button>
            )}
            {showCancelButton ? (
              <Button
                danger
                disabled={!canCancel}
                icon={<CloseCircleOutlined aria-hidden="true" />}
                onClick={() => {
                  setCancelError(null)
                  setCancelReason('')
                  setCancelModalOpen(true)
                }}
              >
                {t.cancelOrder}
              </Button>
            ) : null}
            <OrderDetailsDrawer order={order} />
          </div>
        }
      >
        {!showExecutionPlan ? (
          <div className="odm-or-hero-meta">
            <OrderStatusBadge order={order} lang={lang} />
            <span className="odm-mono">{formatOrderCode(order.code)}</span>
          </div>
        ) : null}
      </PageHeader>
      <Modal
        open={hoursOpen}
        title={hoursTitle}
        okText={vi ? 'Lưu lịch' : 'Save schedule'}
        cancelText={vi ? 'Đóng' : 'Close'}
        confirmLoading={savingHours}
        okButtonProps={{ disabled: !datesValid || !hoursValid || order.status !== 'APPROVED' }}
        onOk={saveHours}
        onCancel={() => { if (!savingHours) setHoursOpen(false) }}
      >
        <Form layout="vertical">
          <Form.Item label={vi ? 'Ngày bắt đầu' : 'Start date'} htmlFor="order-start-date">
            <Input id="order-start-date" type="date" value={dateFrom} disabled={savingHours}
              onChange={(event) => setDateFrom(event.target.value)} />
          </Form.Item>
          <Form.Item label={vi ? 'Ngày kết thúc' : 'End date'} htmlFor="order-end-date">
            <Input id="order-end-date" type="date" min={dateFrom || undefined} value={dateTo} disabled={savingHours}
              onChange={(event) => setDateTo(event.target.value)} />
          </Form.Item>
          {dateFrom && dateTo && !datesValid && (
            <p role="alert" style={{ color: '#dc2626', margin: '0 0 12px', fontSize: 13 }}>
              {vi ? 'Ngày kết thúc phải từ ngày bắt đầu trở đi.' : 'End date must be on or after start date.'}
            </p>
          )}
          <Form.Item label={vi ? 'Giờ bắt đầu'  : 'Start time'} htmlFor="order-start-hour">
            <Input id="order-start-hour" type="time" value={startTime} disabled={savingHours}
              onChange={(event) => setStartTime(event.target.value)} />
          </Form.Item>
          <Form.Item label={vi ? 'Giờ kết thúc' : 'End time'} htmlFor="order-end-hour">
            <Input id="order-end-hour" type="time" value={endTime} disabled={savingHours}
              onChange={(event) => setEndTime(event.target.value)} />
          </Form.Item>
          {startTime && endTime && !hoursValid && (
            <p role="alert" style={{ color: '#dc2626', margin: '0 0 12px', fontSize: 13 }}>
              {vi ? 'Giờ kết thúc phải sau giờ bắt đầu.' : 'End time must be after start time.'}
            </p>
          )}
          {hoursError && (
            <p
              role="alert"
              style={{
                color: '#dc2626',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: 8,
                padding: '8px 12px',
                margin: '4px 0 8px',
                fontSize: 13,
              }}
            >
              {hoursError}
            </p>
          )}
        </Form>
      </Modal>
      <Modal
        open={cancelModalOpen}
        title={t.cancelOrderTitle}
        okText={t.confirmCancelOrder}
        cancelText={t.keepOrder}
        okButtonProps={{ danger: true, disabled: !cancelReason.trim() }}
        confirmLoading={cancelling}
        onCancel={() => {
          if (!cancelling) {
            setCancelModalOpen(false)
            setCancelReason('')
            setCancelError(null)
          }
        }}
        onOk={() => void submitCancellation()}
        destroyOnHidden
      >
        <p>{t.cancelOrderHint}</p>
        <Form.Item
          label={t.cancelOrderReasonLabel}
          required
          validateStatus={cancelError ? 'error' : undefined}
          help={cancelError}
        >
          <Input.TextArea
            id="order-cancel-reason"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value.slice(0, 1000))}
            placeholder={t.cancelOrderReasonPlaceholder}
            autoSize={{ minRows: 3, maxRows: 6 }}
            maxLength={1000}
            showCount
            aria-required="true"
          />
        </Form.Item>
      </Modal>
      <WorkflowStepper
        order={{
          progress: stepperProgress,
          viewing: viewStage,
          onSelect: openStage,
          selectable: (stage, state) =>
            state === 'done' &&
            (showExecutionPlan || orderStageToReviewStep(stage) !== null),
        }}
      />
    </div>
  )
}

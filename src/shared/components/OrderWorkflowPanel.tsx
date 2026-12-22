import { Alert, Button, Space, Tag } from 'antd'
import { useLanguage } from '../i18n'
import {
  workflowActions,
  workflowMessages,
  workflowStages,
  type OrderWorkflow,
  type WorkflowAction,
  type WorkflowError,
} from '../lib/orderWorkflow'

type Props = {
  workflow?: OrderWorkflow | null
  error?: WorkflowError
  onAction?: (action: WorkflowAction, workflow: OrderWorkflow) => void
}

export function OrderWorkflowPanel({ workflow, error, onAction }: Props) {
  const { lang } = useLanguage()
  const i = lang === 'vi' ? 0 : 1
  if (error)
    return (
      <Alert type="warning" showIcon message={workflowMessages[error][i]} />
    )
  if (!workflow) return null
  const {
    stage,
    responsibleRole,
    dueAt,
    primaryAction,
    availableActions,
    blockedReason,
  } = workflow
  const label = workflowStages[stage]?.[i]
  const action = primaryAction && workflowActions[primaryAction]?.[i]
  const canShow =
    label &&
    stage !== 'FINISHED' &&
    !blockedReason &&
    action &&
    Array.isArray(availableActions) &&
    availableActions.includes(primaryAction)
  const reason = blockedReason && workflowMessages[blockedReason]?.[i]
  return (
    <Space direction="vertical">
      <Space wrap>
        {label && <Tag color="blue">{label}</Tag>}
        {responsibleRole === 'MANAGER' && (i ? 'Manager' : 'Quản lý')}
        {responsibleRole === 'CUSTOMER' && (i ? 'Customer' : 'Khách hàng')}
        {dueAt && Number.isFinite(Date.parse(dueAt)) && (
          <time dateTime={dueAt}>
            {i ? 'Due ' : 'Hạn xử lý '}
            {new Date(dueAt).toLocaleString(i ? 'en-GB' : 'vi-VN')}
          </time>
        )}
      </Space>
      {canShow && primaryAction ? (
        <Button
          type="primary"
          disabled={!onAction}
          onClick={() => onAction?.(primaryAction, workflow)}
        >
          {action}
        </Button>
      ) : (
        <span role="status">{reason ?? workflowMessages.ACCESS_DENIED[i]}</span>
      )}
    </Space>
  )
}

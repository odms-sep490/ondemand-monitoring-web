import { orderV2Flag } from '../../config/env'
import { useEffect, useState } from 'react'
import { ApiError } from '../api/httpClient'
import { readOrderActions } from '../api/orderWorkflowApi'
import type { OrderWorkflow, WorkflowError } from '../lib/orderWorkflow'
import { OrderWorkflowPanel } from './OrderWorkflowPanel'
import { OrderWorkflowTimeline } from './OrderWorkflowTimeline'
import { WorkflowProgress } from './WorkflowProgress'

type Props = { id: string; detail: OrderWorkflow }
type Result = Props & { value?: OrderWorkflow | null; error?: WorkflowError }

export function OrderWorkflowAccess({
  id,
  detail,
  hideTimeline,
}: Props & { hideTimeline?: boolean }) {
  const [result, setResult] = useState<Result>()
  useEffect(() => {
    const controller = new AbortController()
    readOrderActions(id, detail, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setResult({ id, detail, value })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        const status = error instanceof ApiError ? error.status : undefined
        setResult({
          id,
          detail,
          error:
            status === 409
              ? 'CONCURRENT_UPDATE'
              : status === 401 || status === 403
                ? 'ACCESS_DENIED'
                : status === 404
                  ? 'RESOURCE_NOT_FOUND'
                  : 'ACTIONS_UNAVAILABLE',
        })
      })
    return () => controller.abort()
  }, [id, detail])
  if (result?.id !== id || result.detail !== detail) return null
  return (
    <>
      {result.value &&
        orderV2Flag(import.meta.env.VITE_ORDER_V2_PROGRESS_ENABLED) && (
          <WorkflowProgress
            key={id + '/' + result.value.workflowVersion}
            id={id}
            version={result.value.workflowVersion}
          />
        )}
      <OrderWorkflowPanel workflow={result.value} error={result.error} />
      {result.value && !hideTimeline && (
        <OrderWorkflowTimeline
          key={id + ':' + result.value.workflowVersion}
          order={id}
        />
      )}
    </>
  )
}

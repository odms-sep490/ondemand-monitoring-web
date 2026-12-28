import { orderV2Flag } from '../../config/env'
import { ApiError, apiRequest } from './httpClient'
import {
  workflowActions,
  workflowStages,
  type OrderWorkflow,
  type WorkflowAction,
} from '../lib/orderWorkflow'

type Capabilities = {
  contractVersion: 1
  workflowRead: boolean
  submit: boolean
}
const legacy: Capabilities = {
  contractVersion: 1,
  workflowRead: false,
  submit: false,
}

function options(signal?: AbortSignal) {
  const headers: Record<string, string> = {}
  const id = globalThis.crypto?.randomUUID?.()
  if (id) headers['X-Correlation-ID'] = id
  return { signal, headers }
}

export async function orderCapabilities(
  signal?: AbortSignal,
): Promise<Capabilities> {
  try {
    const data = await apiRequest<Capabilities>(
      '/api/orders/capabilities',
      options(signal),
    )
    if (data?.contractVersion !== 1 || data.workflowRead !== true) return legacy
    return {
      ...legacy,
      workflowRead: true,
      submit:
        orderV2Flag(import.meta.env.VITE_ORDER_V2_SUBMIT_ENABLED) &&
        data.submit === true,
    }
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 404 || error.status === 405)
    )
      return legacy
    throw error
  }
}

function knownAction(action: WorkflowAction) {
  return typeof action === 'string' && Object.hasOwn(workflowActions, action)
}

export async function readOrderActions(
  id: string,
  detail: OrderWorkflow,
  signal?: AbortSignal,
): Promise<OrderWorkflow | null> {
  if (!(await orderCapabilities(signal)).workflowRead || signal?.aborted)
    return null
  const path = '/api/orders/' + encodeURIComponent(id) + '/allowed-actions'
  const value = await apiRequest<OrderWorkflow>(path, options(signal))
  if (
    !value ||
    !Object.hasOwn(workflowStages, value.stage) ||
    !Array.isArray(value.availableActions) ||
    !value.availableActions.every(knownAction) ||
    (value.primaryAction != null &&
      !value.availableActions.includes(value.primaryAction)) ||
    !Number.isSafeInteger(value.workflowVersion) ||
    !Number.isSafeInteger(value.orderVersion)
  ) {
    throw new ApiError('Invalid workflow response', {
      method: 'GET',
      path,
      code: 'INVALID_REQUEST',
    })
  }
  if (
    value.workflowVersion !== detail.workflowVersion ||
    value.orderVersion !== detail.orderVersion ||
    value.stage !== detail.stage ||
    value.status !== detail.status
  ) {
    throw new ApiError('Order changed', {
      method: 'GET',
      path,
      status: 409,
      code: 'CONCURRENT_UPDATE',
    })
  }
  return value
}

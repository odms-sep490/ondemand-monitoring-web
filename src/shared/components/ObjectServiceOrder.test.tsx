import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { setLanguage } from '../i18n'
import { ObjectServiceOrder } from './ObjectServiceOrder'
import { matchesReview, orderServices } from '../lib/orderServices'
import {
  toOrderDetail,
  toOrderRow,
} from '../../features/customer/lib/orders/mapOrder'
import { ordersApi } from '../../features/manager/api/ordersApi'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'

const legacy = {
  id: 'old',
  customerId: 'c',
  serviceId: 'existing',
  serviceName: 'Existing',
}
const v3 = {
  id: 'o',
  orderCode: 'ORD-310',
  customerId: 'c',
  customerName: 'Demo',
  orderStatus: 'PENDING' as const,
  serviceId: null,
  serviceName: '',
  serviceModel: 'OBJECT_SERVICES' as const,
  scopeRevisionId: 'r',
  serviceSummary: {
    serviceModel: 'OBJECT_SERVICES' as const,
    objectCount: 3,
    distinctCatalogServiceCount: 1,
    serviceApplicationCount: 4,
    customRequestCount: 1,
    serviceNames: ['Roof', 'Garden'],
  },
}
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('filters managed orders by request, review state and reason', () => {
  const order = {
    ...v3,
    managerReview: {
      advice: true,
      outside: false,
      changed: true,
      actionRequired: true,
      resolved: false,
    },
    serviceSummary: { ...v3.serviceSummary, managerReviewCount: 3 },
  }
  for (const key of ['custom', 'open', 'advice', 'changed', 'actionRequired'])
    expect(matchesReview(order, key)).toBe(true)
  expect(matchesReview(order, 'outside')).toBe(false)
  expect(matchesReview({}, 'open')).toBe(false)
})
it('preserves the legacy service and accepts null only by explicit model', () => {
  expect(orderServices(legacy)).toBe(legacy)
  expect(toOrderDetail(legacy).scopeRevisionId).toBeUndefined()
  expect(toOrderRow(legacy).serviceName).toBe('Existing')
  expect(toOrderRow(v3).serviceName).toBe('Roof, Garden')
  expect(toOrderDetail(v3)).toMatchObject({
    serviceId: null,
    canEditChecklist: false,
    scopeRevisionId: 'r',
  })
})
it('maps one order once and only offers its submitted scope', async () => {
  setLanguage('vi')
  setHttpTransport(async (input) =>
    Response.json({
      success: true,
      data: String(input).includes('managed') ? [v3] : v3,
    }),
  )
  const rows = await ordersApi.getManaged()
  expect(rows).toHaveLength(1)
  expect(rows[0].serviceName).toBe('Roof, Garden')
  const detail = await ordersApi.getOrder('o')
  expect(detail.serviceSummary).toEqual(v3.serviceSummary)
  render(<ObjectServiceOrder order={detail} />)
  expect(screen.getByText('Roof')).toBeTruthy()
  expect(screen.getByText('Garden')).toBeTruthy()
  expect(screen.getByText(/chỉ xem/)).toBeTruthy()
  expect(screen.getByRole('button', { name: /Phạm vi đã gửi/ })).toBeTruthy()
})
it('preserves server workflow versions on both detail screens and ignores legacy metadata', async () => {
  const workflow = {
    stage: 'INITIAL_REVIEW' as const,
    status: 'UNDER_REVIEW' as const,
    orderVersion: 7,
    workflowVersion: 2,
    availableActions: [],
    blockedReason: 'WAITING_MANAGER' as const,
  }
  const data = { ...v3, orderStatus: workflow.status, workflow }
  setHttpTransport(async () => Response.json({ success: true, data }))
  expect(toOrderDetail(data).workflow).toEqual(workflow)
  expect((await ordersApi.getOrder('o')).workflow).toEqual(workflow)
  expect(toOrderDetail({ ...legacy, workflow }).workflow).toBeUndefined()
})

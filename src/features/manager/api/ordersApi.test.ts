import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  resetHttpTransport,
  setHttpTransport,
} from '../../../shared/api/httpClient'
import { resetMockDb } from '../../../mocks/db'
import { mockFetch } from '../../../mocks'
import { ordersApi } from './ordersApi'

describe('ordersApi (mock mode)', () => {
  afterEach(() => {
    resetHttpTransport()
    resetMockDb()
  })

  it('getQueue resolves the 6 PENDING rows', async () => {
    setHttpTransport(mockFetch)
    const rows = await ordersApi.getQueue()
    expect(rows).toHaveLength(6)
    expect(rows[0].id).toBe('ord-2609-0157')
  })

  it('getOrder resolves full detail', async () => {
    setHttpTransport(mockFetch)
    const detail = await ordersApi.getOrder('ord-2609-0157')
    expect(detail.customer.fullName).toBe('Lê Quốc Bảo')
    expect(detail.radiusM).toBe(600)
  })

  it('maps the backend order DTO to the existing review UI', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'order-real', customerId: 'customer-1', customerName: 'Khách hàng A',
      title: 'Chụp ảnh', serviceId: 'service-1', serviceName: 'Giám sát', description: 'Kiểm tra',
      address: 'Khu A', latitude: 10.6, longitude: 106.7, radiusM: 250,
      coverageArea: null, preferredDateFrom: '2026-09-24', preferredDateTo: '2026-09-24',
      preferredTimeId: 'morning', preferredTimeName: 'Buổi sáng',
      orderStatus: 'PENDING', rejectReason: null, reviewById: null, reviewByName: null, reviewAt: null,
      createdAt: '2026-09-24T08:00:00Z', updatedAt: '2026-09-24T08:00:00Z', deliverables: [],
    } }), { status: 200 }))
    const detail = await ordersApi.getOrder('order-real')
    expect(detail.customer.fullName).toBe('Khách hàng A')
    expect(detail.center).toEqual({ lat: 10.6, lon: 106.7 })
    expect(detail.radiusM).toBe(250)
    expect(detail.code).toBe('order-real')
  })

  it('formats backend deliverable requirements instead of exposing raw JSON', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'order-real', customerId: 'customer-1', customerName: 'Khách hàng A',
      title: 'Chụp ảnh', serviceId: 'service-1', serviceName: 'Giám sát', description: 'Kiểm tra',
      address: 'Khu A', latitude: 10.6, longitude: 106.7,
      coverageArea: null, preferredDateFrom: '2026-09-24', preferredDateTo: '2026-09-24',
      preferredTimeId: 'morning', preferredTimeName: 'Buổi sáng',
      orderStatus: 'PENDING', rejectReason: null, reviewById: null, reviewByName: null, reviewAt: null,
      createdAt: '2026-09-24T08:00:00Z', updatedAt: '2026-09-24T08:00:00Z',
      deliverables: [{
        id: 'del-1',
        deliverableTypeId: 'thermal',
        deliverableTypeName: 'Báo cáo Phân tích Nhiệt',
        defaultFormat: 'PDF',
        requirement: {
          radiusM: 100,
          quantity: 10,
          mediaType: 'IMAGE',
          resolution: '4K',
          estimatedAreaHa: 3.1,
        },
      }],
    } }), { status: 200 }))
    const detail = await ordersApi.getOrder('order-real')
    expect(detail.mediaRequirements?.[0].label).toBe(
      'Báo cáo Phân tích Nhiệt · IMAGE · 10 mục · 4K · 100 m · 3.1 ha',
    )
    expect(detail.radiusM).toBe(100)
    expect(detail.mediaRequirements?.[0].label).not.toContain('{')
  })

  it('maps orderCode (not id) as the displayed order code', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'order-uuid', orderCode: 'ORD-2610-0001', orderStatus: 'PENDING', customerName: 'A',
    } }), { status: 200 }))
    const detail = await ordersApi.getOrder('order-uuid')
    expect(detail.id).toBe('order-uuid')
    expect(detail.code).toBe('ORD-2610-0001')
  })

  it('approve resolves without throwing', async () => {
    setHttpTransport(mockFetch)
    await expect(ordersApi.approve('ord-2609-0157')).resolves.toMatchObject({
      id: 'ord-2609-0157',
      orderStatus: 'APPROVED',
    })
  })

  it('returns the approved order from the real approve endpoint', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'order-real', orderStatus: 'APPROVED',
    } }), { status: 200 }))
    await expect(ordersApi.approve('order-real')).resolves.toMatchObject({
      id: 'order-real',
      orderStatus: 'APPROVED',
    })
  })

  it('submitApproval REJECTED resolves without throwing', async () => {
    setHttpTransport(mockFetch)
    await expect(
      ordersApi.submitApproval('ord-2609-0157', {
        decision: 'REJECTED',
        reason: 'Vùng cấm bay',
      }),
    ).resolves.toBeUndefined()
  })

  it('getOrderForMission builds the brief from an APPROVED order and its orderCode', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'order-uuid',
      orderCode: 'ORD-2610-0007',
      orderStatus: 'APPROVED',
      customerName: 'Trần Thị Thu Hà',
      serviceName: 'Kiểm tra nhiệt',
      latitude: 10.6402,
      longitude: 106.74,
      radiusM: 300,
      address: 'KCN Hiệp Phước',
      preferredDateFrom: '2026-10-24',
      preferredTimeName: 'Sáng',
    } }), { status: 200 }))
    const brief = await ordersApi.getOrderForMission('order-uuid')
    expect(brief.code).toBe('ORD-2610-0007')
    expect(brief.customerFullName).toBe('Trần Thị Thu Hà')
    expect(brief.center).toEqual({ lat: 10.6402, lon: 106.74 })
  })

  it('getOrderForMission 409s for a PENDING order', async () => {
    setHttpTransport(mockFetch)
    await expect(
      ordersApi.getOrderForMission('ord-2609-0157'),
    ).rejects.toMatchObject({ status: 409 })
  })

  it('allows a completed order only in the rework creation context', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'completed-order', orderCode: 'ORD-DONE', orderStatus: 'COMPLETED',
      customerName: 'Customer', serviceName: 'Survey',
    } }), { status: 200 }))
    await expect(ordersApi.getOrderForMission('completed-order')).rejects.toMatchObject({ status: 409 })
    await expect(ordersApi.getOrderForMission('completed-order', undefined, 'REWORK'))
      .resolves.toMatchObject({ id: 'completed-order', code: 'ORD-DONE' })
  })
})

it.each(['IN_PROGRESS','COMPLETED'])('prefills Customer rework planning while Order is %s',async status=>{
 const get=vi.spyOn(ordersApi,'getOrder').mockResolvedValue({id:'order',status,customer:{fullName:'Customer'},checklistItems:[]} as never)
 try {expect((await ordersApi.getOrderForMission('order',undefined,'REWORK')).id).toBe('order')}finally{get.mockRestore()}
})

it('preserves commercial review decisions through the real Order DTO and Mission brief adapters', async () => {
  const rows = ['INCLUDED', 'ADDITIONAL', 'DUPLICATE', 'REJECTED'].map((reviewStatus, displayOrder) => ({
    id: `item-${displayOrder}`, content: `Request ${displayOrder}`, displayOrder,
    sourceType: 'CUSTOMER_CUSTOM', sourceChecklistId: null, reviewStatus,
    duplicateOfItemId: reviewStatus === 'DUPLICATE' ? 'item-0' : null,
    duplicateOfItemContent: reviewStatus === 'DUPLICATE' ? 'Request 0' : null,
  }))
  setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
    id: 'order', customerName: 'Customer', orderStatus: 'APPROVED', checklistItems: rows,
  } }), { status: 200 }))
  try {
    const detail = await ordersApi.getOrder('order')
    const brief = await ordersApi.getOrderForMission('order')
    expect(detail.checklistItems?.map(item => item.reviewStatus)).toEqual(['INCLUDED', 'ADDITIONAL', 'DUPLICATE', 'REJECTED'])
    expect(brief.checklistItems?.map(item => item.reviewStatus)).toEqual(['INCLUDED', 'ADDITIONAL', 'DUPLICATE', 'REJECTED'])
    expect(brief.checklistItems?.[2].duplicateOfItemId).toBe('item-0')
  } finally { resetHttpTransport() }
})

describe('ordersApi item pricing', () => {
  afterEach(() => resetHttpTransport())

  it('keeps monitoring items and item pricing on the order detail', async () => {
    setHttpTransport(async () => new Response(JSON.stringify({ success: true, data: {
      id: 'o1', customerId: 'c1', customerName: 'A', serviceId: 's', serviceName: 'S', description: 'd',
      address: 'x', latitude: 10.6, longitude: 106.7, coverageArea: null,
      preferredDateFrom: '2026-09-24', preferredDateTo: '2026-09-24', orderStatus: 'UNDER_REVIEW',
      rejectReason: null, reviewById: null, reviewByName: null, reviewAt: null,
      createdAt: '2026-09-24T08:00:00Z', updatedAt: '2026-09-24T08:00:00Z', deliverables: [],
      monitoringItems: [{ id: 'i1', index: 1, observationTypeCode: 'ROOF', difficultyCode: 'BASIC', subtotal: 1000, lines: [], photoCount: 3, clipSeconds: [] }],
      itemPricing: { configVersion: 2, currency: 'VND', total: 1000, breakdown: {} },
    } }), { status: 200 }))
    const detail = await ordersApi.getOrder('o1')
    expect(detail.monitoringItems?.[0].id).toBe('i1')
    expect(detail.itemPricing?.total).toBe(1000)
  })

  it('PUTs the difficulty to the manager endpoint', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    setHttpTransport(async (url, init) => {
      calls.push({ url, init })
      return new Response(JSON.stringify({ success: true, data: { items: [], pricing: { configVersion: 1, currency: 'VND', total: 5, breakdown: {} } } }), { status: 200 })
    })
    const result = await ordersApi.setItemDifficulty('o1', 'i1', { difficultyCode: 'HARD', reason: 'mái dốc' })
    expect(result.pricing.total).toBe(5)
    expect(calls[0].url).toContain('/api/manager/orders/o1/monitoring-items/i1/difficulty')
    expect(calls[0].init?.method).toBe('PUT')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ difficultyCode: 'HARD', reason: 'mái dốc' })
  })
})

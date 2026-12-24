import { describe, expect, it } from 'vitest'

import { createDefaultForm } from './draftStorage'
import { rectangleCoverageArea } from './coverageGeometry'
import { footprintFromVertices } from './footprint'
import { createItemDraft } from './itemPricing'
import { buildCoverageArea, buildOrderPayload, calcArea } from './payload'
import { truncateText } from './format'

describe('buildCoverageArea', () => {
  it('builds a closed 24-point ring around the centre', () => {
    const area = buildCoverageArea(106.7, 10.6, 300)
    const ring = area.coordinates[0]
    expect(area.type).toBe('Polygon')
    expect(ring).toHaveLength(25)
    expect(ring[0]).toEqual(ring[24])
    expect(Math.max(...ring.map((p) => p[0]))).toBeGreaterThan(106.7)
  })
})

describe('calcArea', () => {
  it('returns hectares with one decimal', () => {
    expect(calcArea(100)).toBe('3.1')
  })
})

describe('truncateText', () => {
  it('truncates with an ellipsis', () => {
    expect(truncateText('abcdefghij', 6)).toBe('abc...')
    expect(truncateText('  abc ', 10)).toBe('abc')
  })
})

describe('buildOrderPayload', () => {
  const form = {
    ...createDefaultForm(),
    title: ' Giám sát ',
    termsAccepted: true,
    policyConsent: { version: '2026-12-06', contentHash: 'a'.repeat(64), locale: 'vi' as const },
    address: ' KCN ',
    serviceId: 'svc-1',
    preferredTimeId: 'CUSTOM:07:00-11:00',
    deliverableTypeId: 'dt-1',
    attachments: [
      {
        id: 'att-1',
        fileName: 'site.jpg',
        contentType: 'image/jpeg',
        sizeBytes: 123,
        dataUrl: 'data:image/jpeg;base64,abc',
      },
    ],
  }
  const score = { score: 90, level: 'good' as const, notes: [] }

  it('sends the selected custom coverage polygon without replacing it with a circle', () => {
    const area = rectangleCoverageArea([106.69, 10.64], [106.692, 10.642])
    const payload = buildOrderPayload({
      form: {
        ...form,
        coverageAreaShape: 'FREEHAND',
        coverageArea: area,
      },
      score,
    })

    expect(payload.coverageArea).toEqual(area)
    expect(payload.deliverables[0].requirement).toMatchObject({
      coverageAreaShape: 'FREEHAND',
    })
  })

  it('maps the form to the BE OrderCreateRequest shape', () => {
    const payload = buildOrderPayload({
      form,
      score,
    })
    expect(payload).toMatchObject({
      address: 'KCN',
      serviceId: 'svc-1',
      startTime: '07:00',
      endTime: '11:00',
      description: undefined,
      dataRetentionDays: 30,
      termsAccepted: true,
      policyConsent: form.policyConsent,
    })
    expect(payload).not.toHaveProperty('title')
    expect(payload.deliverables).toHaveLength(1)
    expect(payload.deliverables[0].deliverableTypeId).toBe('dt-1')
    expect(payload.deliverables[0].requirement).toMatchObject({
      readinessScore: 90,
      customerAttachments: [
        {
          id: 'att-1',
          fileName: 'site.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 123,
          dataUrl: 'data:image/jpeg;base64,abc',
        },
      ],
    })
  })

  it('preserves the selected retention option', () => {
    const payload = buildOrderPayload({
      form: {
        ...form,
        dataRetentionDays: 30,
      },
      score,
      mediaTotals: { images: 4, videos: 1 },
    })

    expect(payload).toMatchObject({
      dataRetentionDays: 30,
    })
  })

  it('sends the flight purpose, defaulting to surveying and monitoring', () => {
    const base = { score }
    expect(createDefaultForm().flightPurpose).toBe('SURVEY_MONITORING')
    expect(buildOrderPayload({ ...base, form }).flightPurpose).toBe(
      'SURVEY_MONITORING',
    )
    expect(
      buildOrderPayload({
        ...base,
        form: { ...form, flightPurpose: 'AGRICULTURE' },
      }).flightPurpose,
    ).toBe('AGRICULTURE')
  })

  it('preserves the details entered for Other options', () => {
    const payload = buildOrderPayload({
      form: {
        ...form,
        flightPurpose: 'OTHER',
        otherFlightPurpose: 'Bay kiểm kê mái pin mặt trời',
        monitoringRelationship: 'OTHER',
        otherMonitoringRelationship: 'Đơn vị bảo trì hệ thống',
      },
      score,
    })

    expect(payload).toMatchObject({
      flightPurpose: 'Bay kiểm kê mái pin mặt trời',
      monitoringRelationship: 'OTHER',
    })
    expect(payload.deliverables[0].requirement).toMatchObject({
      otherMonitoringRelationship: 'Đơn vị bảo trì hệ thống',
    })
  })
})

describe('buildOrderPayload item pricing', () => {
  const area = rectangleCoverageArea([106.0, 10.0], [106.01, 10.01])
  const base = {
    ...createDefaultForm(),
    serviceId: 'svc-1',
    deliverableTypeId: 'dt-1',
    preferredTimeId: 'CUSTOM:07:00-11:00',
    coverageArea: area,
  }
  const score = { score: 90, level: 'good' as const, notes: [] }

  it('omits serviceId for item-based orders: the server assigns its default service', () => {
    const payload = buildOrderPayload({ form: { ...base, monitoringItems: [createItemDraft(1, null, 'Item')] }, score })
    expect(payload.monitoringItems).toHaveLength(1)
    expect(payload).not.toHaveProperty('serviceId')
  })

  it('sends the polygon and quantity-only items, never prices or totals', () => {
    const payload = buildOrderPayload({
      form: {
        ...base,
        monitoringItems: [
          {
            id: 'a',
            name: ' Cột 1 ',
            observationTypeCode: 'TOWER',
            heightM: 12,
            pin: [106.005, 10.005],
            footprint: null,
            monitoringDescription: 'Chụp sứ',
            referenceImageUrl: '',
            photoCount: 3,
            photoDescriptions: ['mái', 'cột', 'bồn'],
            clips: [{ seconds: 20, description: '' }, { seconds: 40, description: '' }],
          },
        ],
      },
      score,
      mediaTotals: { images: 3, videos: 2 },
    })
    expect(payload.monitoringArea).toEqual({ polygon: area })
    expect(payload.monitoringItems).toEqual([
      {
        name: 'Cột 1',
        observationTypeCode: 'TOWER',
        heightM: 12,
        pinLatitude: 10.005,
        pinLongitude: 106.005,
        monitoringDescription: 'Chụp sứ',
        referenceImageUrl: undefined,
        photoCount: 3,
        photos: [{ description: 'mái' }, { description: 'cột' }, { description: 'bồn' }],
        clips: [{ seconds: 20, description: '' }, { seconds: 40, description: '' }],
      },
    ])
    expect(payload).not.toHaveProperty('checklistItems')
    expect(JSON.stringify(payload)).not.toMatch(/subtotal|unitPrice|totalPrice/i)
  })

  it('sends the footprint polygon with the item and still no checklistItems', () => {
    const footprint = footprintFromVertices([
      [106.002, 10.002],
      [106.004, 10.002],
      [106.004, 10.004],
      [106.002, 10.004],
    ])
    const payload = buildOrderPayload({
      form: {
        ...base,
        monitoringItems: [
          {
            id: 'a',
            name: 'Mái nhà',
            observationTypeCode: 'ROOF',
            heightM: 8,
            pin: null,
            footprint,
            monitoringDescription: 'Toàn cảnh',
            referenceImageUrl: '',
            photoCount: 2,
            clips: [],
          },
        ],
      },
      score,
      mediaTotals: { images: 2, videos: 0 },
    })
    const [sent] = payload.monitoringItems ?? []
    expect(sent.footprint).toEqual(footprint)
    // No pin of its own: the first corner locates the item.
    expect(sent.pinLatitude).toBe(10.002)
    expect(sent.pinLongitude).toBe(106.002)
    expect(payload).not.toHaveProperty('checklistItems')
    expect(JSON.stringify(payload)).not.toMatch(/checklistItems/)
  })

  it('omits monitoring fields when there are no items', () => {
    const payload = buildOrderPayload({ form: base, score })
    expect(payload).not.toHaveProperty('monitoringArea')
    expect(payload).not.toHaveProperty('monitoringItems')
  })
})

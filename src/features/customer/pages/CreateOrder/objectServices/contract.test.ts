import { describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../../../shared/api/httpClient'
import fixture from './draft-v2.fixture.json'
import {
  loadServiceFeatures,
  serviceLabel,
  type DraftV2,
  type Issue,
} from './contract'

vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))

describe('object service contract', () => {
  it('reads the same V2 example as the backend and keeps IDs distinct', () => {
    const draft: DraftV2 = {
      ...fixture,
      schemaVersion: 2,
      step: 'SERVICES',
      area: {
        ...fixture.area,
        coverageAreaShape: 'POLYGON',
        coverageAreaCenter: [106, 10],
        coverageArea: {
          type: 'Polygon',
          coordinates: [
            [
              [106, 10],
              [106.001, 10],
              [106, 10.001],
              [106, 10],
            ],
          ],
        },
      },
      objects: fixture.objects.map((item) => ({
        ...item,
        shape: 'WHOLE_AREA',
      })),
      serviceApplications: fixture.serviceApplications.map((item) => ({
        ...item,
        sourceType: 'CATALOG',
        customRequestId: null,
      })),
    }
    expect(draft).toEqual(fixture)
    const app = draft.serviceApplications[0]
    expect(app.objectId).toBe(draft.objects[0].id)
    expect(
      new Set([draft.id, app.applicationId, app.objectId, app.serviceId]).size,
    ).toBe(4)
  })

  it('keeps missing configuration distinct from review and translates reasons', () => {
    const viLabel = (vi: string) => vi
    const enLabel = (_: string, en: string) => en
    expect(serviceLabel('UNCONFIGURED', viLabel)).toBe('Chưa cấu hình')
    expect(serviceLabel('REVIEW_REQUIRED', enLabel)).toBe('Review required')
    const codes: Issue[] = [
      'MISSING_NAME',
      'MISSING_DESCRIPTION',
      'NO_ACTIVE_TYPE',
      'NO_ACTIVE_CHECKLIST',
      'NO_ACTIVE_OUTPUT',
      'CATALOG_INACTIVE',
      'SERVICE_INACTIVE',
      'UNSUPPORTED',
      'REASON_REQUIRED',
      'LIMIT_EXCEEDED',
      'CONFIG_CHANGED',
      'DRAFT_CONFLICT',
      'INVALID_SOURCE',
    ]
    for (const code of codes)
      expect(serviceLabel(code, viLabel)).not.toBe(serviceLabel(code, enLabel))
  })

  it('fails closed and never offers submission', async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        admin: 'false',
        draft: true,
        read: false,
        review: true,
        submit: true,
      })
      .mockResolvedValueOnce({
        admin: true,
        draft: true,
        read: true,
        review: true,
        submit: true,
      })
    const off = {
      admin: false,
      draft: false,
      read: false,
      review: false,
      submit: false,
    }
    expect(await loadServiceFeatures()).toEqual(off)
    expect(await loadServiceFeatures()).toEqual(off)
    expect(await loadServiceFeatures()).toEqual({
      admin: true,
      draft: true,
      read: true,
      review: true,
      submit: false,
    })
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/monitoring-objects/service-features',
    )
  })
})

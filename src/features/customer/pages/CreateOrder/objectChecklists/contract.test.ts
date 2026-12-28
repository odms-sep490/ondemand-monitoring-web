import { describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../../../shared/api/httpClient'
import fixture from './checklist-v3.fixture.json'
import {
  loadChecklistFeatures,
  supportsCurrentEditor,
  type ChecklistBody,
  type ChecklistProblem,
} from './contract'

vi.mock('../../../../../shared/api/httpClient', () => ({ apiRequest: vi.fn() }))

describe('object checklist contract', () => {
  it('shares the V3 item and field error identifiers with the backend', () => {
    const source = fixture.body
    const body: ChecklistBody = {
      ...source,
      schemaVersion: 3,
      step: 'CHECKLISTS',
      area: {
        ...source.area,
        coverageAreaShape: 'POLYGON',
        coverageAreaCenter: [106, 10],
        coverageArea: {
          type: 'Polygon',
          coordinates: source.area.coverageArea.coordinates.map((ring) =>
            ring.map(([x, y]): [number, number] => [x, y]),
          ),
        },
      },
      objects: source.objects.map((object) => ({
        ...object,
        shape: 'WHOLE_AREA',
      })),
      serviceApplications: source.serviceApplications.map((app) => ({
        ...app,
        sourceType: 'CATALOG',
        customRequestId: null,
      })),
      checklists: source.checklists.map((item) => ({
        ...item,
        sources: item.sources.map((link) => ({
          ...link,
          selectionIntent: 'SELECTED',
        })),
        overrides: {
          ...item.overrides,
          imageCount: { intent: 'CUSTOMER_SET', value: 8 },
        },
      })),
    }
    const problem: ChecklistProblem = {
      ...fixture.problem,
      step: 'CHECKLISTS',
      code: 'LIMIT_EXCEEDED',
      severity: 'BLOCKING',
    }
    expect(body).toEqual(source)
    expect(problem).toEqual(fixture.problem)
    const item = body.checklists[0]
    expect(body.schemaVersion).toBe(3)
    expect(item.objectId).toBe(body.objects[0].id)
    expect(item.itemKey).toBe(problem.itemKey)
    expect(item.sources[0].applicationId).toBe(
      body.serviceApplications[0].applicationId,
    )
    expect(item.overrides.imageCount).toEqual({
      intent: 'CUSTOMER_SET',
      value: 8,
    })
    expect(problem.field).toBe('overrides.imageCount')
  })

  it('reads the V3 write capability but keeps submission disabled', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      ...fixture.capabilities,
      writeV3: true,
      submit: true,
    })
    expect(await loadChecklistFeatures()).toEqual(fixture.capabilities)
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/monitoring-objects/checklist-features',
    )
  })

  it('ignores orphan flags', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      ...fixture.capabilities,
      draft: false,
      review: false,
    })
    expect(await loadChecklistFeatures()).toMatchObject({
      bulk: false,
      poi: false,
      ai: false,
    })
  })

  it('fails closed for a legacy backend, incompatible response or missing bounds', async () => {
    vi.mocked(apiRequest)
      .mockRejectedValueOnce(new Error('404'))
      .mockResolvedValueOnce({ ...fixture.capabilities, contractVersion: 4 })
      .mockResolvedValueOnce({ ...fixture.capabilities, limits: {} })
      .mockResolvedValueOnce({
        ...fixture.capabilities,
        limits: {
          ...fixture.capabilities.limits,
          itemsPerOrder: { warning: 151, max: 150 },
        },
      })
    for (let i = 0; i < 4; i++)
      expect(await loadChecklistFeatures()).toMatchObject({
        enabled: false,
        draft: false,
        review: false,
        limits: null,
        writeV3: false,
        submit: false,
      })
  })

  it('keeps the old editor limited to unversioned, V1 and V2 drafts', () => {
    expect(
      [undefined, null, 1, 2, 3, 4, '2'].map(supportsCurrentEditor),
    ).toEqual([true, true, true, true, false, false, false])
  })
})

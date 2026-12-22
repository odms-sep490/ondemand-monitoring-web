import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultForm } from '../draftStorage'
import * as httpClient from '../../../../../shared/api/httpClient'
import { routeWithMimiLlm, toItemToolAction } from './mimiLlmRouterClient'

describe('MiMi LLM router client', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('maps each router item action to an item tool action and drops null fields', () => {
    expect(
      toItemToolAction({
        type: 'add', itemIndex: null, name: 'Mái kho', observationTypeCode: 'ROOF', heightM: 12,
        photoCount: null, clipSeconds: [30], monitoringDescription: 'Vết nứt',
      }),
    ).toEqual({ type: 'add_item', name: 'Mái kho', observationType: 'ROOF', heightM: 12, clips: [{ seconds: 30, description: '' }], description: 'Vết nứt' })
    expect(toItemToolAction({ type: 'update', itemIndex: 2, photoCount: 8 })).toEqual({ type: 'update_item', itemIndex: 2, photoCount: 8 })
    expect(toItemToolAction({ type: 'remove', itemIndex: null, name: 'Mái kho' })).toEqual({ type: 'remove_item', itemName: 'Mái kho' })
    expect(toItemToolAction({ type: 'read_quote' })).toEqual({ type: 'read_quote' })
    expect(toItemToolAction({ type: 'update', itemIndex: 1, heightM: -1 })).toBeNull()
  })

  it('sends a summary of the current items instead of a checklist', async () => {
    const request = vi.spyOn(httpClient, 'apiRequest').mockResolvedValue({ handled: true, reply: 'Dạ' } as never)
    await routeWithMimiLlm({
      utterance: 'thêm hạng mục',
      currentStep: 2,
      form: {
        ...createDefaultForm(),
        monitoringItems: [{
          id: 'i1', name: 'Mái kho A', observationTypeCode: 'ROOF', heightM: 10, pin: null, footprint: null,
          monitoringDescription: '', referenceImageUrl: '', photoCount: 3, clips: [{ seconds: 30, description: '' }],
        }],
      },
      services: [],
      preferredTimes: [],
      history: [],
    })
    const body = (request.mock.calls[0][1] as { body: Record<string, unknown> }).body
    expect(body.items).toEqual([
      { itemIndex: 1, name: 'Mái kho A', observationTypeCode: 'ROOF', heightM: 10, photoCount: 3, clips: [{ seconds: 30, description: '' }], monitoringDescription: '' },
    ])
    expect(body).not.toHaveProperty('checklistItems')
  })
})

describe('router clip descriptions', () => {
  it('forwards the described clips, preferring them over the bare durations', () => {
    expect(
      toItemToolAction({
        type: 'update', itemIndex: 1, clipSeconds: [30],
        clips: [{ seconds: 30, description: 'quay toàn cảnh mái' }],
      }),
    ).toEqual({ type: 'update_item', itemIndex: 1, clips: [{ seconds: 30, description: 'quay toàn cảnh mái' }] })
  })
})

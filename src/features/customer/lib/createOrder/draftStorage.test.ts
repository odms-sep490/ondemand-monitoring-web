import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  CREATE_ORDER_DRAFT_STORAGE_KEY,
  createDefaultForm,
  readStoredDraft,
  writeStoredDraft,
} from './draftStorage'

describe('create-order location draft', () => {
  afterEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('starts with an explicitly unconfirmed location', () => {
    const form = createDefaultForm()
    expect(form.locationStatus).toBe('unconfirmed')
    expect(form.locationConfirmedAt).toBe('')
    expect(form.normalizedAddress).toBe('')
    expect(form.dataRetentionDays).toBe(30)
  })

  it('does not trust a legacy draft that has coordinates but no confirmation evidence', () => {
    const form = { ...createDefaultForm(), address: 'Quận 1' }
    const legacy = { ...form } as Record<string, unknown>
    delete legacy.locationStatus
    delete legacy.locationConfirmedAt
    delete legacy.normalizedAddress
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 3, form: legacy }),
    )
    expect(readStoredDraft()?.form?.locationStatus).toBe('unconfirmed')
  })

  it('restores confirmed only when confirmation evidence is present', () => {
    const form = {
      ...createDefaultForm(),
      address: 'Chợ Bến Thành, Quận 1, TP.HCM',
      normalizedAddress: 'Chợ Bến Thành, Quận 1, TP.HCM',
      locationStatus: 'confirmed' as const,
      locationSource: 'search' as const,
      locationConfirmedAt: '2026-10-21T00:00:00.000Z',
    }
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 3, form }),
    )
    expect(readStoredDraft()?.form).toMatchObject({
      locationStatus: 'confirmed',
      locationSource: 'search',
      normalizedAddress: form.normalizedAddress,
    })
  })

  it('restores a confirmed coordinate-only location without inventing an address', () => {
    const form = {
      ...createDefaultForm(),
      address: '',
      normalizedAddress: '',
      locationStatus: 'confirmed' as const,
      locationSource: 'map' as const,
      locationConfirmedAt: '2026-10-21T00:00:00.000Z',
    }
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 2, form }),
    )

    expect(readStoredDraft()?.form).toMatchObject({
      address: '',
      normalizedAddress: '',
      locationStatus: 'confirmed',
      locationSource: 'map',
    })
  })

  it('restores the retention preference from the saved draft', () => {
    const form = {
      ...createDefaultForm(),
      dataRetentionDays: 30 as const,
    }
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 6, form }),
    )

    expect(readStoredDraft()?.form).toMatchObject({
      dataRetentionDays: 30,
    })
  })

  it('restores a safe retention default', () => {
    const form: Record<string, unknown> = {
      ...createDefaultForm(),
      dataRetentionDays: 60,
    }
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 6, form }),
    )

    expect(readStoredDraft()?.form).toMatchObject({
      dataRetentionDays: 30,
    })
  })
  it('drops the retired agent checklist when reading and writing drafts', () => {
    const form: Record<string, unknown> = {
      ...createDefaultForm(),
      agentChecklistItems: [{ id: 'old' }],
    }
    window.localStorage.setItem(
      CREATE_ORDER_DRAFT_STORAGE_KEY,
      JSON.stringify({ step: 2, form }),
    )
    expect(readStoredDraft()?.form).not.toHaveProperty('agentChecklistItems')

    writeStoredDraft({ step: 2, form: form as never, mapPoint: null } as never)
    const saved = JSON.parse(window.localStorage.getItem(CREATE_ORDER_DRAFT_STORAGE_KEY) ?? '{}')
    expect(saved.form).not.toHaveProperty('agentChecklistItems')
  })
})

describe('clips in stored drafts', () => {
  afterEach(() => window.localStorage.clear())

  it('turns durations saved before descriptions into clips', () => {
    const form = { ...createDefaultForm(), monitoringItems: [{ id: 'a', clipSeconds: [30, 45] }] }
    window.localStorage.setItem(CREATE_ORDER_DRAFT_STORAGE_KEY, JSON.stringify({ step: 2, form }))
    const item = readStoredDraft()!.form!.monitoringItems![0]
    expect(item.clips).toEqual([{ seconds: 30, description: '' }, { seconds: 45, description: '' }])
    expect(item).not.toHaveProperty('clipSeconds')
  })

  it('keeps the descriptions of a current draft', () => {
    const clips = [{ seconds: 30, description: 'quay mái' }]
    const form = { ...createDefaultForm(), monitoringItems: [{ id: 'a', clips }] }
    window.localStorage.setItem(CREATE_ORDER_DRAFT_STORAGE_KEY, JSON.stringify({ step: 2, form }))
    expect(readStoredDraft()!.form!.monitoringItems![0].clips).toEqual(clips)
  })
})

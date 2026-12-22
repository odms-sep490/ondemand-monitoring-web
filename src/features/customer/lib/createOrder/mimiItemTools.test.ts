import { describe, expect, it } from 'vitest'

import type { ItemPricingBreakdown, ItemPricingCatalog } from '../../api/itemPricingApi'
import { createDefaultForm } from './draftStorage'
import {
  clampPhotoCount,
  executeItemToolAction,
  matchObservationType,
  parseItemToolAction,
  summarizeQuote,
  type MimiItemContext,
} from './mimiItemTools'
import type { FormState, MonitoringItemDraft } from './types'

const catalog: ItemPricingCatalog = {
  configVersion: 7,
  currency: 'VND',
  parameters: {
    deployFee: 11,
    areaFreeHa: 1,
    areaStepHa: 1,
    areaStepPrice: 2,
    heightFreeM: 5,
    heightPricePerM: 3,
    heightMaxM: 40,
    photoPrice: 4,
    photoMin: 3,
    clipPrice: 5,
    clipBlockSeconds: 30,
    clipBlockPrice: 6,
  },
  observationTypes: [
    { code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 1 },
    { code: 'POWER_TOWER', nameVi: 'Cột điện', nameEn: 'Power tower', basePrice: 1 },
    { code: 'SOLAR_PANEL', nameVi: 'Tấm pin mặt trời', nameEn: 'Solar panel', basePrice: 1 },
    { code: 'SOLAR_FARM', nameVi: 'Trang trại điện mặt trời', nameEn: 'Solar farm', basePrice: 1 },
  ],
  difficultyLevels: [],
}

const ctx: MimiItemContext = { catalog, quote: null, lang: 'vi' }

function baseForm(items: MonitoringItemDraft[] = []): FormState {
  return { ...createDefaultForm(), monitoringItems: items }
}

function draft(patch: Partial<MonitoringItemDraft>): MonitoringItemDraft {
  return {
    id: 'i1',
    name: 'Mái kho A',
    observationTypeCode: 'ROOF',
    heightM: 10,
    pin: null,
    footprint: null,
    monitoringDescription: '',
    referenceImageUrl: '',
    photoCount: 3,
    clips: [],
    ...patch,
  }
}

describe('matchObservationType', () => {
  it('matches an exact code regardless of case', () => {
    const match = matchObservationType('power_tower', catalog)
    expect(match.status).toBe('match')
    if (match.status === 'match') expect(match.type.code).toBe('POWER_TOWER')
  })

  it('matches Vietnamese names without diacritics and inside a sentence', () => {
    const match = matchObservationType('kiem tra cot dien giup toi', catalog)
    expect(match).toMatchObject({ status: 'match', type: { code: 'POWER_TOWER' } })
  })

  it('matches English names', () => {
    expect(matchObservationType('the roof', catalog)).toMatchObject({ status: 'match', type: { code: 'ROOF' } })
  })

  it('reports an ambiguous phrase and an unknown phrase', () => {
    expect(matchObservationType('mặt trời', catalog).status).toBe('ambiguous')
    expect(matchObservationType('con tàu vũ trụ', catalog).status).toBe('none')
  })
})

describe('item tools', () => {
  it('adds an item from a natural-language type and keeps price/difficulty/geometry untouched', () => {
    const result = executeItemToolAction(
      baseForm(),
      { type: 'add_item', name: 'Mái kho B', observationType: 'mái nhà', heightM: 12, photoCount: 5, clips: [{ seconds: 20, description: '' }], description: 'Kiểm tra vết nứt' },
      ctx,
    )
    expect(result.ok).toBe(true)
    const [item] = result.form.monitoringItems ?? []
    expect(item).toMatchObject({
      name: 'Mái kho B',
      observationTypeCode: 'ROOF',
      heightM: 12,
      photoCount: 5,
      clips: [{ seconds: 20, description: '' }],
      monitoringDescription: 'Kiểm tra vết nứt',
      pin: null,
      footprint: null,
    })
    expect(Object.keys(item).sort()).toEqual(
      ['clips', 'footprint', 'heightM', 'id', 'monitoringDescription', 'name', 'observationTypeCode', 'photoCount', 'pin', 'referenceImageUrl'].sort(),
    )
    // The customer still places the pin / outline on the map themselves.
    expect(result.message).toContain('Ghim điểm')
    expect(result.message).toContain('Khoanh item')
  })

  it('adds an English-named type in English', () => {
    const result = executeItemToolAction(
      baseForm(),
      { type: 'add_item', observationType: 'solar panel', heightM: 4 },
      { ...ctx, lang: 'en' },
    )
    expect(result.ok).toBe(true)
    expect(result.form.monitoringItems?.[0].observationTypeCode).toBe('SOLAR_PANEL')
    expect(result.message).toContain('Pin a point')
    expect(result.message).toContain('Outline item')
  })

  it('clamps the photo count to the catalog minimum and says so', () => {
    expect(clampPhotoCount(1, catalog)).toBe(catalog.parameters.photoMin)
    const result = executeItemToolAction(
      baseForm(),
      { type: 'add_item', observationType: 'ROOF', photoCount: 1 },
      ctx,
    )
    expect(result.form.monitoringItems?.[0].photoCount).toBe(catalog.parameters.photoMin)
    expect(result.message).toContain(String(catalog.parameters.photoMin))

    const updated = executeItemToolAction(
      result.form,
      { type: 'update_item', itemIndex: 1, photoCount: 0 },
      ctx,
    )
    expect(updated.form.monitoringItems?.[0].photoCount).toBe(catalog.parameters.photoMin)
  })

  it('refuses an unknown or ambiguous type and a height above the catalog maximum without changing the draft', () => {
    const form = baseForm()
    const unknown = executeItemToolAction(form, { type: 'add_item', observationType: 'con tàu vũ trụ' }, ctx)
    expect(unknown.ok).toBe(false)
    expect(unknown.form).toBe(form)
    expect(unknown.message).toContain('Mái nhà')

    const ambiguous = executeItemToolAction(form, { type: 'add_item', observationType: 'mặt trời' }, ctx)
    expect(ambiguous.ok).toBe(false)
    expect(ambiguous.form).toBe(form)

    const tooHigh = executeItemToolAction(
      form,
      { type: 'add_item', observationType: 'ROOF', heightM: catalog.parameters.heightMaxM + 1 },
      ctx,
    )
    expect(tooHigh.ok).toBe(false)
    expect(tooHigh.form).toBe(form)
  })

  it('adds an item without a type and asks which types exist', () => {
    const result = executeItemToolAction(baseForm(), { type: 'add_item', name: 'Khu A' }, ctx)
    expect(result.ok).toBe(true)
    expect(result.form.monitoringItems?.[0].observationTypeCode).toBe('')
    expect(result.message).toContain('Cột điện')
  })

  it('updates the only item without a reference and needs one when several exist', () => {
    const single = executeItemToolAction(baseForm([draft({})]), { type: 'update_item', heightM: 20 }, ctx)
    expect(single.form.monitoringItems?.[0].heightM).toBe(20)

    const two = baseForm([draft({}), draft({ id: 'i2', name: 'Cột điện 1', observationTypeCode: 'POWER_TOWER' })])
    const ambiguous = executeItemToolAction(two, { type: 'update_item', heightM: 20 }, ctx)
    expect(ambiguous.ok).toBe(false)
    expect(ambiguous.form).toBe(two)

    const byName = executeItemToolAction(two, { type: 'update_item', itemName: 'cột điện', observationType: 'solar panel' }, ctx)
    expect(byName.form.monitoringItems?.[1].observationTypeCode).toBe('SOLAR_PANEL')
    expect(byName.form.monitoringItems?.[0].observationTypeCode).toBe('ROOF')
  })

  it('removes an item by index or name and reports a missing one', () => {
    const form = baseForm([draft({}), draft({ id: 'i2', name: 'Cột điện 1' })])
    const byIndex = executeItemToolAction(form, { type: 'remove_item', itemIndex: 1 }, ctx)
    expect(byIndex.form.monitoringItems?.map((i) => i.id)).toEqual(['i2'])
    const byName = executeItemToolAction(form, { type: 'remove_item', itemName: 'cột điện' }, ctx)
    expect(byName.form.monitoringItems?.map((i) => i.id)).toEqual(['i1'])
    const missing = executeItemToolAction(form, { type: 'remove_item', itemIndex: 9 }, ctx)
    expect(missing.ok).toBe(false)
    expect(missing.form).toBe(form)
  })

  it('does nothing without the catalog', () => {
    const form = baseForm()
    const result = executeItemToolAction(form, { type: 'add_item', observationType: 'ROOF' }, { catalog: null, quote: null, lang: 'vi' })
    expect(result.ok).toBe(false)
    expect(result.form).toBe(form)
  })
})

describe('parseItemToolAction', () => {
  it('accepts well-formed payloads and rejects malformed ones', () => {
    expect(parseItemToolAction({ type: 'add_item', observationType: 'ROOF', photoCount: 4 })).toEqual({
      type: 'add_item',
      observationType: 'ROOF',
      photoCount: 4,
    })
    expect(parseItemToolAction({ type: 'add_item', heightM: -1 })).toBeNull()
    expect(parseItemToolAction({ type: 'add_item', clipSeconds: [0] })).toBeNull()
    expect(parseItemToolAction({ type: 'update_item', itemIndex: 1 })).toBeNull()
    expect(parseItemToolAction({ type: 'remove_item', itemIndex: 0 })).toBeNull()
    expect(parseItemToolAction({ type: 'read_quote' })).toEqual({ type: 'read_quote' })
  })

  it('does not accept price or difficulty fields', () => {
    const parsed = parseItemToolAction({ type: 'add_item', observationType: 'ROOF', price: 1, basePrice: 1, difficultyCode: 'HARD' })
    expect(parsed).toEqual({ type: 'add_item', observationType: 'ROOF' })
  })
})

describe('summarizeQuote', () => {
  const breakdown: ItemPricingBreakdown = {
    configVersion: 7,
    currency: 'VND',
    lines: [
      { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', quantity: 1, unitPrice: 11, amount: 11, level: 'ORDER' },
      { code: 'BASE', labelVi: 'Giá nền', labelEn: 'Base', quantity: 1, unitPrice: 22, amount: 22, level: 'ITEM', itemIndex: 1 },
    ],
    orderLevelSubtotal: 11,
    itemSubtotals: [{ itemIndex: 1, subtotal: 22 }],
    subtotalBeforeVat: 33,
    vatConfirmed: false,
  }

  it('reads the amounts from the preview state in the wizard', () => {
    const form = baseForm([draft({})])
    const result = summarizeQuote(form, {
      catalog,
      lang: 'vi',
      quote: { status: 'ready', breakdown, itemIds: ['i1'] },
    })
    expect(result.ok).toBe(true)
    for (const amount of [33, 11, 22]) {
      expect(result.message.replace(/[.\s\u00a0]/g, '')).toContain(String(amount))
    }
    expect(result.message).toContain('Phí triển khai')
    expect(result.message).toContain('Mái kho A')
    expect(result.message).toContain('VAT chưa được xác nhận')
    expect(result.message).toContain('quản lý')
  })

  it('follows the preview when it changes and does not invent a total while loading or idle', () => {
    const form = baseForm([draft({})])
    const changed = { ...breakdown, subtotalBeforeVat: 44 }
    const ready = summarizeQuote(form, { catalog, lang: 'en', quote: { status: 'ready', breakdown: changed, itemIds: ['i1'] } })
    expect(ready.message.replace(/[.\s\u00a0,]/g, '')).toContain('44')
    expect(ready.message).toContain('Deployment fee')
    const loading = summarizeQuote(form, { catalog, lang: 'vi', quote: { status: 'loading', breakdown: null, itemIds: [] } })
    expect(loading.ok).toBe(false)
    expect(loading.message).not.toMatch(/\d{4}/)
    const idle = summarizeQuote(form, { catalog, lang: 'vi', quote: { status: 'idle', breakdown: null, itemIds: [] } })
    expect(idle.ok).toBe(false)
    const none = summarizeQuote(baseForm(), { catalog, lang: 'vi', quote: null })
    expect(none.ok).toBe(false)
  })

  it('is exposed as the read_quote action', () => {
    const form = baseForm([draft({})])
    const result = executeItemToolAction(form, { type: 'read_quote' }, { catalog, lang: 'vi', quote: { status: 'ready', breakdown, itemIds: ['i1'] } })
    expect(result.ok).toBe(true)
    expect(result.form).toBe(form)
  })
})

describe('item tool payloads respect the server limits', () => {
  it('rejects more than 20 clips, a clip over 3600 seconds and more than 1000 photos', () => {
    expect(parseItemToolAction({ type: 'add_item', clipSeconds: Array(20).fill(5) })).not.toBeNull()
    expect(parseItemToolAction({ type: 'add_item', clipSeconds: Array(21).fill(5) })).toBeNull()
    expect(parseItemToolAction({ type: 'add_item', clipSeconds: [3600] })).not.toBeNull()
    expect(parseItemToolAction({ type: 'add_item', clipSeconds: [3601] })).toBeNull()
    expect(parseItemToolAction({ type: 'add_item', photoCount: 1000 })).not.toBeNull()
    expect(parseItemToolAction({ type: 'add_item', photoCount: 1001 })).toBeNull()
  })
})

describe('clip lists from MiMi', () => {
  it('accepts clip objects and rejects too long descriptions', () => {
    expect(parseItemToolAction({ type: 'add_item', clips: [{ seconds: 30 }] })).toEqual({
      type: 'add_item', clips: [{ seconds: 30, description: '' }],
    })
    expect(parseItemToolAction({ type: 'add_item', addClips: [{ seconds: 30, description: 'x'.repeat(501) }] })).toBeNull()
  })
})

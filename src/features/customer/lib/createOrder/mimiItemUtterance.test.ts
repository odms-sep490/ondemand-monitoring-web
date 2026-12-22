import { describe, expect, it } from 'vitest'

import type { ItemPricingBreakdown, ItemPricingCatalog } from '../../api/itemPricingApi'
import { createDefaultForm } from './draftStorage'
import { formatVnd } from './itemPricing'
import { isQuoteQuestion, parseItemUtterance, runMimiItemTurn, splitContinuation } from './mimiItemUtterance'
import type { MimiItemContext } from './mimiItemTools'
import type { FormState, MonitoringItemDraft } from './types'

// Fixture numbers only: the real values come from the admin-configured catalog at runtime.
const catalog: ItemPricingCatalog = {
  configVersion: 3,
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
    { code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 7 },
    { code: 'POWER_TOWER', nameVi: 'Cột điện', nameEn: 'Power tower', basePrice: 8 },
  ],
  difficultyLevels: [],
}

const idleCtx: MimiItemContext = { catalog, quote: { status: 'idle', breakdown: null, itemIds: [] }, lang: 'vi' }

function item(patch: Partial<MonitoringItemDraft> = {}): MonitoringItemDraft {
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

function formWith(items: MonitoringItemDraft[] = []): FormState {
  return { ...createDefaultForm(), monitoringItems: items }
}

describe('parseItemUtterance', () => {
  it('reads an add command with the observation type, height and photos', () => {
    expect(parseItemUtterance('Thêm hạng mục mái nhà cao 12 mét 5 ảnh')).toEqual({
      type: 'add_item',
      observationType: 'mai nha',
      heightM: 12,
      photoCount: 5,
    })
  })

  it('reads remove and update commands by position', () => {
    expect(parseItemUtterance('Xóa hạng mục thứ hai')).toEqual({ type: 'remove_item', itemIndex: 2 })
    expect(parseItemUtterance('Đổi hạng mục 1 cao 20 mét')).toMatchObject({ type: 'update_item', itemIndex: 1, heightM: 20 })
  })

  it('ignores consultation questions and sentences without an item word', () => {
    expect(parseItemUtterance('Thêm hạng mục có được không?')).toBeNull()
    expect(parseItemUtterance('Chọn dịch vụ giám sát rừng')).toBeNull()
  })

  it('asks for the quotation but not for the explanation of how it is built', () => {
    expect(parseItemUtterance('Báo giá hiện tại là bao nhiêu?')).toEqual({ type: 'read_quote' })
    expect(isQuoteQuestion('chi phi duoc tinh nhu the nao')).toBe(false)
  })
})

describe('runMimiItemTurn', () => {
  it('adds an item from a natural-language type, clamps photos to the catalog minimum and opens step 2', () => {
    const turn = runMimiItemTurn('Thêm hạng mục cột điện cao 15 mét 1 ảnh', formWith(), idleCtx)
    expect(turn).not.toBeNull()
    expect(turn!.ok).toBe(true)
    expect(turn!.openItemsStep).toBe(true)
    const [added] = turn!.nextForm.monitoringItems ?? []
    expect(added).toMatchObject({ observationTypeCode: 'POWER_TOWER', heightM: 15, photoCount: catalog.parameters.photoMin })
    expect(turn!.reply).toMatch(/Ghim điểm|Khoanh item/)
  })

  it('removes the item the customer names by position', () => {
    const turn = runMimiItemTurn('Xóa hạng mục 1', formWith([item()]), idleCtx)
    expect(turn!.ok).toBe(true)
    expect(turn!.nextForm.monitoringItems).toHaveLength(0)
  })

  it('reads the quotation from the preview state the wizard already holds', () => {
    const breakdown: ItemPricingBreakdown = {
      configVersion: 3,
      currency: 'VND',
      areaHa: 1,
      lines: [
        { code: 'DEPLOY', labelVi: 'Phí triển khai', labelEn: 'Deployment fee', quantity: 1, unitPrice: 11, amount: 11, level: 'ORDER' },
      ],
      orderLevelSubtotal: 11,
      itemSubtotals: [{ itemIndex: 1, subtotal: 22 }],
      subtotalBeforeVat: 33,
      vatConfirmed: false,
    }
    const ctx: MimiItemContext = { catalog, quote: { status: 'ready', breakdown, itemIds: ['i1'] }, lang: 'vi' }
    const turn = runMimiItemTurn('Báo giá hiện tại là bao nhiêu?', formWith([item()]), ctx)
    expect(turn!.ok).toBe(true)
    expect(turn!.nextForm).toEqual(formWith([item()]))
    expect(turn!.reply).toContain(formatVnd(33))
    expect(turn!.reply).toContain(formatVnd(11))
    expect(turn!.openItemsStep).toBe(false)
  })

  it('does not invent a total while the quotation is not ready', () => {
    const turn = runMimiItemTurn('Tạm tính bao nhiêu?', formWith([item()]), idleCtx)
    expect(turn!.reply).not.toMatch(/\d{4}/)
  })

  it('explains how the price is built using the catalog values, with no hidden costs', () => {
    const turn = runMimiItemTurn('Chi phí được tính như thế nào?', formWith(), idleCtx)
    expect(turn!.reply).toContain(formatVnd(catalog.parameters.deployFee))
    expect(turn!.reply).toMatch(/Manager/)
    expect(turn!.reply).toMatch(/VAT/)
  })

  it('returns null for sentences that are not item commands', () => {
    expect(runMimiItemTurn('Đặt lịch bay sáng mai', formWith(), idleCtx)).toBeNull()
  })
})

describe('splitContinuation', () => {
  it('splits a trailing "rồi tiếp tục" off an item command', () => {
    expect(splitContinuation('Đặt mô tả hạng mục 1 là kiểm tra mái rồi tiếp tục')).toEqual({
      text: 'Đặt mô tả hạng mục 1 là kiểm tra mái',
      continues: true,
    })
    expect(splitContinuation('thêm hạng mục mái nhà cao 12 mét, sang bước sau nhé.')).toEqual({
      text: 'thêm hạng mục mái nhà cao 12 mét',
      continues: true,
    })
  })

  it('leaves plain sentences and a bare "tiếp tục" alone', () => {
    expect(splitContinuation('thêm hạng mục mái nhà')).toEqual({ text: 'thêm hạng mục mái nhà', continues: false })
    expect(splitContinuation('tiếp tục')).toEqual({ text: 'tiếp tục', continues: false })
  })

  it('then parses the command without the tail leaking into the description', () => {
    const { text } = splitContinuation('Đặt mô tả hạng mục 1 là kiểm tra mái rồi tiếp tục')
    expect(parseItemUtterance(text)).toMatchObject({ type: 'update_item', itemIndex: 1, description: 'kiểm tra mái' })
  })
})

describe('clip descriptions said to MiMi', () => {
  const clips = (description: string, seconds = 30) => [{ seconds, description }]

  it('appends a described clip, with or without naming the item', () => {
    expect(parseItemUtterance('thêm clip 30 giây quay toàn cảnh mái')).toEqual({
      type: 'update_item', addClips: clips('quay toàn cảnh mái'),
    })
    expect(parseItemUtterance('Thêm clip 30 giây quay toàn cảnh mái cho hạng mục 2 nhé')).toEqual({
      type: 'update_item', itemIndex: 2, addClips: clips('quay toàn cảnh mái'),
    })
    expect(parseItemUtterance('add a 30 second clip filming the roof')).toEqual({
      type: 'update_item', addClips: clips('filming the roof'),
    })
  })

  it('keeps the description of a clip said while adding an item', () => {
    expect(parseItemUtterance('thêm hạng mục mái nhà cao 12 m, clip 45 giây quay mái từ hướng Bắc')).toMatchObject({
      type: 'add_item', observationType: 'mai nha', heightM: 12, clips: clips('quay mái từ hướng Bắc', 45),
    })
  })
})

describe('MiMi adds clips to an item', () => {
  it('appends to the clips already written and keeps descriptions when only durations change', () => {
    const start = formWith([item({ clips: [{ seconds: 20, description: 'cổng chính' }] })])
    const added = runMimiItemTurn('thêm clip 30 giây quay toàn cảnh mái', start, idleCtx)!
    expect(added.nextForm.monitoringItems![0].clips).toEqual([
      { seconds: 20, description: 'cổng chính' }, { seconds: 30, description: 'quay toàn cảnh mái' },
    ])
    const changed = runMimiItemTurn('đổi hạng mục 1 clip 40 giây', start, idleCtx)!
    expect(changed.nextForm.monitoringItems![0].clips).toEqual([{ seconds: 40, description: 'cổng chính' }])
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import type { CoverageAreaGeometry, FormState, MonitoringItemDraft } from '../../../lib/createOrder/types'
import { MonitoringSetupStep } from './MonitoringSetupStep'

vi.mock('./MonitoringAreaMap', () => import('../testFixtures/areaMapStub'))


const area: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [[[106.0, 10.0], [106.01, 10.0], [106.01, 10.01], [106.0, 10.01], [106.0, 10.0]]],
}
const catalog: ItemPricingCatalog = {
  configVersion: 1,
  currency: 'VND',
  parameters: {
    deployFee: 1, areaFreeHa: 1, areaStepHa: 1, areaStepPrice: 1, heightFreeM: 1, heightPricePerM: 1,
    heightMaxM: 50, photoPrice: 1, photoMin: 2, clipPrice: 1, clipBlockSeconds: 30, clipBlockPrice: 1,
  },
  observationTypes: [{ code: 'TOWER', nameVi: 'Cột', nameEn: 'Tower', basePrice: 1, description: '' }],
  difficultyLevels: [],
}

let items: MonitoringItemDraft[] = []

function Harness({ initial }: { initial: Partial<FormState> }) {
  const [form, setForm] = useState<FormState>({ ...createDefaultForm(), ...initial })
  const [list, setList] = useState<MonitoringItemDraft[]>([])
  items = list
  return (
    <MonitoringSetupStep
      form={form}
      errors={{}}
      update={(key, value) => setForm((current) => ({ ...current, [key]: value }))}
      items={list}
      onItemsChange={setList}
      catalog={catalog}
      catalogLoading={false}
      catalogError={false}
      onReloadCatalog={vi.fn()}
      quote={{ status: 'idle', breakdown: null, areaHa: null, itemIds: [], footprintAreaM2ById: {}, error: undefined, retry: vi.fn() }}
      showIssues={false}
    />
  )
}

const withArea: Partial<FormState> = { coverageArea: area, coverageAreaShape: 'POLYGON' }
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const toast = () => document.querySelector('.co-guide')?.textContent

beforeEach(() => {
  setLanguage('vi')
  items = []
})

describe('buttons pressed too early say what to do', () => {
  it.each(['Ghim điểm', 'Khoanh item'])('%s before there is an area', (name) => {
    render(<Harness initial={{}} />)
    click(name)
    expect(toast()).toBe('Vẽ vùng giám sát trước, sau đó mới ghim hoặc khoanh item.')
    expect(screen.getByRole('button', { name: 'Vẽ vùng giám sát' })).toHaveFocus()
  })

  it('add item before there is an area', () => {
    render(<Harness initial={{}} />)
    click(/Thêm item/)
    expect(toast()).toBe('Vẽ vùng giám sát trước.')
    expect(items).toHaveLength(0)
  })

  it('a shape before a location is chosen', () => {
    render(<Harness initial={{}} />)
    click('Vẽ vùng giám sát')
    fireEvent.click(document.querySelector<HTMLButtonElement>('.co-area-shape-options button')!)
    expect(toast()).toBe('Chọn vị trí giám sát trước khi vẽ vùng.')
    expect(document.getElementById('co-address')).toHaveFocus()
  })

  it('search without an address and confirm without coordinates', () => {
    const initial = { latitude: '', longitude: '' }
    render(<Harness initial={initial} />)
    fireEvent.click(document.querySelector<HTMLButtonElement>('.co-area-search-control button')!)
    expect(toast()).toBe('Nhập địa chỉ trước khi tìm.')
    fireEvent.click(document.querySelector<HTMLButtonElement>('.co-area-coordinate-fields button')!)
    expect(toast()).toBe('Nhập vĩ độ và kinh độ hợp lệ trước.')
    expect(document.querySelectorAll('.co-guide')).toHaveLength(1)
  })

  it('finish, remove last point and cancel with nothing drawn', () => {
    render(<Harness initial={withArea} />)
    click('Khoanh item')
    click(/Hoàn tất/)
    expect(toast()).toContain('cần ít nhất 3 đỉnh (đang có 0)')
    click(/Bỏ đỉnh cuối/)
    expect(toast()).toContain('Chưa có đỉnh nào để bỏ')
    click('Huỷ khoanh')
    expect(toast()).toContain('Chưa khoanh gì')
  })

  it('map undo, redo and delete with nothing to act on', () => {
    render(<Harness initial={{}} />)
    click('map-undo')
    expect(toast()).toBe('Chưa có thao tác vẽ nào để hoàn tác.')
    click('map-redo')
    expect(toast()).toBe('Chưa có thao tác nào để làm lại.')
    click('map-delete')
    expect(toast()).toBe('Chưa có vùng để xoá. Vẽ vùng giám sát trước.')
  })

  it('add clip at the limit', () => {
    render(<Harness initial={withArea} />)
    click(/Thêm item/)
    for (let i = 0; i < 20; i += 1) click(/Thêm clip/)
    click(/Thêm clip/)
    expect(toast()).toContain('tối đa 20 clip')
    expect(items[0].clipSeconds).toHaveLength(20)
  })
})

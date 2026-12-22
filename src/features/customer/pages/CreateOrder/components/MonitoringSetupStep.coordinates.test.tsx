import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { toOrderItems } from '../../../lib/createOrder/itemPricing'
import type { CoverageAreaGeometry, FormState, MonitoringItemDraft } from '../../../lib/createOrder/types'
import { map } from '../testFixtures/areaMapStub'
import { MonitoringSetupStep } from './MonitoringSetupStep'

vi.mock('./MonitoringAreaMap', () => import('../testFixtures/areaMapStub'))

const layer = () => map.layer!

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
const latitude = () => screen.getByLabelText<HTMLInputElement>('Vĩ độ', { selector: '[id^="item-coords"]' })
const longitude = () => screen.getByLabelText<HTMLInputElement>('Kinh độ', { selector: '[id^="item-coords"]' })
const vertex = (lng: number, lat: number) => act(() => layer().onDraftVertex([lng, lat]))

beforeEach(() => {
  setLanguage('vi')
  items = []
})

describe('item coordinates', () => {
  it('takes the clicked point of a pin and follows a moved pin', () => {
    render(<Harness initial={withArea} />)
    click('Ghim điểm')
    act(() => layer().onPickPin([106.0012345678, 10.0023456789]))
    expect(latitude()).toHaveValue('10.002346')
    expect(longitude()).toHaveValue('106.001235')
    click(/Dời ghim/)
    act(() => layer().onPickPin([106.005, 10.006]))
    expect(latitude()).toHaveValue('10.006000')
    expect(items).toHaveLength(1)
  })

  it('takes the first corner of an outline at once, keeps it when finished and sends it', () => {
    render(<Harness initial={withArea} />)
    click('Khoanh item')
    vertex(106.002, 10.002)
    expect(items).toHaveLength(1)
    expect(items[0].footprint).toBeNull()
    expect(latitude()).toHaveValue('10.002000')
    expect(longitude()).toHaveValue('106.002000')
    vertex(106.004, 10.002)
    vertex(106.004, 10.004)
    click(/Hoàn tất/)
    expect(items).toHaveLength(1)
    expect(items[0].footprint).not.toBeNull()
    expect(toOrderItems(items)[0]).toMatchObject({ pinLatitude: 10.002, pinLongitude: 106.002 })

    click(/Khoanh lại/)
    vertex(106.006, 10.006)
    expect(latitude()).toHaveValue('10.006000')
    click('Huỷ khoanh')
    expect(latitude()).toHaveValue('10.002000')
  })

  it('drops the untouched item when its first outline is discarded', () => {
    render(<Harness initial={withArea} />)
    click('Khoanh item')
    vertex(106.002, 10.002)
    click(/Bỏ đỉnh cuối/)
    expect(items).toHaveLength(0)
    vertex(106.002, 10.002)
    click('Ghim điểm')
    expect(items).toHaveLength(0)
  })

  it('accepts typed coordinates only inside the area', () => {
    render(<Harness initial={withArea} />)
    click(/Thêm item/)
    fireEvent.change(latitude(), { target: { value: '11' } })
    fireEvent.change(longitude(), { target: { value: '106.005' } })
    click('Đặt ghim tại tọa độ')
    expect(screen.getByText(/Ghim nằm ngoài khu vực giám sát/)).toBeInTheDocument()
    expect(items[0].pin).toBeNull()
    fireEvent.change(latitude(), { target: { value: '10.005' } })
    fireEvent.keyDown(latitude(), { key: 'Enter' })
    expect(items[0].pin).toEqual([106.005, 10.005])
  })
})

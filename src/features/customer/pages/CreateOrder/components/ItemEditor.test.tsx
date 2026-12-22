import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import type {
  CoverageAreaGeometry,
  MonitoringItemDraft,
} from '../../../lib/createOrder/types'
import { ItemEditor } from './ItemEditor'

beforeEach(() => setLanguage('vi'))
afterEach(() => act(() => setLanguage('vi')))

const area: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [
    [
      [106.0, 10.0],
      [106.01, 10.0],
      [106.01, 10.01],
      [106.0, 10.01],
      [106.0, 10.0],
    ],
  ],
}

const catalog: ItemPricingCatalog = {
  configVersion: 1,
  currency: 'VND',
  parameters: {
    deployFee: 1, areaFreeHa: 1, areaStepHa: 1, areaStepPrice: 1, heightFreeM: 1, heightPricePerM: 1,
    heightMaxM: 50, photoPrice: 1, photoMin: 2, clipPrice: 1, clipBlockSeconds: 30, clipBlockPrice: 1,
  },
  observationTypes: [
    { code: 'TOWER', nameVi: 'Cột', nameEn: 'Tower', basePrice: 1, description: '' },
    { code: 'ROOF', nameVi: 'Mái', nameEn: 'Roof', basePrice: 2, description: '' },
  ],
  difficultyLevels: [],
}

function item(patch: Partial<MonitoringItemDraft> = {}): MonitoringItemDraft {
  return {
    id: 'a', name: 'Cột 1', observationTypeCode: 'TOWER', heightM: 10, pin: [106.005, 10.005], footprint: null,
    monitoringDescription: 'Kiểm tra', referenceImageUrl: '', photoCount: 2, clips: [{ seconds: 30, description: '' }], ...patch,
  }
}

function renderEditor(items: MonitoringItemDraft[], extra: Partial<React.ComponentProps<typeof ItemEditor>> = {}) {
  const onPatch = vi.fn()
  render(
    <ItemEditor
      area={area}
      items={items}
      catalog={catalog}
      catalogLoading={false}
      catalogError={false}
      onReloadCatalog={vi.fn()}
      showIssues={false}
      selectedId="a"
      onSelect={vi.fn()}
      onPatch={onPatch}
      onRemove={vi.fn()}
      onAddItem={vi.fn()}
      onStartPin={vi.fn()}
      onStartFootprint={vi.fn()}
      footprintAreaM2ById={{}}
      {...extra}
    />,
  )
  return { onPatch }
}

describe('ItemEditor limits', () => {
  it('shows inline messages for name, description, photo and clip limits without a blocked continue', () => {
    renderEditor([
      item({
        name: 'x'.repeat(201),
        monitoringDescription: 'y'.repeat(2001),
        photoCount: 1001,
        clips: [{ seconds: 3601, description: '' }],
      }),
    ])
    expect(screen.getByText('Tên item tối đa 200 ký tự.')).toBeInTheDocument()
    expect(screen.getByText('Mô tả tối đa 2.000 ký tự.')).toBeInTheDocument()
    expect(screen.getByText('Mỗi item tối đa 1.000 ảnh.')).toBeInTheDocument()
    expect(screen.getByText('Mỗi clip dài tối đa 3.600 giây.')).toBeInTheDocument()
  })

  it('shows the clip-count message and stops adding clips at 20', () => {
    const { onPatch } = renderEditor([item({ clips: Array(20).fill({ seconds: 10, description: '' }) })])
    fireEvent.click(screen.getByRole('button', { name: /Thêm clip/ }))
    expect(onPatch).not.toHaveBeenCalled()
    expect(screen.getByText(/Xoá bớt clip trước khi thêm/)).toBeInTheDocument()
    expect(screen.queryByText('Mỗi item tối đa 20 clip.')).not.toBeInTheDocument()
  })

  it('flags 21 clips', () => {
    renderEditor([item({ clips: Array(21).fill({ seconds: 10, description: '' }) })])
    expect(screen.getByText('Mỗi item tối đa 20 clip.')).toBeInTheDocument()
  })

  it('refuses a 101st item and says why', () => {
    // Collapsed-free cards are heavy for role queries, so look the button up by its text.
    const many = Array.from({ length: 100 }, (_, i) => item({ id: `i${i}` }))
    const onAddItem = vi.fn()
    renderEditor(many, { selectedId: null, onAddItem })
    fireEvent.click(screen.getByText('Thêm item').closest('button')!)
    expect(onAddItem).not.toHaveBeenCalled()
    expect(screen.getByText(/Xoá bớt item trước khi thêm/)).toBeInTheDocument()
    expect(screen.getByText('Một đơn có tối đa 100 item.')).toBeInTheDocument()
  }, 30000)

  it('keeps the description required', () => {
    renderEditor([item({ monitoringDescription: '' })], { showIssues: true })
    expect(screen.getByText('Mô tả cần giám sát như thế nào.', { selector: '.iq-error' })).toBeInTheDocument()
  })
})

describe('ItemEditor keyboard access', () => {
  it('moves and selects the observation type with the arrow keys, with a single tab stop', () => {
    const { onPatch } = renderEditor([item({ observationTypeCode: 'TOWER' })])
    const [tower, roof] = screen.getAllByRole('radio')
    expect(tower).toHaveAttribute('tabindex', '0')
    expect(roof).toHaveAttribute('tabindex', '-1')
    tower.focus()
    fireEvent.keyDown(tower, { key: 'ArrowRight' })
    expect(onPatch).toHaveBeenLastCalledWith('a', { observationTypeCode: 'ROOF' })
    expect(roof).toHaveFocus()
    fireEvent.keyDown(roof, { key: 'ArrowLeft' })
    expect(onPatch).toHaveBeenLastCalledWith('a', { observationTypeCode: 'TOWER' })
    fireEvent.keyDown(tower, { key: 'ArrowLeft' })
    expect(onPatch).toHaveBeenLastCalledWith('a', { observationTypeCode: 'ROOF' }) // wraps
  })

  it('sets the pin from typed coordinates when they are inside the area', () => {
    const { onPatch } = renderEditor([item({ pin: null })])
    fireEvent.change(screen.getByLabelText('Vĩ độ'), { target: { value: '10.005' } })
    fireEvent.change(screen.getByLabelText('Kinh độ'), { target: { value: '106.005' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ghim tại tọa độ' }))
    expect(onPatch).toHaveBeenCalledWith('a', { pin: [106.005, 10.005] })
  })

  it('refuses coordinates outside the area or out of range, with a message', () => {
    const { onPatch } = renderEditor([item({ pin: null })])
    fireEvent.change(screen.getByLabelText('Vĩ độ'), { target: { value: '11' } })
    fireEvent.change(screen.getByLabelText('Kinh độ'), { target: { value: '106.005' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ghim tại tọa độ' }))
    expect(screen.getByText('Ghim nằm ngoài khu vực giám sát. Hãy đặt lại bên trong vùng.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Vĩ độ'), { target: { value: '95' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ghim tại tọa độ' }))
    expect(screen.getByText('Nhập vĩ độ (-90 đến 90) và kinh độ (-180 đến 180) hợp lệ.')).toBeInTheDocument()
    expect(onPatch).not.toHaveBeenCalled()
  })
})

describe('no price list yet', () => {
  it('shows a clear empty state and keeps "add item" clickable', () => {
    const onAddItem = vi.fn()
    renderEditor([], { catalog: null, catalogNotConfigured: true, onAddItem })
    const message = 'Chưa có bảng giá. Vui lòng liên hệ quản trị viên.'
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    fireEvent.click(screen.getByRole('button', { name: /Thêm/ }))
    expect(onAddItem).not.toHaveBeenCalled()
    expect(screen.getAllByText(message).length).toBeGreaterThan(1)
  })
})

describe('clip descriptions', () => {
  it('edits the description of one clip and counts its characters', () => {
    const { onPatch } = renderEditor([item({ clips: [{ seconds: 30, description: 'mái' }] })])
    const input = screen.getByRole('textbox', { name: 'Mô tả clip 1' })
    expect(input).toHaveAttribute('maxlength', '500')
    expect(input).toHaveAttribute('placeholder', 'Mô tả nội dung cần quay, ví dụ: quay toàn cảnh mái từ hướng Bắc')
    expect(screen.getByText('3/500')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'quay toàn cảnh mái' } })
    expect(onPatch).toHaveBeenCalledWith('a', { clips: [{ seconds: 30, description: 'quay toàn cảnh mái' }] })
  })
})

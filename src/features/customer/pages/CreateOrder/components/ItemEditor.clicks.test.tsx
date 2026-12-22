import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type { ItemPricingCatalog } from '../../../api/itemPricingApi'
import type { MonitoringItemDraft } from '../../../lib/createOrder/types'
import { ItemEditor } from './ItemEditor'

beforeEach(() => setLanguage('vi'))

const catalog = {
  parameters: { heightMaxM: 50, photoMin: 1, clipBlockSeconds: 30 },
  observationTypes: [],
} as unknown as ItemPricingCatalog

const item: MonitoringItemDraft = {
  id: 'a', name: 'Cột 1', observationTypeCode: '', heightM: null, pin: null, footprint: null,
  monitoringDescription: '', referenceImageUrl: '', photoCount: 1, clipSeconds: [],
}

function renderEditor(extra: Partial<React.ComponentProps<typeof ItemEditor>> = {}) {
  const handlers = { onRemove: vi.fn(), onAddItem: vi.fn(), onStartPin: vi.fn(), onStartFootprint: vi.fn() }
  render(
    <ItemEditor
      area={null} items={[item]} catalog={catalog} catalogLoading={false} catalogError={false}
      onReloadCatalog={vi.fn()} showIssues={false} selectedId="a" onSelect={vi.fn()} onPatch={vi.fn()}
      footprintAreaM2ById={{}} {...handlers} {...extra}
    />,
  )
  return handlers
}

describe('ItemEditor buttons pressed too early', () => {
  it.each([/Thêm item/, /Đặt ghim$/, /Khoanh vùng/, 'Đặt ghim tại tọa độ'])('%s asks for an area first', (name) => {
    const handlers = renderEditor()
    fireEvent.click(screen.getByRole('button', { name }))
    expect(screen.getByRole('alert')).toHaveTextContent('Vẽ vùng giám sát trước.')
    Object.values(handlers).forEach((handler) => expect(handler).not.toHaveBeenCalled())
  })

  it.each([/Xoá item/, /Thêm item/, /Đặt ghim$/])('%s explains that the order is being sent', (name) => {
    const handlers = renderEditor({ disabled: true })
    fireEvent.click(screen.getByRole('button', { name }))
    expect(screen.getByRole('alert')).toHaveTextContent('Đang gửi đơn, vui lòng đợi.')
    Object.values(handlers).forEach((handler) => expect(handler).not.toHaveBeenCalled())
  })
})

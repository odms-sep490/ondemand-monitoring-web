import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../../shared/i18n'
import { itemPricingApi, type ObservationTypeView } from '../../../../api/itemPricingApi'
import { AreaSuggestionSettingsSection } from './AreaSuggestionSettingsSection'

const types: ObservationTypeView[] = [
  { id: '1', code: 'DETAIL_INSPECTION', nameVi: 'Kiểm tra chi tiết', nameEn: 'Detail', description: null, basePrice: 1, active: true, sortOrder: 1 },
  { id: '2', code: 'SURFACE_COVERAGE', nameVi: 'Bao phủ bề mặt', nameEn: 'Surface', description: null, basePrice: 1, active: true, sortOrder: 2 },
]

beforeEach(() => setLanguage('vi'))
afterEach(() => vi.restoreAllMocks())

describe('AreaSuggestionSettingsSection', () => {
  it('lets the Admin switch suggestions and choose the type per kind of object', async () => {
    vi.spyOn(itemPricingApi, 'getAreaSuggestionSettings').mockResolvedValue({
      enabled: true,
      mapping: { BUILDING: 'DETAIL_INSPECTION', WATER: null },
    })
    const update = vi
      .spyOn(itemPricingApi, 'updateAreaSuggestionSettings')
      .mockImplementation(async (body) => body)
    render(<AreaSuggestionSettingsSection types={types} />)

    const building = await screen.findByLabelText('Loại quan sát gợi ý: Toà nhà')
    expect(building).toHaveValue('DETAIL_INSPECTION')
    const save = screen.getByRole('button', { name: 'Lưu cấu hình gợi ý' })
    expect(save).toBeDisabled()
    fireEvent.change(building, { target: { value: 'SURFACE_COVERAGE' } })
    fireEvent.click(screen.getByLabelText('Bật gợi ý đối tượng'))
    fireEvent.click(save)

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({ enabled: false, mapping: { BUILDING: 'SURFACE_COVERAGE', WATER: null } }),
    )
  })
})

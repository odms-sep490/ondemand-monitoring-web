import '@ant-design/v5-patch-for-react-19'
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { setLanguage } from '../../../../../shared/i18n'
import { ApiError } from '../../../../../shared/api/httpClient'
import { ObjectCatalogTab } from './ObjectCatalogTab'
import { catalogApi, type Catalog } from './catalog'

const catalog: Catalog = {
  version: 4,
  types: [
    {
      code: 'BUILDING',
      nameVi: 'Nhà',
      nameEn: 'Building',
      descriptionVi: '',
      descriptionEn: '',
      active: true,
      allowManual: true,
      icon: '🏢',
      color: '#112244',
      displayOrder: 1,
      minAreaM2: 20,
      warnAreaM2: 5,
      fields: [{ fieldCode: 'HEIGHT', required: true }],
    },
    {
      code: 'OTHER',
      nameVi: 'Khác',
      nameEn: 'Other',
      descriptionVi: '',
      descriptionEn: '',
      active: true,
      allowManual: true,
      icon: '📍',
      color: '#112244',
      displayOrder: 2,
      minAreaM2: 0,
      warnAreaM2: 1,
      fields: [],
    },
  ],
  fields: [
    {
      code: 'HEIGHT',
      nameVi: 'Chiều cao',
      nameEn: 'Height',
      kind: 'DECIMAL',
      active: true,
      minimum: 0,
      maximum: null,
      unit: 'm',
      options: [],
      hintVi: '',
      hintEn: '',
    },
  ],
  mappings: [
    { ruleCode: 'BUILDING', typeCode: 'BUILDING', priority: 10, active: true },
  ],
  relations: [],
  settings: {
    osmEnabled: true,
    partial: 50,
    almost: 90,
    coverage: 80,
    notice: 10,
    confirm: 50,
    duplicate: 90,
    objectLimit: 10,
    warnAt: 8,
    manualMin: 1,
    photosPerObject: 5,
    photosPerOrder: 30,
    photoMb: 10,
    totalMb: 100,
    fieldsPerType: 20,
  },
}
afterEach(() => {
  vi.restoreAllMocks()
})
async function mount() {
  vi.spyOn(catalogApi, 'list').mockResolvedValue(catalog)
  render(<ObjectCatalogTab />)
  await screen.findByText('BUILDING')
}
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
describe('Monitoring object catalog', () => {
  it('rejects inverted thresholds before updating settings', async () => {
    const save = vi.spyOn(catalogApi, 'save').mockResolvedValue(catalog)
    await mount()
    click('Giới hạn')
    click('Chỉnh sửa')
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByLabelText('Gần đầy đủ từ (%)')).toHaveValue('90')
    fireEvent.change(dialog.getByLabelText('Hiển thị từ (%)'), {
      target: { value: '95' },
    })
    click('Lưu thay đổi')
    expect(await dialog.findByText(/Kiểm tra thứ tự/)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })
  it('auto-calculates warnAt from objectLimit when saving settings', async () => {
    const save = vi
      .spyOn(catalogApi, 'save')
      .mockResolvedValue({ ...catalog, version: 5 })
    await mount()
    click('Giới hạn')
    click('Chỉnh sửa')
    const dialog = within(await screen.findByRole('dialog'))
    const warnInput = dialog.getByLabelText('Nhắc tự động khi đạt (80%)')
    expect(warnInput).toBeDisabled()
    expect(warnInput).toHaveValue('8')
    fireEvent.change(dialog.getByLabelText('Đối tượng mỗi đơn'), {
      target: { value: '15' },
    })
    await waitFor(() => expect(warnInput).toHaveValue('12'))
    click('Lưu thay đổi')
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(4, 'settings', {
        ...catalog.settings,
        objectLimit: 15,
        warnAt: 12,
      }),
    )
  })
  it('protects system types and previews required fields with unknown', async () => {
    await mount()
    expect(screen.queryByRole('button', { name: 'Xóa Khác' })).toBeNull()
    click('Xem trước Nhà')
    const preview = within(await screen.findByRole('dialog'))
    expect(preview.getByText('Chiều cao')).toBeInTheDocument()
    const height = preview.getByRole('spinbutton')
    expect(height).toBeEnabled()
    fireEvent.click(preview.getByText('Không rõ'))
    expect(height).toBeDisabled()
  })
  it('sends the expected version and ordered field bindings when editing', async () => {
    const save = vi
      .spyOn(catalogApi, 'save')
      .mockResolvedValue({ ...catalog, version: 5 })
    await mount()
    click('Sửa Nhà')
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByDisplayValue('Nhà'), {
      target: { value: 'Nhà phố' },
    })
    click('Lưu thay đổi')
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        4,
        'types',
        { ...catalog.types[0], nameVi: 'Nhà phố' },
        'BUILDING',
      ),
    )
    expect(await screen.findByText('Phiên bản 5')).toBeVisible()
  })
  it('preserves OSM mappings on relation save and handles stale configuration', async () => {
    const save = vi.spyOn(catalogApi, 'save').mockRejectedValue(
      new ApiError('conflict', {
        status: 409,
        method: 'PUT',
        path: '/rules',
      }),
    )
    await mount()
    click('Quan hệ')
    click('Chỉnh sửa')
    click('Lưu thay đổi')
    expect(await screen.findByText(/Cấu hình đã thay đổi/)).toBeInTheDocument()
    expect(save).toHaveBeenCalledWith(4, 'rules', {
      mappings: catalog.mappings,
      relations: [],
    })
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()
    click('Tải lại')
    await waitFor(() => expect(catalogApi.list).toHaveBeenCalledTimes(2))
  })
  it('renders English labels and submits a new reusable field', async () => {
    setLanguage('en')
    const save = vi.spyOn(catalogApi, 'save').mockResolvedValue(catalog)
    await mount()
    click('Field library')
    click('Add field')
    const dialog = within(await screen.findByRole('dialog'))
    for (const [label, value] of [
      ['Code', 'ROOF'],
      ['Vietnamese name', 'Mái'],
      ['English name', 'Roof'],
    ]) {
      fireEvent.change(dialog.getByLabelText(label), { target: { value } })
    }
    click('Save changes')
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        4,
        'fields',
        expect.objectContaining({
          code: 'ROOF',
          nameEn: 'Roof',
          kind: 'TEXT',
          unit: '',
          options: [],
        }),
        undefined,
      ),
    )
  })
})

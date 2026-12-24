import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import { ApiError } from '../../../../../../shared/api/httpClient'
import { itemPricingApi } from '../../../../api/itemPricingApi'
import { ItemPricingTab } from './ItemPricingTab'
import { CONFIG_V1, LEVEL_BASIC, LEVEL_HARD, LINE_CODE_INFOS, LINE_TEMPLATES, PARAMS, TYPE_ROOF } from './testFixtures'

afterEach(() => vi.restoreAllMocks())

function mockApi() {
  vi.spyOn(itemPricingApi, 'getConfig').mockResolvedValue({
    current: CONFIG_V1,
    versions: [CONFIG_V1],
  })
  vi.spyOn(itemPricingApi, 'getLineCodes').mockResolvedValue(LINE_CODE_INFOS)
  vi.spyOn(itemPricingApi, 'listObservationTypes').mockResolvedValue([TYPE_ROOF])
  vi.spyOn(itemPricingApi, 'listDifficultyLevels').mockResolvedValue([LEVEL_BASIC, LEVEL_HARD])
}

describe('ItemPricingTab', () => {
  it('shows loaded parameters, history and the live example', async () => {
    mockApi()
    render(<ItemPricingTab />)
    const deploy = await screen.findByLabelText(/^Phí triển khai/)
    expect(deploy).toHaveValue(CONFIG_V1.deployFee)
    expect(screen.getByText('Đang áp dụng phiên bản v1')).toBeInTheDocument()
    expect(screen.getByText('Lịch sử phiên bản')).toBeInTheDocument()
    // 100 deploy + 40 area + 200 base + 45 height + 20 photos + 14 clips + 22 duration
    await waitFor(() => expect(screen.getByTestId('ip-example-total')).toBeInTheDocument())
    const total = screen.getByTestId('ip-example-total').textContent ?? ''
    expect(total.replace(/\D/g, '')).toBe('441')

    fireEvent.change(screen.getByLabelText(/^Phí triển khai/), { target: { value: '150' } })
    await waitFor(() =>
      expect((screen.getByTestId('ip-example-total').textContent ?? '').replace(/\D/g, '')).toBe('491'),
    )
  })

  it('blocks saving without a note and shows validation errors', async () => {
    mockApi()
    const create = vi.spyOn(itemPricingApi, 'createConfigVersion')
    render(<ItemPricingTab />)
    fireEvent.change(await screen.findByLabelText(/^Phí triển khai/), { target: { value: '-5' } })
    expect(await screen.findAllByText('Phải lớn hơn hoặc bằng 0.')).not.toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }))
    expect(create).not.toHaveBeenCalled()
    expect(screen.queryByTestId('ip-diff')).not.toBeInTheDocument()
  })

  it('confirms with a diff and then creates the new version', async () => {
    mockApi()
    const create = vi
      .spyOn(itemPricingApi, 'createConfigVersion')
      .mockResolvedValue({ ...CONFIG_V1, configVersion: 2 })
    render(<ItemPricingTab />)
    fireEvent.change(await screen.findByLabelText(/^Phí triển khai/), { target: { value: '150' } })
    fireEvent.change(screen.getByLabelText(/Ghi chú thay đổi/), { target: { value: 'Raise fee' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }))

    const diff = await screen.findByTestId('ip-diff')
    expect(within(diff).getByText('Phí triển khai')).toBeInTheDocument()
    expect(within(diff).queryByText('Giá mỗi ảnh')).not.toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận lưu' }))
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        ...PARAMS,
        deployFee: 150,
        changeNote: 'Raise fee',
        lineTemplates: LINE_TEMPLATES,
        supplementary: {
          deployFee: null,
          areaStepPrice: null,
          heightPricePerM: null,
          photoPrice: null,
          clipPrice: null,
          clipBlockPrice: null,
        },
        depositPercent: null,
      }),
    )
  })

  it('inserts a placeholder chip at the cursor and renders the example', async () => {
    mockApi()
    render(<ItemPricingTab />)
    const card = await screen.findByTestId('ip-template-CLIPS')
    const spec = within(card).getByLabelText('Quy cách (VI)') as HTMLTextAreaElement
    fireEvent.change(spec, { target: { value: 'Quay:  hết' } })
    spec.focus()
    spec.setSelectionRange(6, 6)
    fireEvent.click(await within(card).findByRole('button', { name: '{clipDescriptions}' }))
    expect(spec).toHaveValue('Quay: {clipDescriptions} hết')
    expect(spec.selectionStart).toBe('Quay: {clipDescriptions}'.length)
    expect(screen.getByTestId('ip-preview-CLIPS')).toHaveTextContent(
      'Quay: 1) Toàn cảnh mái nhà; 2) Bay dọc tường phía Đông hết',
    )
  })

  it('blocks saving while a template has an unknown placeholder or a stray brace', async () => {
    mockApi()
    const create = vi.spyOn(itemPricingApi, 'createConfigVersion')
    render(<ItemPricingTab />)
    const card = await screen.findByTestId('ip-template-DEPLOY')
    await within(card).findByRole('button', { name: '{amount}' })
    const spec = within(card).getByLabelText('Quy cách (VI)')
    fireEvent.change(spec, { target: { value: '{typeName}' } })
    expect(within(card).getByText('Biến không hợp lệ: {typeName}')).toBeInTheDocument()
    fireEvent.change(spec, { target: { value: 'còn {' } })
    expect(within(card).getByText('Dấu ngoặc nhọn không đúng cú pháp.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Ghi chú thay đổi/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }))
    expect(create).not.toHaveBeenCalled()
    expect(screen.queryByTestId('ip-diff')).not.toBeInTheDocument()
  })

  it('lists template changes in the confirm dialog and saves them trimmed', async () => {
    mockApi()
    const create = vi
      .spyOn(itemPricingApi, 'createConfigVersion')
      .mockResolvedValue({ ...CONFIG_V1, configVersion: 2 })
    render(<ItemPricingTab />)
    const card = await screen.findByTestId('ip-template-DEPLOY')
    fireEvent.change(within(card).getByLabelText('Quy cách (VI)'), {
      target: { value: ' Một lần mỗi đơn ' },
    })
    fireEvent.change(screen.getByLabelText(/Ghi chú thay đổi/), { target: { value: 'Text' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }))
    const diff = await screen.findByTestId('ip-diff')
    expect(diff).toHaveTextContent('Thay đổi nhãn & quy cách')
    expect(diff).toHaveTextContent('Số lượng {quantity}')
    expect(diff).toHaveTextContent('Một lần mỗi đơn')
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận lưu' }))
    await waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0][0].lineTemplates.DEPLOY.specTemplateVi).toBe('Một lần mỗi đơn')
  })

  it('shows in the history whether a version changed the templates', async () => {
    mockApi()
    const changed = {
      ...LINE_TEMPLATES,
      DEPLOY: { ...LINE_TEMPLATES.DEPLOY, labelVi: 'Khác' },
    }
    vi.spyOn(itemPricingApi, 'getConfig').mockResolvedValue({
      current: { ...CONFIG_V1, id: 'c3', configVersion: 3, lineTemplates: changed },
      versions: [
        { ...CONFIG_V1, id: 'c3', configVersion: 3, lineTemplates: changed },
        { ...CONFIG_V1, id: 'c2', configVersion: 2, active: false },
        { ...CONFIG_V1, active: false, lineTemplates: {} },
      ],
    })
    render(<ItemPricingTab />)
    expect(await screen.findByText('Đã đổi 1 dòng')).toBeInTheDocument()
    expect(screen.getByText('Có mẫu lần đầu')).toBeInTheDocument()
  })

  it('shows the server field errors on their inputs until they are edited', async () => {
    mockApi()
    vi.spyOn(itemPricingApi, 'createConfigVersion').mockRejectedValue(
      new ApiError('Dữ liệu không hợp lệ', {
        status: 400,
        method: 'POST',
        path: '/api/admin/item-pricing/config',
        errors: {
          'lineTemplates.PHOTOS.unitVi': 'Đơn vị bị từ chối',
          deployFee: 'Phí bị từ chối',
        },
      }),
    )
    render(<ItemPricingTab />)
    const deploy = await screen.findByLabelText(/^Phí triển khai/)
    fireEvent.change(deploy, { target: { value: '150' } })
    fireEvent.change(screen.getByLabelText(/Ghi chú thay đổi/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận lưu' }))

    const card = screen.getByTestId('ip-template-PHOTOS')
    const unit = within(card).getByLabelText('Đơn vị (VI)')
    await waitFor(() => expect(unit).toHaveAttribute('aria-invalid', 'true'))
    expect(within(card).getByText('Đơn vị bị từ chối')).toBeInTheDocument()
    expect(screen.getByText('Phí bị từ chối')).toBeInTheDocument()
    await waitFor(() => expect(unit).toHaveFocus())

    fireEvent.change(unit, { target: { value: 'tấm' } })
    expect(within(card).queryByText('Đơn vị bị từ chối')).not.toBeInTheDocument()
    expect(screen.getByText('Phí bị từ chối')).toBeInTheDocument()
  })

  it('shows an error state with retry when the config fails to load', async () => {
    vi.spyOn(itemPricingApi, 'getConfig').mockRejectedValue(new Error('boom'))
    vi.spyOn(itemPricingApi, 'listObservationTypes').mockResolvedValue([])
    vi.spyOn(itemPricingApi, 'listDifficultyLevels').mockResolvedValue([])
    render(<ItemPricingTab />)
    expect(await screen.findAllByText('Không tải được cấu hình giá.')).not.toHaveLength(0)
  })

  it('creates an observation type through the inline row', async () => {
    mockApi()
    const create = vi.spyOn(itemPricingApi, 'createObservationType').mockResolvedValue(TYPE_ROOF)
    render(<ItemPricingTab />)
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm loại quan sát' }))
    fireEvent.change(screen.getByLabelText('Mã'), { target: { value: 'wall' } })
    fireEvent.change(screen.getByLabelText('Tên (VI)'), { target: { value: 'Tường' } })
    fireEvent.change(screen.getByLabelText('Tên (EN)'), { target: { value: 'Wall' } })
    fireEvent.change(screen.getByLabelText('Giá cơ bản (₫)'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        code: 'WALL',
        nameVi: 'Tường',
        nameEn: 'Wall',
        description: null,
        basePrice: 30,
        supplementaryBasePrice: null,
        sortOrder: null,
      }),
    )
  })

  it('keeps the default difficulty level from being deactivated', async () => {
    mockApi()
    render(<ItemPricingTab />)
    expect(await screen.findByRole('button', { name: 'Ngừng Cơ bản' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Ngừng Khó' })).toBeEnabled()
  })
  it('edits supplementary rates and the deposit, shows them in the diff and sends them', async () => {
    mockApi()
    const create = vi
      .spyOn(itemPricingApi, 'createConfigVersion')
      .mockResolvedValue({ ...CONFIG_V1, configVersion: 2 })
    render(<ItemPricingTab />)
    const photo = await screen.findByLabelText('Giá bổ sung: Giá mỗi ảnh')
    expect(photo.getAttribute('placeholder')).toContain('Như giá gốc')
    fireEvent.change(photo, { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Giá bổ sung: Phí triển khai'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText(/Tỷ lệ đặt cọc/), { target: { value: '150' } })
    expect(await screen.findByText('Phải từ 1 đến 100, tối đa 2 chữ số thập phân.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Tỷ lệ đặt cọc/), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText(/Ghi chú thay đổi/), { target: { value: 'Giá bổ sung' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phiên bản mới' }))

    const diff = await screen.findByTestId('ip-diff')
    expect(within(diff).getByText('Giá bổ sung: Giá mỗi ảnh')).toBeInTheDocument()
    expect(within(diff).getByText('Tỷ lệ đặt cọc')).toBeInTheDocument()
    expect(within(diff).getByText('40%')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận lưu' }))
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          supplementary: expect.objectContaining({ photoPrice: 3, deployFee: 40, clipPrice: null }),
          depositPercent: 40,
        }),
      ),
    )
  })
})

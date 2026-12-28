import { afterEach, expect, it } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DynamicFields } from './DynamicFields'
import type { Item, Selection } from './draft'

afterEach(cleanup)

function HeightForm({ showErrors = false }: { showErrors?: boolean }) {
  const [item, set] = useState<Item>({
    id: 'one',
    name: 'Nhà A',
    typeCode: 'BUILDING',
    geometry: null,
    shape: 'POLYGON',
    description: '',
    answers: {},
  })
  const catalog = {
    types: [{ code: 'BUILDING', fields: [{ fieldCode: 'HEIGHT', required: true }] }],
    fields: [
      {
        code: 'HEIGHT',
        kind: 'DECIMAL',
        nameVi: 'Chiều cao ước tính',
        nameEn: 'Estimated height',
        unit: 'm',
        minimum: 0,
        maximum: 120,
        options: [],
      },
    ],
  } as unknown as Selection
  return (
    <>
      <DynamicFields
        item={item}
        catalog={catalog}
        patch={(delta) => set({ ...item, ...delta })}
        tr={(vi) => vi}
        showErrors={showErrors}
      />
      <output>{JSON.stringify(item.answers)}</output>
    </>
  )
}

const answers = () => JSON.parse(screen.getByRole('status').textContent || '{}')

it('renders red required stars, omits Unknown on height, and validates upper bound', () => {
  const { container } = render(<HeightForm showErrors />)
  expect(screen.getByText('Tên đối tượng')).toBeInTheDocument()
  expect(screen.getByText('Mô tả')).toBeInTheDocument()
  expect(screen.getByText('Chiều cao ước tính (m)')).toBeInTheDocument()
  expect(screen.queryByText('Không rõ')).toBeNull()
  expect(container.querySelectorAll('.od-required-star')).toHaveLength(3)
  expect(screen.queryByText('Đặc điểm đối tượng')).not.toBeInTheDocument()
  expect(
    screen.getByText('Vui lòng nhập mô tả đối tượng cần thực hiện.'),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Vui lòng nhập chiều cao ước tính để phục vụ xin phép bay.'),
  ).toBeInTheDocument()

  const heightInput = screen.getByLabelText('Chiều cao ước tính (m)')
  fireEvent.change(heightInput, { target: { value: '150' } })
  expect(answers().HEIGHT).toEqual({ unknown: false, value: 150 })
  expect(
    screen.getByText('Chiều cao ước tính quá lớn (tối đa 120 m).'),
  ).toBeInTheDocument()

  fireEvent.change(heightInput, { target: { value: '18' } })
  expect(answers().HEIGHT).toEqual({ unknown: false, value: 18 })
  expect(
    screen.queryByText('Chiều cao ước tính quá lớn (tối đa 120 m).'),
  ).toBeNull()
})

it('renders required estimated height on WHOLE_AREA as well', () => {
  const wholeCatalog = {
    types: [{ code: 'WHOLE_AREA', fields: [{ fieldCode: 'HEIGHT', required: true }] }],
    fields: [
      {
        code: 'HEIGHT',
        kind: 'DECIMAL',
        nameVi: 'Chiều cao ước tính',
        nameEn: 'Estimated height',
        unit: 'm',
        minimum: 0,
        maximum: 120,
        options: [],
      },
    ],
  } as unknown as Selection
  const wholeItem: Item = {
    id: 'whole',
    name: 'Toàn khu vực',
    typeCode: 'WHOLE_AREA',
    geometry: null,
    shape: 'WHOLE_AREA',
    description: 'Giám sát toàn khu vực',
    answers: {},
  }
  render(
    <DynamicFields
      item={wholeItem}
      catalog={wholeCatalog}
      patch={() => {}}
      tr={(vi) => vi}
      showErrors
    />,
  )
  expect(screen.getByText('Tên khu vực')).toBeInTheDocument()
  expect(screen.getByLabelText('Chiều cao ước tính (m)')).toBeInTheDocument()
  expect(
    screen.getByText('Vui lòng nhập chiều cao ước tính để phục vụ xin phép bay.'),
  ).toBeInTheDocument()
})

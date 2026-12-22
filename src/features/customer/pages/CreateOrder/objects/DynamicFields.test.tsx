import { afterEach, expect, it } from 'vitest'
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DynamicFields } from './DynamicFields'
import type { Item, Selection } from './draft'

afterEach(cleanup)

function Fields({ single = false }: { single?: boolean }) {
  const code = single ? 'INDUSTRY' : 'VEHICLE'
  const [item, set] = useState<Item>({
    id: 'one',
    name: 'A',
    typeCode: single ? 'INDUSTRIAL' : 'PARKING',
    geometry: null,
    shape: 'POLYGON',
    description: '',
    answers: {},
  })
  const catalog = {
    types: [{ code: item.typeCode, fields: [{ fieldCode: code }] }],
    fields: [
      {
        code,
        kind: single ? 'SINGLE' : 'MULTIPLE',
        nameVi: 'Loại',
        options: (single ? ['Factory', 'Warehouse'] : ['Cars', 'Trucks']).map(
          (name, i) => ({ code: 'V' + i, nameVi: name, nameEn: name }),
        ),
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
      />
      <output>{JSON.stringify(item.answers)}</output>
    </>
  )
}
const click = (text: string) => fireEvent.click(screen.getByText(text))
const answers = () => JSON.parse(screen.getByRole('status').textContent || '{}')
it('keeps vehicle selections as codes and clears them when unknown is selected', () => {
  render(<Fields />)
  click('Cars')
  click('Trucks')
  expect(answers().VEHICLE.value).toEqual(['V0', 'V1'])
  click('Cars')
  expect(answers().VEHICLE.value).toEqual(['V1'])
  click('Không rõ')
  expect(answers().VEHICLE).toEqual({ unknown: true, value: null })
  click('Trucks')
  click('Trucks')
  expect(answers()).toEqual({})
})
it('replaces one illustrated choice without changing the single-value payload', () => {
  render(<Fields single />)
  click('Factory')
  click('Warehouse')
  expect(answers().INDUSTRY).toEqual({ unknown: false, value: 'V1' })
  click('Warehouse')
  expect(answers()).toEqual({})
})

import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../shared/i18n'
import type { ItemPricingCatalog } from '../customer/api/itemPricingApi'
import type { CoverageAreaGeometry } from '../customer/lib/createOrder/types'
import { emptyExtraWork } from './extraWork'
import { ExtraWorkFields } from './ExtraWorkFields'

vi.mock('../customer/pages/CreateOrder/components/MonitoringAreaMap', () => ({ MonitoringAreaMap: () => null }))

const area: CoverageAreaGeometry = {
  type: 'Polygon',
  coordinates: [[[106.7, 10.7], [106.71, 10.7], [106.71, 10.71], [106.7, 10.71], [106.7, 10.7]]],
}

const catalog = {
  configVersion: 1,
  currency: 'VND',
  parameters: { heightMaxM: 120, heightFreeM: 10, photoMin: 1, clipBlockSeconds: 30 },
  observationTypes: [{ code: 'ROOF', nameVi: 'Mái nhà', nameEn: 'Roof', basePrice: 123456 }],
  difficultyLevels: [
    { code: 'BASIC', nameVi: 'Cơ bản', nameEn: 'Basic', coefficient: 1 },
    { code: 'HARD', nameVi: 'Khó', nameEn: 'Hard', coefficient: 2 },
  ],
} as unknown as ItemPricingCatalog

function Harness() {
  const [work, setWork] = useState(emptyExtraWork)
  return (
    <ExtraWorkFields
      work={work}
      onChange={setWork}
      orderItems={[]}
      area={area}
      catalog={catalog}
      catalogLoading={false}
      catalogError={false}
      onReloadCatalog={() => {}}
      withDifficulty
    />
  )
}

beforeEach(() => setLanguage('vi'))

describe('ExtraWorkFields new items', () => {
  it('only offers pinning and outlining, hides current list prices and asks for a difficulty reason', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Thêm hạng mục mới' }))
    const toolbar = screen.getByRole('toolbar')
    expect(toolbar.querySelectorAll('button.ms-mode')).toHaveLength(2)
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Thêm item/ }))
    expect(screen.getByRole('radio', { name: /Mái nhà/ })).toBeInTheDocument()
    expect(screen.queryByText(/123\.456/)).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Độ khó của/), { target: { value: 'HARD' } })
    expect(screen.getByLabelText(/^Lý do độ khó của/)).toBeInTheDocument()
  })
})

describe('ExtraWorkFields area expansion', () => {
  it('seeds the drawing with the current area, offers area tools and shows the hectare change', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mở rộng vùng giám sát' }))
    expect(screen.getByRole('toolbar').querySelectorAll('button.ms-mode')).toHaveLength(3)
    expect(screen.getByText(/Diện tích: (\S+) ha → \1 ha/)).toBeInTheDocument()
    expect(screen.getByText('Khu vực mới phải rộng hơn khu vực hiện tại.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Mở rộng vùng giám sát' }))
    expect(screen.queryByText(/Diện tích:/)).not.toBeInTheDocument()
  })
})

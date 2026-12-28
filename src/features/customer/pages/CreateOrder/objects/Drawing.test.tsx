import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Drawing } from './Drawing'
import type { Body, Item, Selection } from './draft'
import { circleCoverageArea } from '../../../lib/createOrder/coverageGeometry'

vi.mock('../components/MonitoringAreaMap', () => ({
  MonitoringAreaMap: (props: {
    areaShape: string
    radiusM: number
    onAreaChange: (
      g: ReturnType<typeof circleCoverageArea>,
      center: [number, number],
    ) => void
  }) => (
    <button
      type="button"
      data-testid="mock-map"
      data-shape={props.areaShape}
      data-radius={props.radiusM}
      onClick={() =>
        props.onAreaChange(
          circleCoverageArea([106.81, 10.84], props.radiusM),
          [106.81, 10.84],
        )
      }
    >
      map
    </button>
  ),
}))

afterEach(cleanup)

const body = {
  area: {
    coverageArea: {
      type: 'Polygon',
      coordinates: [
        [
          [106.8, 10.83],
          [106.82, 10.83],
          [106.82, 10.85],
          [106.8, 10.85],
          [106.8, 10.83],
        ],
      ],
    },
    coverageAreaShape: 'POLYGON',
    coverageAreaCenter: null,
    radiusM: 500,
    address: 'TP.HCM',
  },
  objects: [],
} as unknown as Body

const catalog = {
  types: [
    {
      code: 'INFRASTRUCTURE',
      nameVi: 'Hạ tầng kỹ thuật',
      nameEn: 'Infrastructure',
      allowManual: true,
      warnAreaM2: 1,
      fields: [],
    },
  ],
  fields: [],
  settings: { manualMin: 1 },
} as unknown as Selection

describe('Drawing point pin mode', () => {
  it('defaults to 5m safety radius, updates geometry when radius changes, and submits as CIRCLE', () => {
    const added: Item[] = []
    render(
      <Drawing
        body={body}
        catalog={catalog}
        tr={(vi) => vi}
        add={(item) => added.push(item)}
        cancel={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByText('Chấm điểm'))
    const mapBtn = screen.getByTestId('mock-map')
    expect(mapBtn).toHaveAttribute('data-shape', 'CIRCLE')
    expect(mapBtn).toHaveAttribute('data-radius', '5')

    const radiusInput = screen.getByLabelText('Bán kính an toàn (m)')
    expect(radiusInput).toHaveValue('5')

    fireEvent.click(mapBtn)
    expect(screen.getByText(/Bán kính 5 m ·/)).toBeInTheDocument()

    fireEvent.change(radiusInput, { target: { value: '8' } })
    expect(screen.getByTestId('mock-map')).toHaveAttribute('data-radius', '8')
    expect(screen.getByText(/Bán kính 8 m ·/)).toBeInTheDocument()

    fireEvent.click(screen.getByText('Thêm đối tượng'))
    expect(added).toHaveLength(1)
    expect(added[0].shape).toBe('CIRCLE')
    expect(added[0].geometry).toBeTruthy()
  })
})

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Relations } from './Relations'
import type { Body, Item, Pair } from './draft'

afterEach(cleanup)
function display(coverage: number, parentId?: string) {
  const item = { id: 'pitch', name: 'Sân bóng' } as Item
  const area = { id: 'area', name: 'Trường', parentId } as Item
  const body = { objects: [item, area] } as Body
  const pair = {
    a: 'area',
    b: 'pitch',
    onB: coverage,
    onA: 0.1,
    relation: coverage === 1 ? 'CONTAINS' : 'OVERLAPS',
    decision: 'ALLOW',
    signature: 'pair',
    iou: 0.1,
  } as Pair
  render(
    <Relations
      body={body}
      item={item}
      report={{ pairs: [pair], zones: [], split: [] }}
      patch={vi.fn()}
      reason={vi.fn()}
      tr={(vi) => vi}
    />,
  )
}
it('shows a containing area only for a fully enclosed object', () => {
  display(0.2)
  expect(screen.queryByRole('combobox')).toBeNull()
  cleanup()
  display(1)
  expect(screen.getByRole('combobox')).toBeInTheDocument()
})
it('does not offer a circular parent', () => {
  display(1, 'pitch')
  expect(screen.queryByRole('combobox')).toBeNull()
})

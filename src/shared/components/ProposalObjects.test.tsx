import { it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ProposalObjects, type Group } from './ProposalObjects'
const split: Group = {
  id: 'g',
  kind: 'SPLIT',
  sources: ['o'],
  name: 'Sân',
  code: 'OTHER',
  reason: 'Ba khu vực',
  parts: 3,
  axis: 'X',
}
it('shows lineage without editing the original and removes a group only from the draft', () => {
  const edit = vi.fn()
  const props = {
    scope: 's',
    path: 'p',
    area: '{}',
    objects: [{ label: 'Sân cũ', value: 'o' }],
    groups: [split],
    i: 0,
  }
  const { rerender } = render(<ProposalObjects {...props} />)
  expect(screen.getByText(/Sân cũ/)).toBeTruthy()
  expect(screen.queryByText('Bỏ thay đổi')).toBeNull()
  rerender(<ProposalObjects {...props} edit={edit} />)
  fireEvent.click(screen.getByText('Bỏ thay đổi'))
  expect(edit).toHaveBeenCalledWith([])
  expect(props.groups).toEqual([split])
  cleanup()
})

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { ScheduleCard } from './ScheduleCard'

describe('ScheduleCard custom time', () => {
  it('lets the customer choose a range using preferredTimeId', () => {
    const update = vi.fn()
    const { rerender } = render(
      <ScheduleCard form={createDefaultForm()} errors={{}} update={update} preferredTimes={[]} />,
    )
    fireEvent.change(screen.getByLabelText(/Khung giờ ưu tiên/), { target: { value: 'CUSTOM' } })
    expect(update).toHaveBeenCalledWith('preferredTimeId', 'CUSTOM:-')

    rerender(<ScheduleCard form={{ ...createDefaultForm(), preferredTimeId: 'CUSTOM:09:15-' }}
      errors={{}} update={update} preferredTimes={[]} />)
    fireEvent.change(screen.getByLabelText('Giờ kết thúc'), { target: { value: '10:45' } })
    expect(update).toHaveBeenCalledWith('preferredTimeId', 'CUSTOM:09:15-10:45')
  })
})

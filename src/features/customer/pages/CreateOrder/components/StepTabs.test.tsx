import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { StepTabs } from './StepTabs'

const labels = {
  1: 'Một',
  2: 'Hai',
  3: 'Ba (đã gộp vào bước Hai)',
  4: 'Bốn',
  5: 'Năm',
  6: 'Sáu',
} as const

describe('StepTabs', () => {
  it('keeps steps already reached clickable after going back', () => {
    const onSelect = vi.fn()
    render(
      <StepTabs step={4} reached={5} labels={labels} onSelect={onSelect} />,
    )
    const tabs = screen.getAllByRole('button')
    expect(tabs).toHaveLength(5)
    expect(tabs[2]).toBeEnabled()
    expect(tabs[3]).toBeEnabled()
    expect(tabs[4]).toHaveAttribute('aria-disabled', 'true')
    expect(tabs[0]).toHaveAccessibleName('Một — đã hoàn tất')
    expect(tabs[2]).toHaveAccessibleName('Bốn — đang thực hiện')
    expect(tabs[3]).toHaveAccessibleName('Năm — chưa thực hiện')
    // Positions are 1..5; the retired id 3 is not a tab.
    expect(tabs.slice(2).map((tab) => tab.querySelector('.co-tab-num')?.textContent)).toEqual(['3', '4', '5'])
    fireEvent.click(tabs[3])
    expect(onSelect).toHaveBeenCalledWith(5)
  })

  it('does not jump past the furthest reached step and explains why instead', () => {
    const onSelect = vi.fn()
    const onLocked = vi.fn()
    render(<StepTabs step={2} reached={4} labels={labels} onSelect={onSelect} onLocked={onLocked} />)
    const tabs = screen.getAllByRole('button')
    expect(tabs[2]).not.toHaveAttribute('aria-disabled')
    expect(tabs[3]).toHaveAttribute('aria-disabled', 'true')
    expect(tabs[4]).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(tabs[4])
    expect(onSelect).not.toHaveBeenCalled()
    expect(onLocked).toHaveBeenCalledWith(6, expect.stringContaining('bước'))
  })
})

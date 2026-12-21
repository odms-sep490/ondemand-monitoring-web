import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import { MonitoringSetupStep } from './MonitoringSetupStep'

beforeEach(() => setLanguage('vi'))

function renderStep() {
  return render(
    <MonitoringSetupStep
      form={createDefaultForm()}
      errors={{}}
      update={vi.fn()}
      services={[]}
      servicesLoading={false}
      items={[]}
      onItemsChange={vi.fn()}
      catalog={null}
      catalogLoading={false}
      catalogError={false}
      onReloadCatalog={vi.fn()}
      quote={{ status: 'idle', breakdown: null, areaHa: null, itemIds: [], footprintAreaM2ById: {}, error: undefined, retry: vi.fn() }}
      showIssues={false}
    />,
  )
}

describe('MonitoringSetupStep toolbar accessibility', () => {
  it('keeps unavailable tools focusable, explains why with visible text and aria-describedby', () => {
    renderStep()
    const pin = screen.getByRole('button', { name: 'Ghim điểm' })
    expect(pin).toHaveAttribute('aria-disabled', 'true')
    expect(pin).not.toBeDisabled()
    const help = document.getElementById(pin.getAttribute('aria-describedby') ?? '')
    expect(help).toHaveTextContent('Vẽ vùng giám sát trước, sau đó mới ghim hoặc khoanh item.')
    expect(help).toBeVisible()
    fireEvent.click(pin)
    expect(pin).toHaveAttribute('aria-pressed', 'false')
  })

  it('uses a roving tabindex and arrow/Home/End keys across the tools', () => {
    renderStep()
    const toolbar = screen.getByRole('toolbar', { name: 'Công cụ trên bản đồ' })
    const tools = Array.from(toolbar.querySelectorAll<HTMLButtonElement>('button.ms-mode'))
    expect(tools).toHaveLength(4)
    expect(tools.filter((tool) => tool.tabIndex === 0)).toHaveLength(1)
    const start = tools.find((tool) => tool.tabIndex === 0)!
    start.focus()
    fireEvent.keyDown(start, { key: 'ArrowRight' })
    expect(tools[(tools.indexOf(start) + 1) % 4]).toHaveFocus()
    expect(tools.filter((tool) => tool.tabIndex === 0)).toHaveLength(1)
    fireEvent.keyDown(document.activeElement!, { key: 'End' })
    expect(tools[3]).toHaveFocus()
    fireEvent.keyDown(tools[3], { key: 'ArrowRight' })
    expect(tools[0]).toHaveFocus()
    fireEvent.keyDown(tools[0], { key: 'ArrowLeft' })
    expect(tools[3]).toHaveFocus()
    fireEvent.keyDown(tools[3], { key: 'Home' })
    expect(tools[0]).toHaveFocus()
  })
})

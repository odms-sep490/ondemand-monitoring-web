import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { setLanguage } from '../i18n'
import { OrderWorkflowPanel } from './OrderWorkflowPanel'
import { workflowStages, type OrderWorkflow } from '../lib/orderWorkflow'

const waiting: OrderWorkflow = {
  stage: 'WAITING_CUSTOMER_RESPONSE',
  status: 'NEEDS_INFO',
  responsibleRole: 'CUSTOMER',
  orderVersion: 8,
  workflowVersion: 3,
  primaryAction: 'RESPOND',
  availableActions: ['RESPOND', 'CANCEL'],
}
afterEach(cleanup)

it('renders all nine stage names without assuming rights from stage', () => {
  setLanguage('vi')
  const { rerender, container } = render(<OrderWorkflowPanel />)
  expect(container.childElementCount).toBe(0)
  expect(Object.keys(workflowStages)).toHaveLength(9)
  for (const stage of Object.keys(workflowStages) as OrderWorkflow['stage'][]) {
    rerender(
      <OrderWorkflowPanel
        workflow={{ ...waiting, stage, availableActions: [] }}
      />,
    )
    expect(screen.getByText(workflowStages[stage][0])).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  }
})

it('keeps writes disabled until an action handler is connected', () => {
  setLanguage('vi')
  const { rerender } = render(<OrderWorkflowPanel workflow={waiting} />)
  expect(
    screen
      .getByRole('button', { name: 'Bổ sung thông tin' })
      .hasAttribute('disabled'),
  ).toBe(true)
  const run = vi.fn()
  rerender(<OrderWorkflowPanel workflow={waiting} onAction={run} />)
  fireEvent.click(screen.getByRole('button'))
  expect(run).toHaveBeenCalledWith('RESPOND', waiting)
  rerender(
    <OrderWorkflowPanel
      workflow={waiting}
      onAction={run}
      error="ACCESS_DENIED"
    />,
  )
  expect(screen.getByText(/không có quyền/)).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
  rerender(
    <OrderWorkflowPanel
      workflow={waiting}
      onAction={run}
      error="CONCURRENT_UPDATE"
    />,
  )
  expect(screen.getByText(/tải lại/)).toBeTruthy()
  expect(run).toHaveBeenCalledTimes(1)
})

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import { RuntimePreflightItemRow } from '../components/RuntimePreflightItemRow'

describe('RuntimePreflightItemRow', () => {
  beforeEach(() => setLanguage('vi'))

  it('keeps checklist keys out of the displayed item copy', () => {
    render(
      <RuntimePreflightItemRow
        def={{
          key: 'battery_health',
          label: 'Pin máy bay',
          detail: 'Dung lượng và tình trạng pin theo dữ liệu thiết bị',
          code: 'battery_health',
        }}
        state={{ result: 'ok' }}
        manual={false}
        updating={false}
        onUpdate={vi.fn()}
      />,
    )

    expect(screen.getByText('Pin máy bay')).toBeTruthy()
    expect(
      screen.getByText('Dung lượng và tình trạng pin theo dữ liệu thiết bị'),
    ).toBeTruthy()
    expect(screen.queryByText(/_/)).toBeNull()
  })
})

it('prefills measured battery but waits for staff to edit and explicitly save', async () => {
  const onUpdate = vi.fn().mockResolvedValue(undefined)
  render(
    <RuntimePreflightItemRow
      def={{
        key: 'battery_health',
        code: 'battery_health',
        label: 'Pin',
        detail: 'Pin',
      }}
      state={{ result: null }}
      manual
      updating={false}
      onUpdate={onUpdate}
      suggestion={{ measuredValue: '96' }}
    />,
  )
  const input = screen.getByRole('spinbutton')
  expect(input).toHaveValue(96)
  expect(onUpdate).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: '94' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận pin' }))
  await waitFor(() =>
    expect(onUpdate).toHaveBeenCalledWith(
      'battery_health',
      'PASSED',
      expect.any(String),
      '94',
    ),
  )
})
it('allows a confirmed result to be corrected manually', async () => {
  const onUpdate = vi.fn().mockResolvedValue(undefined)
  render(
    <RuntimePreflightItemRow
      def={{
        key: 'battery_health',
        code: 'battery_health',
        label: 'Pin',
        detail: 'Pin',
      }}
      state={{ result: 'ok', measuredValue: '96%' }}
      manual
      updating={false}
      onUpdate={onUpdate}
    />,
  )
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '92' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận pin' }))
  await waitFor(() =>
    expect(onUpdate).toHaveBeenCalledWith(
      'battery_health',
      'PASSED',
      expect.any(String),
      '92',
    ),
  )
})

it('keeps only the original result buttons, preselects telemetry and allows staff to change it', async () => {
  const onUpdate = vi.fn().mockResolvedValue(undefined)
  render(
    <RuntimePreflightItemRow
      def={{
        key: 'camera_health',
        code: 'camera_health',
        label: 'Camera',
        detail: 'Camera',
      }}
      state={{ result: null }}
      manual
      updating={false}
      onUpdate={onUpdate}
      suggestion={{ measuredValue: 'frame', result: 'ok' }}
    />,
  )
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.queryByText('Ghi nhận thực tế')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Đạt' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(onUpdate).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Không đạt' }))
  expect(screen.getByRole('button', { name: 'Không đạt' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const reason = screen.getByRole('textbox')
  fireEvent.change(reason, { target: { value: 'Camera bị mờ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }))
  await waitFor(() =>
    expect(onUpdate).toHaveBeenCalledWith(
      'camera_health',
      'FAILED',
      'Camera bị mờ',
      'frame',
    ),
  )
})
it('does not select either result for a physical inspection without telemetry', () => {
  render(
    <RuntimePreflightItemRow
      def={{
        key: 'airframe_inspection',
        code: 'airframe_inspection',
        label: 'Thân máy bay',
        detail: 'Thân máy bay',
      }}
      state={{ result: null }}
      manual
      updating={false}
      onUpdate={vi.fn()}
    />,
  )
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Đạt' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  expect(screen.getByRole('button', { name: 'Không đạt' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

it('keeps direct decisions unavailable when the workflow is read-only', () => {
  render(
    <RuntimePreflightItemRow
      def={{ key: 'camera_health', code: 'camera_health', label: 'Camera', detail: 'Camera' }}
      state={{ result: 'ok' }} manual allowEditing={false} updating={false} onUpdate={vi.fn()} />,
  )
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.getByText('Đạt')).toBeInTheDocument()
})

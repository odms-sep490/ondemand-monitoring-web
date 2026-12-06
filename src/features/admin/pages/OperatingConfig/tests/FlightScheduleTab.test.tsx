import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { setLanguage } from '../../../../../shared/i18n'
import { adminApi } from '../../../api/adminApi'
import { FlightScheduleTab } from '../components/FlightScheduleTab'

afterEach(() => vi.restoreAllMocks())

describe('FlightScheduleTab', () => {
  it('loads and saves the minimum flight booking notice', async () => {
    setLanguage('vi')
    let configuredDays = 7
    vi.spyOn(adminApi, 'getFlightScheduleSettings').mockImplementation(async () => ({
      minimumNoticeDays: configuredDays,
    }))
    const update = vi.spyOn(adminApi, 'updateFlightScheduleSettings').mockImplementation(async (days) => {
      configuredDays = days
      return { minimumNoticeDays: days }
    })

    render(<FlightScheduleTab />)
    const input = await screen.findByRole('spinbutton', { name: 'Số ngày đặt trước tối thiểu' })
    await waitFor(() => expect(input).toHaveValue(7))

    fireEvent.change(input, { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith(12))
    await waitFor(() => expect(input).toHaveValue(12))
  })
})

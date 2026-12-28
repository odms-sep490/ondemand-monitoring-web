import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { env } from '../../../../../config/env'
import { OperatingConfigPage } from '../OperatingConfigPage'
import { useMockTransport } from '../tests/helpers'
import { catalogApi } from './catalog'

useMockTransport()
const initial = env.objectsAdminEnabled
afterEach(() => {
  Object.assign(env, { objectsAdminEnabled: initial })
  vi.restoreAllMocks()
})

it('does not expose the tab or fetch data when the admin flag is disabled', () => {
  Object.assign(env, { objectsAdminEnabled: false })
  const list = vi.spyOn(catalogApi, 'list')
  render(<OperatingConfigPage />)
  expect(screen.queryByRole('tab', { name: 'Đối tượng giám sát' })).toBeNull()
  expect(list).not.toHaveBeenCalled()
})

it('loads the catalog only after selecting its tab when enabled', async () => {
  Object.assign(env, { objectsAdminEnabled: true })
  const list = vi
    .spyOn(catalogApi, 'list')
    .mockRejectedValue(new Error('offline'))
  render(<OperatingConfigPage />)
  expect(list).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('tab', { name: 'Đối tượng giám sát' }))
  expect(
    await screen.findByText('Không tải được cấu hình đối tượng.'),
  ).toBeInTheDocument()
  expect(list).toHaveBeenCalledTimes(1)
})

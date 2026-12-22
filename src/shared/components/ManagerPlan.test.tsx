import { afterEach, it, expect, vi } from 'vitest'
vi.mock('./ScopeHistory', () => ({ ScopeHistory: () => null }))
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { resetHttpTransport, setHttpTransport } from '../api/httpClient'
import { ManagerPlan } from './ManagerPlan'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('saves a proposal against the submitted scope without showing private notes in preview', async () => {
  setLanguage('vi')
  let saved: unknown
  setHttpTransport(async (_, init) => {
    const request = JSON.parse(String(init?.body ?? '{}'))
    if (init?.method === 'PUT') saved = request
    return Response.json({
      success: true,
      data: {
        scope: 's',
        fields: [{ key: 'address', label: 'A', original: 'Old', limit: 500 }],
        checkpoints: [],
        draft: {
          version: saved ? 1 : 0,
          impact: 'MATERIAL',
          body: request.body ?? { internal: 'private', changes: [] },
        },
      },
    })
  })
  render(<ManagerPlan id="o" scope="s" />)
  fireEvent.click(screen.getByText('Soạn phương án'))
  fireEvent.change(await screen.findByLabelText('Giá trị đề xuất'), {
    target: { value: 'New' },
  })
  fireEvent.change(screen.getByLabelText('Lý do thay đổi'), {
    target: { value: 'Site visit' },
  })
  await waitFor(
    () =>
      expect(saved).toMatchObject({
        version: 0,
        scope: 's',
        body: {
          changes: [{ field: 'address', value: 'New', reason: 'Site visit' }],
        },
      }),
    { timeout: 3000 },
  )
  fireEvent.click(screen.getByText('Khách xem'))
  expect(screen.queryByDisplayValue('private')).toBeNull()
  expect(screen.getByText('Old → New')).toBeTruthy()
})

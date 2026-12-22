import { afterEach, expect, it } from 'vitest'
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { OrderSupplements } from './OrderSupplements'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('locks a submitted field and leaves other questions editable', async () => {
  setLanguage('vi')
  const field = {
    id: 'a',
    number: 1,
    label: 'Địa chỉ',
    version: 2,
    priority: 'REQUIRED',
    type: 'CORRECTION',
    question: 'Địa điểm?',
    due: new Date().toISOString(),
    state: 'OPEN',
  }
  let sent: unknown
  setHttpTransport(async (_, init) => {
    if (init?.body) sent = JSON.parse(String(init.body))
    return Response.json({
      success: true,
      data: {
        scope: 'scope1',
        canIssue: false,
        fields: [
          sent ? { ...field, state: 'SENT', reply: 'Q9' } : field,
          { ...field, id: 'b', label: 'Sân' },
        ],
      },
    })
  })
  render(<OrderSupplements id="o" manager={false} />)
  fireEvent.click(screen.getByText('Phiếu bổ sung'))
  fireEvent.change(await screen.findByLabelText('Địa chỉ'), {
    target: { value: 'Q9' },
  })
  fireEvent.click(screen.getAllByText('Gửi phản hồi')[0])
  await waitFor(() => expect(screen.queryByLabelText('Địa chỉ')).toBeNull())
  expect(sent).toEqual({
    field: 'a',
    scope: 'scope1',
    version: 2,
    text: 'Q9',
    action: 'SUBMIT',
  })
  expect(screen.getByLabelText('Sân')).toBeTruthy()
  expect(screen.queryByText('Thu hồi')).toBeNull()
})

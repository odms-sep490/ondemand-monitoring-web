import { afterEach, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { apiRequest } from '../api/httpClient'
import { setLanguage } from '../i18n'
import { ChecklistHistory, compareItems } from './ChecklistHistory'
vi.mock('../api/httpClient', () => ({ apiRequest: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
const item = {
  id: '1',
  key: 'a',
  title: 'Mặt ngoài',
  images: 3,
  videos: 0,
  sources: [],
}
it('compares immutable keys instead of revision rows or titles', () => {
  const second = { ...item, key: 'b', id: '2' }
  expect(
    compareItems(
      [
        { ...item, id: '3' },
        { ...second, id: '4', images: 5 },
      ],
      [item, second],
    ).map((x) => x.state),
  ).toEqual(['same', 'changed'])
  expect(compareItems([second], [item]).map((x) => x.state)).toEqual([
    'added',
    'removed',
  ])
})
it('loads legacy history only on demand and compares earlier versions without writes', async () => {
  setLanguage('vi')
  const api = vi.mocked(apiRequest)
  api.mockResolvedValueOnce([{ revision: 2 }, { revision: 1 }])
  const detail = { revision: 2, items: [item], requests: [], lineage: [] }
  api
    .mockResolvedValueOnce(detail)
    .mockResolvedValueOnce(detail)
    .mockResolvedValueOnce({
      ...detail,
      revision: 1,
      items: [{ ...item, images: 1 }],
    })
  render(<ChecklistHistory order="order" legacy />)
  expect(screen.getByText('Phạm vi theo đơn')).toBeTruthy()
  expect(api).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Lịch sử checklist'))
  expect(await screen.findByText(/Mặt ngoài/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/So sánh với/), {
    target: { value: '1' },
  })
  expect(await screen.findByText('Thay đổi')).toBeTruthy()
  expect(
    api.mock.calls.every(
      ([url, args]) =>
        url.startsWith('/api/orders/order/checklist-history') && !args?.method,
    ),
  ).toBe(true)
})

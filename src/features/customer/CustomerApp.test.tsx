import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'

import { parseCustomerRoute } from './routes'

import { resetMockDb } from '../../mocks/db'
import '../../mocks/index'
import { setLanguage } from '../../shared/i18n'
import { CustomerApp } from './CustomerApp'

beforeEach(() => {
  resetMockDb()
  window.location.hash = '#portal/customer'
})
afterEach(() => {
  resetMockDb()
  vi.restoreAllMocks()
})

describe('CustomerApp', () => {
  it('renders the Vietnamese orders landing page', async () => {
    render(<CustomerApp />)
    expect((await screen.findAllByText('Đơn của tôi')).length).toBeGreaterThan(0)
  })

  it('renders the English orders landing page when language is switched', async () => {
    render(<CustomerApp />)
    await screen.findAllByText('Đơn của tôi')
    act(() => setLanguage('en'))
    expect((await screen.findAllByText('My orders')).length).toBeGreaterThan(0)
  })

  it('routes the customer notification bookmark to the notification center', async () => {
    window.location.hash = '#portal/customer/notifications'
    render(<CustomerApp />)
    expect(
      await screen.findByRole('heading', { name: 'Thông báo' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Thông báo' }),
    ).toBeInTheDocument()
    expect(parseCustomerRoute('#portal/customer/notifications')).toEqual({
      screen: 'notifications',
    })
  })
})

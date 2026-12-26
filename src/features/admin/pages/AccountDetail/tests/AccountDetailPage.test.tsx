import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import {
  resetHttpTransport,
  setHttpTransport,
} from '../../../../../shared/api/httpClient'
import { resetMockDb } from '../../../../../mocks/db'
import { mockFetch } from '../../../../../mocks'
import '../../../../../mocks/index'
import { setLanguage } from '../../../../../shared/i18n'
import { AccountDetailPage } from '../AccountDetailPage'

beforeEach(() => {
  setLanguage('vi')
  resetMockDb()
  setHttpTransport(mockFetch)
})
afterEach(() => {
  resetMockDb()
  resetHttpTransport()
})

describe('AccountDetailPage', () => {
  it('renders the vietnamese section title', async () => {
    render(<AccountDetailPage accountId="mock-admin-truong" />)
    await waitFor(() =>
      expect(screen.getByText('Thông tin tài khoản')).toBeTruthy(),
    )
  })

  it('requires confirmation before locking and allows cancellation', async () => {
    render(<AccountDetailPage accountId="mock-admin-truong" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Khóa tài khoản' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByText('Huỷ'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('button', { name: 'Khóa tài khoản' })).toBeEnabled()
  })

  it('renders the english section title when language is switched', async () => {
    render(<AccountDetailPage accountId="mock-admin-truong" />)
    await waitFor(() =>
      expect(screen.getByText('Thông tin tài khoản')).toBeTruthy(),
    )
    act(() => setLanguage('en'))
    expect(screen.getByText('Account information')).toBeTruthy()
  })

  it('opens the shared user modal from the edit button', async () => {
    render(<AccountDetailPage accountId="mock-admin-truong" />)
    fireEvent.click(await screen.findByText('Chỉnh sửa'))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(
      (await screen.findAllByText('long.truong@odms.vn')).length,
    ).toBeGreaterThan(0)
  })
})

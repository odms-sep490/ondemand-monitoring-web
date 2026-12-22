import { setLanguage } from '../../../../../shared/i18n'
import { useState } from 'react'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { orderPolicyApi } from '../../../api/orderPolicyApi'
import { createDefaultForm } from '../../../lib/createOrder/draftStorage'
import type { FormState } from '../../../lib/createOrder/types'
import { orderPolicyFixture } from '../testFixtures/orderPolicyFixture'
import { AgreementSection } from './AgreementSection'

function Form({ restored = false }: { restored?: boolean }) {
  const [form, setForm] = useState<FormState>({
    ...createDefaultForm(),
    termsAccepted: restored,
  })
  return (
    <>
      <AgreementSection
        form={form}
        errors={{}}
        update={(key, value) =>
          setForm((previous) => ({ ...previous, [key]: value }))
        }
      />
      <output data-testid="consent">
        {JSON.stringify(form.policyConsent)}
      </output>
    </>
  )
}
beforeEach(() =>
  vi.spyOn(orderPolicyApi, 'current').mockResolvedValue(orderPolicyFixture),
)
afterEach(() => {
  vi.restoreAllMocks()
  setLanguage('vi')
})

describe('order policy agreement', () => {
  it('starts unchecked and exposes both readable documents', async () => {
    render(<Form />)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
    expect(
      screen.getByRole('button', { name: 'Chính sách xử lý dữ liệu' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeDisabled()
  })
  it('reading and closing a document does not automatically accept it', async () => {
    render(<Form />)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Điều khoản sử dụng' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('1. Phạm vi dịch vụ')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: 'Tải PDF' }),
    ).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })
  it('records version, hash and language only after a checkbox action', async () => {
    render(<Form />)
    await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('checkbox')).toBeChecked()
    expect(
      JSON.parse(screen.getByTestId('consent').textContent ?? '{}'),
    ).toEqual({
      version: orderPolicyFixture.version,
      contentHash: orderPolicyFixture.contentHash,
      locale: 'vi',
    })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByTestId('consent')).toBeEmptyDOMElement()
  })
  it('blocks acceptance while policies are unavailable and supports retry', async () => {
    vi.mocked(orderPolicyApi.current)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(orderPolicyFixture)
    render(<Form />)
    const reload = await screen.findByRole('button', {
      name: 'Tải lại tài liệu',
    })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(screen.getByText(/Bấm "Tải lại tài liệu" trước/)).toBeInTheDocument()
    fireEvent.click(reload)
    await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
    expect(screen.getByRole('checkbox')).not.toBeDisabled()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })
  it('does not trust a restored or programmatically prechecked flag without policy consent', async () => {
    render(<Form restored />)
    await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(screen.getByTestId('consent')).toBeEmptyDOMElement()
  })
  it('requires renewed consent when the server policy changes', async () => {
    render(<Form />)
    await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('checkbox')).toBeChecked()
    vi.mocked(orderPolicyApi.current).mockResolvedValue({
      ...orderPolicyFixture,
      version: '2026-12-07',
      contentHash: 'b'.repeat(64),
    })
    await act(async () => {
      window.dispatchEvent(new Event('odms:order-policy-changed'))
    })
    await waitFor(() => expect(screen.getByRole('checkbox')).not.toBeChecked())
    expect(screen.getByTestId('consent')).toBeEmptyDOMElement()
  })
  it('shows the English documents and requires renewed consent after a language switch', async () => {
    render(<Form />)
    await screen.findByRole('button', { name: 'Điều khoản sử dụng' })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('checkbox')).toBeChecked()
    await act(async () => setLanguage('en'))
    expect(
      await screen.findByRole('button', { name: 'Terms of service' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })
})

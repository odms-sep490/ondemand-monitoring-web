import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { setLanguage } from '../../../../../shared/i18n'
import type { DashboardFinance } from '../../../types/dashboard'
import { DashboardFinancePanel } from '../components/DashboardFinancePanel'

const finance = {
  cashFlow: [],
  recentTransactions: [
    { id: 'p-1', type: 'SUPPLEMENTARY', amount: 90_000, occurredAt: '2026-12-01T00:00:00Z', orderCode: 'ORD-1' },
  ],
} as unknown as DashboardFinance

describe('DashboardFinancePanel', () => {
  it.each([
    ['vi', 'Thanh toán bổ sung'],
    ['en', 'Supplementary payment'],
  ] as const)('labels supplementary payments (%s)', (lang, label) => {
    setLanguage(lang)
    render(<DashboardFinancePanel finance={finance} />)
    expect(screen.getAllByText(label).length).toBeGreaterThan(0)
  })
})

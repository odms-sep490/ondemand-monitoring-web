import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { setLanguage } from '../../shared/i18n'
import { OperatorSidebar } from './OperatorSidebar'
import { parseOperatorRoute } from './routes'

beforeEach(() => setLanguage('vi'))
afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('unified staff navigation', () => {
  it('hides technical, device, and profile links from grouped navigation', () => {
    render(<OperatorSidebar route={{ screen: 'missions' }} />)
    expect(screen.getByRole('link', { name: /^Nhiệm vụ của tôi/ })).toHaveClass(
      'odm-opr-navi',
    )
    expect(screen.getByRole('link', { name: 'Hỗ trợ khách hàng' })).toHaveClass(
      'odm-opr-navi',
    )
    expect(screen.queryByRole('link', { name: 'Tổng quan kỹ thuật' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Thiết bị' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Hồ sơ và chứng chỉ' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Password|mật khẩu/ })).toBeNull()
  })
  it('routes support and technical screens through the staff workspace', () => {
    expect(parseOperatorRoute('#portal/staff/support')).toEqual({
      screen: 'support',
    })
    expect(parseOperatorRoute('#portal/staff/technical/devices')).toEqual({
      screen: 'devices',
    })
    expect(parseOperatorRoute('#portal/staff/technical/maintenance')).toEqual({
      screen: 'maintenance',
    })
    expect(parseOperatorRoute('#portal/staff/profile')).toEqual({
      screen: 'profile',
    })
  })
})

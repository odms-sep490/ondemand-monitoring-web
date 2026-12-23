import { initialsOf } from './initialsOf'
import { DownOutlined, LogoutOutlined, SlidersOutlined } from '@ant-design/icons'
import { Avatar, Button, Divider, Dropdown, theme } from 'antd'
import { useState } from 'react'

import { useI18n } from '../../i18n'
import { useAuthSession } from '../../../features/auth/hooks/useAuthSession'
import { useProfileSync } from '../../../features/user/api/profileSync'
import { logout } from '../../../features/auth/api/logout'
import { logoutButtonMessages } from '../../../features/auth/components/LogoutButton.messages'

import './portalUserMenu.css'

/** Shared avatar menu for the customer, manager and staff portal headers. */
export function PortalUserMenu({
  fallbackName,
  profileHref = '#profile',
}: {
  fallbackName: string
  profileHref?: string
}) {
  const { t } = useI18n(logoutButtonMessages)
  const { token } = theme.useToken()
  const [pending, setPending] = useState(false)
  const [open, setOpen] = useState(false)
  const {user} = useAuthSession()
  useProfileSync()
  const name = user?.fullName?.trim() || fallbackName

  const handleLogout = async () => {
    setPending(true)
    try {
      await logout()
    } finally {
      setPending(false)
    }
  }

  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      autoFocus
      popupRender={() => (
        <div
          className="portal-account-panel"
          style={{
            background: token.colorBgElevated,
            color: token.colorText,
            borderColor: token.colorBorderSecondary,
            boxShadow: token.boxShadowSecondary,
          }}
        >
          <div className="portal-account-info">
            <strong>{name}</strong>
            {user?.email && <span style={{ color: token.colorTextSecondary }}>{user.email}</span>}
          </div>
          <Divider style={{ margin: '4px 0 6px' }} />
          <Button
            type="text"
            block
            href={profileHref}
            icon={<SlidersOutlined style={{ color: 'var(--account-accent)' }} />}
            onClick={() => setOpen(false)}
          >
            {t.settings}
          </Button>
          <Button
            type="text"
            block
            icon={<LogoutOutlined style={{ color: 'var(--account-danger)' }} />}
            loading={pending}
            onClick={handleLogout}
          >
            {pending ? t.loggingOut : t.logout}
          </Button>
        </div>
      )}
    >
      <button
        type="button"
        className="portal-account-trigger"
        aria-label={name}
        aria-expanded={open}
        style={{
          color: token.colorText,
          '--account-hover': token.colorFillTertiary,
          '--account-focus': token.colorPrimary,
        } as React.CSSProperties}
      >
        <Avatar
          size={36}
          src={user?.avatarUrl}
          style={{ color: 'var(--account-accent)', background: token.colorPrimaryBg, fontWeight: 600 }}
        >
          {initialsOf(name)}
        </Avatar>
        <span className="portal-account-name" title={name}>{name}</span>
        <DownOutlined aria-hidden="true" style={{ color: token.colorTextSecondary }} />
      </button>
    </Dropdown>
  )
}

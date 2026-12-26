import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import { Breadcrumb, Button, Layout } from 'antd'

import { PortalPreferences } from '../../../../shared/components/portal/PortalPreferences'
import { useI18n } from '../../../../shared/i18n'
import { systemOperatorLayoutMessages } from '../../SystemOperatorLayout.messages'
import { SystemOperatorUserMenu } from './SystemOperatorUserMenu'

type Props = {
  breadcrumb: string
  collapsed: boolean
  dark: boolean
  onToggleSider: () => void
  onToggleTheme: () => void
}

export function SystemOperatorHeader({
  breadcrumb,
  collapsed,
  dark,
  onToggleSider,
  onToggleTheme,
}: Props) {
  const { t } = useI18n(systemOperatorLayoutMessages)
  return (
    <Layout.Header className="mgr-header">
      <div className="mgr-header-left">
        <Button
          type="text"
          className="mgr-icon-btn"
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          aria-label={collapsed ? t.openMenu : t.closeMenu}
          onClick={onToggleSider}
        />
        <Breadcrumb
          items={[
            {
              title: <a href="#portal/staff/technical">{t.roleLabel}</a>,
            },
            { title: breadcrumb },
          ]}
        />
      </div>
      <div className="mgr-header-right">
        <PortalPreferences
          dark={dark}
          label={t.toggleTheme}
          onToggle={onToggleTheme}
        />
        <SystemOperatorUserMenu />
      </div>
    </Layout.Header>
  )
}

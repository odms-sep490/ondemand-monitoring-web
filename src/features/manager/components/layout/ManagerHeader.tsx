import { HeaderSearch } from '../../../../shared/components/portal/GlobalSearch'
import {
  CustomerServiceOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { Breadcrumb, Button, Input, Layout } from 'antd'

import { PortalPreferences } from '../../../../shared/components/portal/PortalPreferences'
import { useI18n } from '../../../../shared/i18n'
import { managerLayoutMessages } from '../../ManagerLayout.messages'
import { managerHref } from '../../routes'
import { UserMenu } from './UserMenu'
import { NotificationBell } from '../../../notifications/NotificationBell'

type Props = {
  breadcrumb: string
  collapsed: boolean
  dark: boolean
  onToggleSider: () => void
  onToggleTheme: () => void
}

export function ManagerHeader({
  breadcrumb,
  collapsed,
  dark,
  onToggleSider,
  onToggleTheme,
}: Props) {
  const { t } = useI18n(managerLayoutMessages)
  return (
    <Layout.Header className="mgr-header">
      <div className="mgr-header-left">
        <Button
          type="text"
          className="mgr-icon-btn"
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          aria-label={collapsed ? t.openNav : t.closeNav}
          onClick={onToggleSider}
        />
        <Breadcrumb
          items={[
            {
              title: (
                <a href={managerHref({ screen: 'dashboard' })}>{t.manager}</a>
              ),
            },
            { title: breadcrumb },
          ]}
        />
      </div>
      <div className="mgr-header-right">
        <HeaderSearch>
          <Input
            className="mgr-search"
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
          />
        </HeaderSearch>
        <Button
          href="#portal/manager/support"
          type="default"
          className="mgr-support-btn"
          icon={<CustomerServiceOutlined />}
          aria-label={t.sidebar.supportButton}
        >
          <span className="mgr-support-label">{t.sidebar.supportButton}</span>
        </Button>
        <NotificationBell role="MANAGER" />
        <PortalPreferences
          dark={dark}
          label={t.toggleTheme}
          onToggle={onToggleTheme}
        />
        <UserMenu />
      </div>
    </Layout.Header>
  )
}

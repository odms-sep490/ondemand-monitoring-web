import type { ReactNode } from 'react'
import { EditOutlined } from '@ant-design/icons'
import { Avatar, Button } from 'antd'
import { initialsOf } from '../../../../../shared/components/portal/initialsOf'
import { useI18n } from '../../../../../shared/i18n'
import {
  PageHeader,
  StatusBadge,
  toUiTone,
} from '../../../../../shared/components/ui'
import { RoleBadge } from '../../../components/common/RoleBadge'
import { getAccountStatusMeta } from '../../../lib/accountStatus'
import type { AdminAccountDetail } from '../../../types/accounts'
import { accountHeaderMessages } from './AccountHeader.messages'

export function AccountHeader({
  account,
  back,
  onEdit,
}: {
  account: AdminAccountDetail
  back?: ReactNode
  onEdit: () => void
}) {
  const { t, lang } = useI18n(accountHeaderMessages)
  const status = getAccountStatusMeta(account.status, lang)
  return (
    <PageHeader
      back={back}
      title={
        <>
          <Avatar
            className="ad-avatar"
            aria-hidden="true"
            src={account.avatarUrl || undefined}
          >
            {initialsOf(account.fullName.trim() || account.email)}
          </Avatar>
          {account.fullName}
        </>
      }
      subtitle={
        <>
          <span className="ad-email">{account.email}</span>
          <span className="ad-badges">
            <RoleBadge role={account.role} />
            <StatusBadge tone={toUiTone(status.tone)}>
              {status.label}
            </StatusBadge>
          </span>
        </>
      }
      actions={
        <Button
          type="primary"
          icon={<EditOutlined aria-hidden />}
          onClick={onEdit}
        >
          {t.edit}
        </Button>
      }
    />
  )
}

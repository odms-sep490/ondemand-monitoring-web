import { useState } from 'react'
import {
  ErrorState,
  LoadingState,
} from '../../../../shared/components/odm/StateView'
import { useApiQuery } from '../../../../shared/hooks/useApiQuery'
import { useI18n } from '../../../../shared/i18n'
import { adminUsersApi } from '../../api/adminUsersApi'
import { mapUserDetail } from '../../lib/accountMappers'
import { adminHref } from '../../routes'
import { EditUserModal } from '../Accounts'
import { LockAccountDialog } from '../Accounts/components/LockAccountDialog'
import { accountDetailPageMessages } from './AccountDetailPage.messages'
import { AccountActionsCard } from './components/AccountActionsCard'
import { AccountHeader } from './components/AccountHeader'
import { AccountInfoCard } from './components/AccountInfoCard'
import './accountDetail.css'

export function AccountDetailPage({ accountId }: { accountId: string }) {
  return <AccountDetails key={accountId} accountId={accountId} />
}

function AccountDetails({ accountId }: { accountId: string }) {
  const { t } = useI18n(accountDetailPageMessages)
  const { data, loading, error, reload } = useApiQuery(
    (signal) => adminUsersApi.getUser(accountId, signal).then(mapUserDetail),
    [accountId],
  )
  const [dialog, setDialog] = useState<'edit' | 'access' | null>(null)

  if (loading && !data) return <LoadingState />
  if (!data || error) return <ErrorState error={error} onRetry={reload} />

  return (
    <div className="adm-detail">
      {dialog === 'edit' && (
        <EditUserModal
          userId={data.id}
          onClose={() => setDialog(null)}
          onChanged={reload}
        />
      )}
      {dialog === 'access' && (
        <LockAccountDialog
          account={data}
          onClose={() => setDialog(null)}
          onSuccess={() => {
            setDialog(null)
            reload()
          }}
        />
      )}
      <AccountHeader
        account={data}
        back={
          <a href={adminHref({ screen: 'accounts' })}>{t.backToAccounts}</a>
        }
        onEdit={() => setDialog('edit')}
      />
      <AccountInfoCard account={data} />
      <AccountActionsCard
        inactive={data.status === 'INACTIVE'}
        loading={loading}
        onChange={() => setDialog('access')}
      />
    </div>
  )
}

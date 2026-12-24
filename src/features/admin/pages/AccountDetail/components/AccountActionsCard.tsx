import { LockOutlined, UnlockOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useI18n } from '../../../../../shared/i18n'
import { Card } from '../../../../../shared/components/ui'
import { accountActionsCardMessages } from './AccountActionsCard.messages'

export function AccountActionsCard({
  inactive,
  loading,
  onChange,
}: {
  inactive: boolean
  loading: boolean
  onChange: () => void
}) {
  const { t } = useI18n(accountActionsCardMessages)
  return (
    <Card className="ad-access">
      <div>
        <h2>{t.actions}</h2>
        <p>{inactive ? t.reactivateHint : t.deactivateHint}</p>
      </div>
      <Button
        type={inactive ? 'primary' : 'default'}
        danger={!inactive}
        icon={
          inactive ? (
            <UnlockOutlined aria-hidden />
          ) : (
            <LockOutlined aria-hidden />
          )
        }
        disabled={loading}
        onClick={onChange}
      >
        {inactive ? t.reactivate : t.deactivate}
      </Button>
    </Card>
  )
}

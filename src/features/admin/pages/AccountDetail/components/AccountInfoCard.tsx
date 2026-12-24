import {
  CalendarOutlined,
  ClockCircleOutlined,
  IdcardOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { Typography } from 'antd'
import { useI18n } from '../../../../../shared/i18n'
import { Card, StatusBadge } from '../../../../../shared/components/ui'
import { fmtDate, fmtDateTime } from '../../../lib/accountStatus'
import type { AdminAccountDetail } from '../../../types/accounts'
import { accountInfoCardMessages } from './AccountInfoCard.messages'

export function AccountInfoCard({ account }: { account: AdminAccountDetail }) {
  const { t, lang } = useI18n(accountInfoCardMessages)
  return (
    <div className="ad-panels">
      <Card
        title={
          <>
            <IdcardOutlined aria-hidden />
            {t.accountInfo}
          </>
        }
      >
        <dl>
          <div>
            <dt>{t.idLabel}</dt>
            <dd>
              <Typography.Text
                copyable={{ text: account.id, tooltips: [t.copy, t.copied] }}
              >
                {account.id}
              </Typography.Text>
            </dd>
          </div>
          <div>
            <dt>{t.emailVerification}</dt>
            <dd>
              <StatusBadge tone={account.emailVerified ? 'success' : 'warning'}>
                {account.emailVerified ? t.verified : t.unverified}
              </StatusBadge>
            </dd>
          </div>
          {account.linkedProviders.length > 0 && (
            <div>
              <dt>{t.provider}</dt>
              <dd>
                {account.linkedProviders
                  .map((provider) =>
                    provider === 'LOCAL'
                      ? t.local
                      : provider === 'GOOGLE'
                        ? 'Google'
                        : provider,
                  )
                  .join(', ')}
              </dd>
            </div>
          )}
        </dl>
      </Card>
      <Card
        title={
          <>
            <ClockCircleOutlined aria-hidden />
            {t.activity}
          </>
        }
      >
        <dl className="ad-dates">
          <div>
            <dt>
              <CalendarOutlined aria-hidden />
              {t.createdAt}
            </dt>
            <dd>{fmtDate(account.createdAt, lang)}</dd>
          </div>
          <div>
            <dt>
              <SafetyCertificateOutlined aria-hidden />
              {t.lastLogin}
            </dt>
            <dd>
              {account.lastLoginAt
                ? fmtDateTime(account.lastLoginAt, lang)
                : t.noLogin}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}

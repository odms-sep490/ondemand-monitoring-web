import { useState } from 'react'
import { Button, Modal } from 'antd'
import { SafetyCertificateOutlined } from '@ant-design/icons'
import { useLanguage, useI18n } from '../../../../shared/i18n'
import { monitoringAuthorizationMessages } from '../../pages/CreateOrder/components/MonitoringAuthorizationSection.messages'
import { deliveryOptionsCardMessages } from '../../pages/CreateOrder/components/DeliveryOptionsCard.messages'
import type { OrderPolicyReceipt } from '../../api/orderPolicyApi'
import './OrderTermsLink.css'

type Props = { receipt?: OrderPolicyReceipt | null; acceptedAt?: string | null; authorization?: boolean }

export function OrderTermsLink({ authorization = false, ...props }: Props) {
  return authorization ? <MonitoringAuthorizationLink /> : <AcceptedOrderTermsLink {...props} />
}

function MonitoringAuthorizationLink() {
  const [open, setOpen] = useState(false)
  const { lang } = useLanguage()
  const { t } = useI18n(monitoringAuthorizationMessages)
  const vi = lang === 'vi'
  return <>
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => setOpen(true)}>
      {vi ? 'Xem nội dung xác nhận' : 'View confirmation'}
    </Button>
    <Modal title={vi ? 'Xác nhận quyền giám sát' : 'Monitoring authorization'} open={open}
      onCancel={() => setOpen(false)} footer={<Button onClick={() => setOpen(false)}>{vi ? 'Đóng' : 'Close'}</Button>}>
      <p>{t.confirm}</p>
    </Modal>
  </>
}

function AcceptedOrderTermsLink({ receipt, acceptedAt }: Props) {
  const { lang } = useLanguage()
  const { t: terms } = useI18n(deliveryOptionsCardMessages)
  const vi = lang === 'vi'
  const timestamp = receipt?.acceptedAt ?? acceptedAt
  const date =
    timestamp && Number.isFinite(Date.parse(timestamp))
      ? new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(timestamp))
      : null
  return (
    <div className="order-policy-receipt">
      <span className="order-policy-receipt__icon">
        <SafetyCertificateOutlined aria-hidden="true" />
      </span>
      <div className="order-policy-receipt__summary">
        <strong>
          {vi ? 'Điều khoản & chính sách dữ liệu' : 'Terms & data policy'}
        </strong>
        <span>
          {date
            ? `${vi ? 'Đã chấp nhận lúc' : 'Accepted on'} ${date}`
            : vi
              ? 'Chưa ghi nhận xác nhận'
              : 'No acceptance recorded'}
        </span>
        {receipt && (
          <small>
            {vi ? 'Phiên bản' : 'Version'} {receipt.version} ·{' '}
            {receipt.locale.toUpperCase()}
          </small>
        )}
        {timestamp && <small>{terms.termsPrivacyNotice}</small>}
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Button, Modal } from 'antd'
import { defineMessages, useI18n } from '../../../../shared/i18n'
import { deliveryOptionsCardMessages } from '../../pages/CreateOrder/components/DeliveryOptionsCard.messages'
import { monitoringAuthorizationMessages } from '../../pages/CreateOrder/components/MonitoringAuthorizationSection.messages'

const messages = defineMessages({
  vi: { view: 'Xem điều khoản', viewAuthorization: 'Xem nội dung xác nhận', authorizationTitle: 'Xác nhận quyền giám sát', close: 'Đóng' },
  en: { view: 'View terms', viewAuthorization: 'View confirmation', authorizationTitle: 'Monitoring authorization', close: 'Close' },
})

export function OrderTermsLink({ authorization = false }: { authorization?: boolean }) {
  const [open, setOpen] = useState(false)
  const { t } = useI18n(messages)
  const { t: terms } = useI18n(deliveryOptionsCardMessages)
  const { t: monitoring } = useI18n(monitoringAuthorizationMessages)
  return <>
    <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => setOpen(true)}>{authorization ? t.viewAuthorization : t.view}</Button>
    <Modal title={authorization ? t.authorizationTitle : terms.termsHeading} open={open} onCancel={() => setOpen(false)}
      footer={<Button onClick={() => setOpen(false)}>{t.close}</Button>} width={720}>
      <p>{authorization ? monitoring.confirm : terms.termsLabel}</p>
      {!authorization && <p>{terms.termsPrivacyNotice}</p>}
    </Modal>
  </>
}

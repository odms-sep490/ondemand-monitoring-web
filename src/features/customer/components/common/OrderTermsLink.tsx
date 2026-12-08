import { useEffect, useState } from 'react'
import { Alert, Button, Modal, Skeleton, Tabs, Tag } from 'antd'
import {
  DownloadOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { useLanguage, useI18n } from '../../../../shared/i18n'
import { monitoringAuthorizationMessages } from '../../pages/CreateOrder/components/MonitoringAuthorizationSection.messages'
import {
  orderPolicyApi,
  type OrderPolicyCatalog,
  type OrderPolicyReceipt,
} from '../../api/orderPolicyApi'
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
  const [open, setOpen] = useState(false)
  const { lang } = useLanguage()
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
    <>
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
        </div>
        <Button
          icon={<FileTextOutlined aria-hidden="true" />}
          onClick={() => setOpen(true)}
        >
          {vi ? 'Xem nội dung' : 'View documents'}
        </Button>
      </div>
      <Modal
        className="order-policy-modal"
        title={vi ? 'Điều khoản đã chấp nhận' : 'Accepted terms and policies'}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={860}
      >
        {open && (
          <AcceptedDocuments
            key={`${receipt?.version}-${receipt?.contentHash}-${receipt?.locale}`}
            receipt={receipt}
            date={date}
            vi={vi}
            onClose={() => setOpen(false)}
          />
        )}
      </Modal>
    </>
  )
}

function AcceptedDocuments({
  receipt,
  date,
  vi,
  onClose,
}: {
  receipt?: OrderPolicyReceipt | null
  date: string | null
  vi: boolean
  onClose: () => void
}) {
  const [catalog, setCatalog] = useState<OrderPolicyCatalog>()
  const [loading, setLoading] = useState(Boolean(receipt))
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [active, setActive] = useState<'terms' | 'privacy'>('terms')
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  useEffect(() => {
    if (!receipt) return
    const controller = new AbortController()
    setLoading(true)
    setError(false)
    setCatalog(undefined)
    orderPolicyApi
      .version(receipt.version, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        if (
          data.version !== receipt.version ||
          data.contentHash !== receipt.contentHash ||
          !data.translations[receipt.locale]
        ) {
          setError(true)
          return
        }
        setCatalog(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [receipt, retry])
  const documents = receipt && catalog?.translations[receipt.locale]
  async function download() {
    if (!receipt || !documents || downloading) return
    setDownloading(true)
    setDownloadError(false)
    try {
      const blob = await orderPolicyApi.pdf(
        receipt.version,
        receipt.locale,
        active,
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${active}-${receipt.version}-${receipt.locale}.pdf`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setDownloadError(true)
    } finally {
      setDownloading(false)
    }
  }
  return (
    <>
      <div className="order-policy-modal__meta">
        <SafetyCertificateOutlined aria-hidden="true" />
        <div>
          <strong>
            {vi
              ? 'Ghi nhận đồng ý của khách hàng'
              : 'Customer acceptance record'}
          </strong>
          <span>
            {date ??
              (vi ? 'Chưa có thời điểm xác nhận' : 'No acceptance timestamp')}
          </span>
        </div>
        {receipt && (
          <Tag color="blue">
            {receipt.version} · {receipt.locale.toUpperCase()}
          </Tag>
        )}
      </div>
      {!receipt ? (
        <Alert
          type="info"
          showIcon
          message={
            vi
              ? 'Đơn hàng chưa lưu phiên bản điều khoản'
              : 'No policy version was recorded for this order'
          }
          description={
            vi
              ? 'Không thể xác định chính xác nội dung đã được chấp nhận từ thời điểm ghi nhận. Hệ thống không thay thế bằng chính sách hiện tại.'
              : 'The timestamp alone cannot identify the accepted text. The current policy is not substituted for this record.'
          }
        />
      ) : loading ? (
        <Skeleton active paragraph={{ rows: 7 }} />
      ) : error ? (
        <Alert
          type="warning"
          showIcon
          message={
            vi
              ? 'Chưa tải được đúng bản đã chấp nhận'
              : 'The accepted policy could not be verified'
          }
          description={
            vi
              ? 'Vui lòng thử lại hoặc liên hệ Trung tâm hỗ trợ.'
              : 'Please retry or contact the Support Center.'
          }
          action={
            <Button onClick={() => setRetry((value) => value + 1)}>
              {vi ? 'Thử lại' : 'Retry'}
            </Button>
          }
        />
      ) : (
        documents && (
          <Tabs
            animated={false}
            activeKey={active}
            onChange={(key) => {
              setActive(key as 'terms' | 'privacy')
              setDownloadError(false)
            }}
            items={(['terms', 'privacy'] as const).map((key) => ({
              key,
              label:
                key === 'terms'
                  ? vi
                    ? 'Điều khoản sử dụng'
                    : 'Terms of service'
                  : vi
                    ? 'Chính sách xử lý dữ liệu'
                    : 'Data processing policy',
              children: (
                <article
                  className="order-policy-modal__document"
                  tabIndex={0}
                  aria-label={documents[key].title}
                >
                  <h2>{documents[key].title}</h2>
                  <p className="order-policy-modal__effective">
                    {vi ? 'Ngày hiệu lực' : 'Effective date'}:{' '}
                    {catalog?.effectiveDate}
                  </p>
                  {documents[key].sections.map((section) => (
                    <section key={section.heading}>
                      <h3>{section.heading}</h3>
                      {section.paragraphs.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                    </section>
                  ))}
                </article>
              ),
            }))}
          />
        )
      )}
      {downloadError && (
        <Alert
          type="error"
          showIcon
          message={
            vi
              ? 'Không tải được PDF. Vui lòng thử lại.'
              : 'PDF download failed. Please retry.'
          }
        />
      )}
      <footer className="order-policy-modal__footer">
        <span>
          {vi
            ? 'Nội dung được lưu theo phiên bản khi tạo đơn.'
            : 'Documents use the version recorded at order creation.'}
        </span>
        <div>
          <Button onClick={onClose}>{vi ? 'Đóng' : 'Close'}</Button>
          {documents && (
            <Button
              type="primary"
              icon={<DownloadOutlined aria-hidden="true" />}
              loading={downloading}
              onClick={download}
            >
              {vi ? 'Tải PDF' : 'Download PDF'}
            </Button>
          )}
        </div>
      </footer>
    </>
  )
}

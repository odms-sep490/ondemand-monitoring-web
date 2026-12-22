import { useEffect, useId, useState } from 'react'
import { Button, Checkbox, Modal, Skeleton } from 'antd'
import {
  DownloadOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { useI18n } from '../../../../../shared/i18n'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { orderPolicyApi } from '../../../api/orderPolicyApi'
import type { FormErrors, FormState } from '../../../lib/createOrder/types'
import { deliveryOptionsCardMessages } from './DeliveryOptionsCard.messages'
import './AgreementSection.css'

type Props = {
  form: Pick<FormState, 'policyConsent' | 'termsAccepted'>
  errors: FormErrors
  update: <K extends 'policyConsent' | 'termsAccepted'>(
    key: K,
    value: FormState[K],
  ) => void
  variant?: 'default' | 'review' | 'embedded'
}

export function AgreementSection({
  form,
  errors,
  update,
  variant = 'default',
}: Props) {
  const { t, lang } = useI18n(deliveryOptionsCardMessages)
  const locale = lang === 'vi' ? 'vi' : 'en'
  const vi = locale === 'vi'
  const id = useId()
  const catalog = useApiQuery((signal) => orderPolicyApi.current(signal), [])
  const [document, setDocument] = useState<'terms' | 'privacy' | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const policy = catalog.data
  const reference = form.policyConsent
  const matches = Boolean(
    policy &&
    reference &&
    reference.version === policy.version &&
    reference.contentHash === policy.contentHash &&
    reference.locale === locale,
  )
  const checked = form.termsAccepted && matches
  const error = errors.termsAccepted
  const content =
    policy && document ? policy.translations[locale][document] : null

  useEffect(() => {
    if (policy && form.termsAccepted && !matches) {
      update('termsAccepted', false)
      update('policyConsent', undefined)
    }
  }, [policy, matches, form.termsAccepted, update])

  useEffect(() => {
    window.addEventListener('odms:order-policy-changed', catalog.reload)
    return () =>
      window.removeEventListener('odms:order-policy-changed', catalog.reload)
  }, [catalog.reload])

  async function download() {
    if (!policy || !document || downloading) return
    setDownloading(true)
    setDownloadError(false)
    try {
      const blob = await orderPolicyApi.pdf(policy.version, locale, document)
      const url = URL.createObjectURL(blob)
      const link = window.document.createElement('a')
      link.href = url
      link.download = `${document}-${policy.version}-${locale}.pdf`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setDownloadError(true)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section
      className={
        variant === 'embedded'
          ? 'od-agreement'
          : `co-terms co-terms-important${variant === 'review' ? ' co-review-agreement' : ''}`
      }
      aria-labelledby={variant === 'embedded' ? undefined : `${id}-heading`}
    >
      {variant !== 'embedded' && (
        <div className="co-terms-head">
          <SafetyCertificateOutlined
            className="co-terms-icon"
            aria-hidden="true"
          />
          <h2 id={`${id}-heading`} className="co-terms-title">
            {t.termsHeading}
          </h2>
          <span className="co-terms-badge">{t.termsRequired}</span>
        </div>
      )}
      {catalog.loading ? (
        <Skeleton active paragraph={{ rows: 2 }} title={false} />
      ) : catalog.error ? (
        <div className="co-policy-error" role="alert">
          <p>
            {vi
              ? 'Chưa tải được điều khoản. Vui lòng thử lại trước khi đồng ý.'
              : 'Could not load the policies. Please retry before accepting.'}
          </p>
          <Button size="small" onClick={catalog.reload}>
            {vi ? 'Tải lại tài liệu' : 'Reload documents'}
          </Button>
        </div>
      ) : (
        <div className="co-policy-links">
          <Button
            type="link"
            data-mimi-policy="terms"
            icon={<FileTextOutlined aria-hidden="true" />}
            onClick={() => {
              setDocument('terms')
              setDownloadError(false)
            }}
          >
            {vi ? 'Điều khoản sử dụng' : 'Terms of service'}
          </Button>
          <Button
            type="link"
            data-mimi-policy="privacy"
            icon={<SafetyCertificateOutlined aria-hidden="true" />}
            onClick={() => {
              setDocument('privacy')
              setDownloadError(false)
            }}
          >
            {vi ? 'Chính sách xử lý dữ liệu' : 'Data processing policy'}
          </Button>
        </div>
      )}
      <Checkbox
        className={`co-check co-terms-check${error ? ' has-error' : ''}`}
        name="termsAccepted"
        checked={checked}
        disabled={catalog.loading || Boolean(catalog.error) || !policy}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          update(
            'policyConsent',
            event.target.checked && policy
              ? {
                  version: policy.version,
                  contentHash: policy.contentHash,
                  locale,
                }
              : undefined,
          )
          update('termsAccepted', event.target.checked)
        }}
      >
        <span className="co-terms-check-copy">
          <strong>{t.termsLabel}</strong>
        </span>
      </Checkbox>
      {error && (
        <div id={`${id}-error`} className="ui-field-error" role="alert">
          {error}
        </div>
      )}
      <Modal
        open={document !== null}
        title={content?.title}
        onCancel={() => setDocument(null)}
        width={760}
        footer={[
          <Button
            key="pdf"
            icon={<DownloadOutlined aria-hidden="true" />}
            loading={downloading}
            disabled={!content}
            onClick={() => void download()}
          >
            {vi ? 'Tải PDF' : 'Download PDF'}
          </Button>,
          <Button key="close" type="primary" onClick={() => setDocument(null)}>
            {vi ? 'Đóng' : 'Close'}
          </Button>,
        ]}
      >
        {content && (
          <>
            <div className="co-policy-document" tabIndex={0}>
              {content.sections.map((section) => (
                <section key={section.heading}>
                  <h3>{section.heading}</h3>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </section>
              ))}
            </div>
            {downloadError && (
              <p role="alert">
                {vi
                  ? 'Chưa tải được PDF. Vui lòng thử lại.'
                  : 'Could not download the PDF. Please retry.'}
              </p>
            )}
          </>
        )}
      </Modal>
    </section>
  )
}

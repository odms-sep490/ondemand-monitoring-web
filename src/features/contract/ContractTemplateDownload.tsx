import { useState } from 'react'
import { Button } from 'antd'
import { DownloadOutlined, FileWordOutlined } from '@ant-design/icons'
import { useApiQuery } from '../../shared/hooks/useApiQuery'
import { useI18n } from '../../shared/i18n'
import { templateMessages } from './contractTemplate.messages'
import { contractTemplateApi as api } from './contractTemplateApi'
import './contractTemplate.css'

export function ContractTemplateDownload({ orderId }: { orderId: string }) {
  const { t, lang } = useI18n(templateMessages)
  const { data, loading, error, reload } = useApiQuery(
    (signal) => api.current(orderId, signal),
    [orderId],
  )
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function download() {
    if (!data || busy) return
    setBusy(true)
    setNotice('')
    try {
      await api.downloadForOrder(orderId, data.id)
    } catch (cause) {
      if ((cause as { status?: number })?.status === 409) {
        setNotice(t.changed)
        reload()
      } else setNotice(t.error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="odm-template-box" aria-label={t.title}>
      <FileWordOutlined className="odm-template-icon" />
      <div className="odm-template-info">
        <strong>
          {t.title}
          {!loading && !error && data
            ? ' · V' + data.versionNumber + ' · ' + data.name
            : ''}
        </strong>
        <div>
          {loading ? (
            t.loading
          ) : error ? (
            t.error
          ) : data ? (
            <>
              {data.activatedAt &&
                new Date(data.activatedAt).toLocaleDateString(
                  lang === 'vi' ? 'vi-VN' : 'en-GB',
                )}{' '}
              · {data.description || t.hint}
            </>
          ) : (
            t.empty
          )}
        </div>
        {notice && <div role="alert">{notice}</div>}
      </div>
      {!loading && !error && data && (
        <Button icon={<DownloadOutlined />} loading={busy} onClick={download}>
          {t.orderDownload}
        </Button>
      )}
      {!loading && (error || !data) && (
        <Button
          onClick={() => {
            setNotice('')
            reload()
          }}
        >
          {t.retry}
        </Button>
      )}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { Alert, Button } from 'antd'
import { DiffOutlined, FilePdfOutlined } from '@ant-design/icons'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useI18n } from '../../shared/i18n'
import { contractApi } from './contractApi'
import type { Change, comparePage } from './compareContractPages'

const messages = {
  vi: {
    open: 'Đối chiếu bản ký',
    close: 'Đóng đối chiếu',
    loading: 'Đang đối chiếu',
    page: 'Trang',
    changes: 'Số trang có thay đổi về nội dung hoặc hình thức',
    before: 'Hợp đồng gốc',
    after: 'Bản khách hàng nộp',
    added: 'Trang có thêm',
    removed: 'Trang bị thiếu',
    changed: 'Có thay đổi',
    same: 'Chưa thấy thay đổi',
    hint: 'So theo thứ tự trang. Vùng màu đánh dấu khác biệt hiển thị, bao gồm cả chữ ký. Hãy kiểm tra hai tệp để xác nhận nội dung và chữ ký.',
    error:
      'Không thể hoàn tất đối chiếu. Bạn có thể tải hai bản PDF để kiểm tra hoặc thử lại.',
    retry: 'Thử lại',
    absent: 'Không có trang tương ứng',
  },
  en: {
    open: 'Compare signed copy',
    close: 'Close comparison',
    loading: 'Comparing',
    page: 'Page',
    changes: 'Pages with changes to content or appearance',
    before: 'Issued contract',
    after: 'Customer submission',
    added: 'Additional page',
    removed: 'Missing page',
    changed: 'Changed',
    same: 'No change detected',
    hint: 'Pages are compared in order. Shading marks visible differences, including signatures. Review both files to confirm their content and signatures.',
    error:
      'Comparison could not finish. Download both PDFs for manual review or try again.',
    retry: 'Retry',
    absent: 'No corresponding page',
  },
}
type Props = { orderId: string; quoteId: string; submissionId: string }
type Documents = { original: PDFDocumentProxy; signed: PDFDocumentProxy }
type Preview = Awaited<ReturnType<typeof comparePage>>

export function ContractComparison(props: Props) {
  const { t } = useI18n(messages)
  const [open, setOpen] = useState(false)
  return (
    <section className="contract-comparison">
      <Button icon={<DiffOutlined aria-hidden />} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t.close : t.open}
      </Button>
      {open && <ComparisonContent {...props} />}
    </section>
  )
}

function ComparisonContent({ orderId, quoteId, submissionId }: Props) {
  const { t } = useI18n(messages)
  const [attempt, retry] = useState(0)
  const [documents, setDocuments] = useState<Documents>()
  const [pages, setPages] = useState<Change[]>([])
  const [progress, setProgress] = useState('')
  const [failed, setFailed] = useState(false)
  const [selected, select] = useState(1)
  const [preview, setPreview] = useState<Preview>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function scan() {
      const { openContract, comparePage } =
        await import('./compareContractPages')
      const [original, signed] = await Promise.all(
        [undefined, submissionId].map(async (id) => {
          const { url } = await contractApi.download(orderId, id, quoteId)
          signal.throwIfAborted()
          return openContract(url, signal)
        }),
      )
      const count = Math.max(original.numPages, signed.numPages)
      const changes: Change[] = []
      for (let page = 1; page <= count; page++) {
        signal.throwIfAborted()
        setProgress(`${page}/${count}`)
        changes.push((await comparePage(original, signed, page, signal)).kind)
      }
      signal.throwIfAborted()
      setPages(changes)
      const first = changes.findIndex((kind) => kind !== 'same')
      select(first === -1 ? 1 : first + 1)
      setDocuments({ original, signed })
    }
    void scan().catch(() => {
      if (!signal.aborted) {
        setFailed(true)
        controller.abort()
      }
    })
    return () => controller.abort()
  }, [orderId, quoteId, submissionId, attempt])
  useEffect(() => {
    if (!documents) return
    const controller = new AbortController()
    const { signal } = controller
    void import('./compareContractPages')
      .then(({ comparePage }) =>
        comparePage(
          documents.original,
          documents.signed,
          selected,
          signal,
          true,
        ),
      )
      .then((result) => {
        if (!signal.aborted) setPreview(result)
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [documents, selected])
  if (failed)
    return (
      <Alert
        type="warning"
        showIcon
        message={t.error}
        action={
          <Button
            onClick={() => {
              setFailed(false)
              setDocuments(undefined)
              setPreview(undefined)
              setProgress('')
              retry(attempt + 1)
            }}
          >
            {t.retry}
          </Button>
        }
      />
    )
  if (!documents)
    return (
      <p role="status">
        {t.loading} {progress}…
      </p>
    )
  return (
    <>
      <div className="contract-comparison__controls">
        <div className="contract-comparison__summary">
          <strong>{t.changes}</strong>
          <span className="contract-comparison__count">{pages.filter((page) => page !== 'same').length}/{pages.length}</span>
          <p>{t.hint}</p>
        </div>
        <select
          aria-label={t.page}
          value={selected}
          onChange={(event) => {
            setPreview(undefined)
            select(Number(event.target.value))
          }}
        >
          {pages.map((kind, index) => (
            <option key={index} value={index + 1}>
              {t.page} {index + 1} · {t[kind]}
            </option>
          ))}
        </select>
      </div>
      {preview ? (
        <div className="contract-comparison__pages">
          {(
            [
              ['before', t.before],
              ['after', t.after],
            ] as const
          ).map(([key, title]) => (
            <figure key={key}>
              <figcaption>
                <FilePdfOutlined aria-hidden /><strong>{title}</strong><small>{t.page} {selected}</small>
              </figcaption>
              {preview[key] ? (
                <img alt={title} src={preview[key]} />
              ) : (
                <p>{t.absent}</p>
              )}
            </figure>
          ))}
        </div>
      ) : (
        <p role="status">{t.loading}…</p>
      )}
    </>
  )
}

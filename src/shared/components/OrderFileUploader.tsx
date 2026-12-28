import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Image, Progress, Space } from 'antd'
import { apiRequest } from '../api/httpClient'
import { fileType, uploadOrderFile, type OrderFile } from '../api/orderFiles'
import { useLanguage } from '../i18n'

type Props = {
  round: string
  item: string
  required: boolean
  readOnly?: boolean
  onReadyChange: (ready: boolean) => void
  onFiles?: (files: OrderFile[]) => void
  camera?: boolean
  singlePdf?: boolean
}
type Job = {
  file: File
  controller: AbortController
  percent: number
  status: 'pending' | 'failed' | 'cancelled' | 'done'
}

export function OrderFileUploader(props: Props) {
  return (
    <SlotUploader
      key={JSON.stringify([props.round, props.item, props.readOnly])}
      {...props}
    />
  )
}

function SlotUploader({
  round,
  item,
  required,
  readOnly,
  onReadyChange,
  onFiles,
  camera,
  singlePdf,
}: Props) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const path =
    '/api/order-files/' +
    encodeURIComponent(round) +
    '/items/' +
    encodeURIComponent(item)
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<OrderFile[]>([])
  useEffect(() => {
    onFiles?.(rows)
  }, [onFiles, rows])
  const [jobs, setJobs] = useState<Job[]>([])
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ url: string; name: string }>()
  const scope = useRef(new AbortController())
  const ready =
    !busy &&
    !failed &&
    !jobs.length &&
    (!required || !!rows.length) &&
    rows.every((row) => row.state === 'READY')
  const message = vi
    ? 'Hãy hoàn tất tệp đính kèm trước khi gửi.'
    : 'Complete attachments before submitting.'
  useEffect(() => {
    input.current?.setCustomValidity(ready ? '' : message)
    onReadyChange(ready)
  }, [ready, message, onReadyChange])
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url)
    },
    [preview],
  )
  const reload = useCallback(
    async (signal: AbortSignal) => {
      setBusy(true)
      try {
        const list = await apiRequest<OrderFile[]>(path, {
          signal,
          timeoutMs: 30000,
        })
        if (!signal.aborted) {
          setRows(list)
          setFailed(false)
        }
      } catch {
        if (!signal.aborted) setFailed(true)
      } finally {
        if (!signal.aborted) setBusy(false)
      }
    },
    [path],
  )
  useEffect(() => {
    const controller = new AbortController()
    scope.current = controller
    void reload(controller.signal)
    return () => controller.abort()
  }, [reload])

  async function upload(files: File[], retry?: Job) {
    if (!files.length || busy) return
    if (files.length > 10 || files.some((file) => !fileType(file))) {
      setError(
        vi
          ? 'Chọn tối đa 10 tệp. Kiểm tra định dạng và dung lượng.'
          : 'Select up to 10 files. Check file types and sizes.',
      )
      return
    }
    setError('')
    setBusy(true)
    const signal = scope.current.signal
    const queue: Job[] = files.map((file) => ({
      file,
      controller: new AbortController(),
      percent: 0,
      status: 'pending',
    }))
    const visible = [...queue]
    setJobs((prev) => [...prev.filter((j) => j !== retry), ...visible])
    const update = (job: Job, patch: Partial<Job>) =>
      setJobs((prev) =>
        prev.map((j) =>
          j.controller === job.controller ? { ...j, ...patch } : j,
        ),
      )
    async function worker() {
      while (queue.length && !signal.aborted) {
        const job = queue.shift()!
        try {
          const result = await uploadOrderFile(
            path,
            job.file,
            AbortSignal.any([signal, job.controller.signal]),
            (percent) => update(job, { percent }),
          )
          if (result.state !== 'READY') throw new Error()
          update(job, { percent: 100, status: 'done' })
        } catch {
          if (!signal.aborted)
            update(job, {
              status: job.controller.signal.aborted ? 'cancelled' : 'failed',
            })
        }
      }
    }
    // Keep a separate work list so dequeuing cannot remove visible rows.
    await Promise.all([worker(), worker()])
    if (signal.aborted) return
    setJobs((prev) => prev.filter((j) => j.status !== 'done'))
    await reload(signal)
  }

  async function action(
    row: OrderFile,
    mode: 'preview' | 'download' | 'remove',
  ) {
    const signal = scope.current.signal
    const url = path + '/' + row.id
    setError('')
    try {
      if (mode === 'remove') {
        setBusy(true)
        setPreview(undefined)
        await apiRequest<void>(url, {
          method: 'DELETE',
          signal,
          timeoutMs: 30000,
        })
        return
      }
      const blob = await apiRequest<Blob>(url, {
        responseType: 'blob',
        signal,
        timeoutMs: 60000,
      })
      if (signal.aborted) return
      const src = URL.createObjectURL(blob)
      if (mode === 'preview')
        setPreview({ url: src, name: row.metadata.filename })
      else {
        const link = document.createElement('a')
        link.href = src
        link.download = row.metadata.filename
        link.click()
        setTimeout(() => URL.revokeObjectURL(src), 1000)
      }
    } catch {
      if (!signal.aborted)
        setError(
          vi
            ? 'Không thể xử lý tệp. Hãy thử lại.'
            : 'File action failed. Try again.',
        )
    } finally {
      if (mode === 'remove' && !signal.aborted) await reload(signal)
    }
  }

  return (
    <section aria-label={vi ? 'Tệp đính kèm' : 'Attachments'}>
      {camera && !readOnly && (
        <label style={{ display: 'block' }}>
          {vi ? 'Chụp ảnh hiện trường' : 'Take a site photo'}
          <input
            type="file"
            accept="image/jpeg,image/png"
            capture="environment"
            disabled={busy || failed}
            onChange={(e) => {
              void upload(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </label>
      )}
      {!readOnly && (
        <label>
          {vi ? 'Đính kèm tệp' : 'Attach files'}
          {required ? ' *' : ''}
          <input
            ref={input}
            type="file"
            multiple={!singlePdf}
            accept={singlePdf ? '.pdf' : '.png,.jpg,.jpeg,.pdf,.docx'}
            aria-required={required}
            onClick={(e) => {
              if (busy || failed) e.preventDefault()
            }}
            onChange={(e) => {
              void upload(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </label>
      )}
      {!readOnly && !singlePdf && (
        <p>
          {vi
            ? 'Tối đa 10 tệp mỗi mục. JPG/PNG đến 10 MB, PDF/DOCX đến 20 MB. Tổng mỗi vòng tối đa 100 MB.'
            : 'Up to 10 files per item. JPG/PNG up to 10 MB, PDF/DOCX up to 20 MB. Maximum 100 MB per round.'}
        </p>
      )}
      {failed && (
        <Alert
          type="error"
          message={
            vi ? 'Không tải được danh sách tệp.' : 'Could not load files.'
          }
          action={
            <Button
              disabled={busy}
              onClick={() => void reload(scope.current.signal)}
            >
              {vi ? 'Tải lại' : 'Reload'}
            </Button>
          }
        />
      )}
      {error && <p role="alert">{error}</p>}
      {jobs.map((job, i) => (
        <div key={i}>
          {job.file.name}
          <Progress
            percent={job.percent}
            status={job.status === 'failed' ? 'exception' : undefined}
          />
          {job.status === 'pending' ? (
            <Button onClick={() => job.controller.abort()}>
              {vi ? 'Hủy' : 'Cancel'}
            </Button>
          ) : (
            job.status !== 'done' && (
              <Space>
                {job.status === 'cancelled'
                  ? vi
                    ? 'Đã hủy'
                    : 'Cancelled'
                  : vi
                    ? 'Tải lên thất bại. Kiểm tra tệp và hạn mức.'
                    : 'Upload failed. Check file and quota.'}
                <Button
                  disabled={busy}
                  onClick={() => void upload([job.file], job)}
                >
                  {vi ? 'Thử lại' : 'Retry'}
                </Button>
                <Button
                  disabled={busy}
                  onClick={() =>
                    setJobs((prev) => prev.filter((j) => j !== job))
                  }
                >
                  {vi ? 'Bỏ qua' : 'Dismiss'}
                </Button>
              </Space>
            )
          )}
        </div>
      ))}
      {!failed &&
        rows.map((row) => (
          <div key={row.id}>
            <Space wrap>
              <strong style={{ overflowWrap: 'anywhere' }}>
                {row.metadata.filename}
              </strong>
              {row.state === 'READY' ? (
                <>
                  {row.metadata.mime.startsWith('image/') && (
                    <Button onClick={() => void action(row, 'preview')}>
                      {vi ? 'Xem trước' : 'Preview'}
                    </Button>
                  )}
                  <Button onClick={() => void action(row, 'download')}>
                    {vi ? 'Tải xuống' : 'Download'}
                  </Button>
                </>
              ) : (
                <span>
                  {vi
                    ? 'Chọn lại cùng tệp để tiếp tục.'
                    : 'Select the same file to resume.'}
                </span>
              )}
              {!readOnly && (
                <Button
                  danger
                  disabled={busy}
                  onClick={() => void action(row, 'remove')}
                >
                  {vi ? 'Gỡ tệp' : 'Remove'}
                </Button>
              )}
            </Space>
          </div>
        ))}
      {preview && <Image src={preview.url} width={180} alt={preview.name} />}
      {!readOnly && !ready && (
        <p role="status">
          {busy ? (vi ? 'Đang xử lý tệp…' : 'Processing files…') : message}
        </p>
      )}
    </section>
  )
}

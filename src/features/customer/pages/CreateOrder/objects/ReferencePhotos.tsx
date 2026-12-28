import { useState, useEffect, type ReactNode } from 'react'
import { Button, Image, Upload } from 'antd'
import { PictureOutlined, DeleteOutlined } from '@ant-design/icons'
import { apiRequest, ApiError } from '../../../../../shared/api/httpClient'
import type { Item, Selection, Tr } from './draft'
import { normalizePhoto } from './normalizePhoto'

type Task = { file: File; requestId: string; message?: string }
type Props = {
  draftId: string
  item: Item
  objects: Item[]
  savedIds?: string[]
  usage?: { total: number; room: number; max: number }
  limits: Pick<
    Selection['settings'],
    'photosPerObject' | 'photosPerOrder' | 'totalMb' | 'photoMb'
  >
  disabled: boolean
  tr: Tr
  lock: (active: boolean) => void
  change: (ids: string[]) => void
}

export function Preview({
  path,
  label,
  tr,
  render,
}: {
  path: string
  label: string
  tr: Tr
  render?: (url: string) => ReactNode
}) {
  const [url, setUrl] = useState('')
  const [retry, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let src = ''
    apiRequest<Blob>(path, {
      responseType: 'blob',
      signal: controller.signal,
      timeoutMs: 30000,
    })
      .then((blob) => {
        if (!controller.signal.aborted) {
          src = URL.createObjectURL(blob)
          setUrl(src)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setUrl('error')
      })
    return () => {
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [path, retry])
  if (url === 'error')
    return (
      <Button
        onClick={() => {
          setUrl('')
          refresh(retry + 1)
        }}
      >
        {tr('Tải lại ảnh', 'Reload photo')}
      </Button>
    )
  if (url && render) return render(url)
  return url ? (
    <Image
      width={96}
      height={76}
      style={{ objectFit: 'cover', borderRadius: 8 }}
      alt={label}
      src={url}
    />
  ) : (
    <span>{tr('Đang tải…', 'Loading…')}</span>
  )
}

export function ReferencePhotos({
  draftId,
  item,
  objects,
  limits,
  disabled,
  tr,
  savedIds,
  usage,
  lock,
  change,
}: Props) {
  const [errors, setErrors] = useState<Task[]>([])
  const [warning, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const perObject = limits.photosPerObject
  const orderMaxPhotos = Math.max(perObject, objects.length * perObject)
  const ids = item.referenceIds ?? []
  const total =
    usage?.total ??
    objects.reduce((n, o) => n + (o.referenceIds?.length ?? 0), 0)
  const room = Math.min(
    usage?.room ?? Infinity,
    perObject - ids.length,
    orderMaxPhotos - total,
  )
  const path = '/api/order-drafts/' + draftId + '/references'
  const title = tr('Ảnh tham khảo', 'Reference photos')
  async function send(tasks: Task[]) {
    if (disabled || busy || !tasks.length) return
    warn('')
    if (tasks.length > room) {
      warn(
        tr(
          'Số ảnh vượt hạn mức. Còn có thể thêm ',
          'Too many photos. Remaining slots: ',
        ) + Math.max(0, room),
      )
      return
    }
    setBusy(true)
    lock(true)
    const added: string[] = []
    const failed: Task[] = errors.filter((e) => !tasks.includes(e))
    try {
      for (let i = 0; i < tasks.length; i += 3) {
        const results = await Promise.all(
          tasks.slice(i, i + 3).map(async (task) => {
            try {
              const body = new FormData()
              body.append(
                'file',
                await normalizePhoto(task.file, limits.photoMb),
                'reference.jpg',
              )
              body.append('objectId', item.id)
              body.append('requestId', task.requestId)
              return await apiRequest<string>(path, {
                method: 'POST',
                body,
                timeoutMs: 60000,
              })
            } catch (error) {
              failed.push({
                ...task,
                message:
                  error instanceof ApiError
                    ? error.message
                    : tr(
                        'Kiểm tra định dạng và dung lượng ảnh.',
                        'Check format and file size.',
                      ),
              })
              return null
            }
          }),
        )
        for (const file of results) if (file) added.push(file)
      }
      setErrors(failed)
      if (added.length) change([...new Set([...ids, ...added])])
    } finally {
      setBusy(false)
      lock(false)
    }
  }
  return (
    <section
      aria-label={title}
      style={{ borderTop: '1px solid #dbe3ef', paddingTop: 14, marginTop: 16 }}
    >
      <strong>
        {title} · {ids.length}/{usage?.max ?? perObject}
      </strong>
      <p>
        {objects.length > 1
          ? tr(
              `Tổng cả đơn: ${total}/${orderMaxPhotos} ảnh (${perObject} ảnh × ${objects.length} đối tượng)`,
              `Order total: ${total}/${orderMaxPhotos} photos (${perObject} × ${objects.length} objects)`,
            )
          : tr(
              `Tối đa ${perObject} ảnh cho mỗi đối tượng`,
              `Up to ${perObject} photos per object`,
            )}
      </p>
      <Upload.Dragger
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled || busy || room <= 0}
        showUploadList={false}
        beforeUpload={(file, files) => {
          if (file === files[0])
            void send(
              files.map((f) => ({ file: f, requestId: crypto.randomUUID() })),
            )
          return Upload.LIST_IGNORE
        }}
      >
        <PictureOutlined style={{ fontSize: 24, color: '#2563eb' }} />
        <div>
          {busy
            ? tr('Đang tối ưu và tải ảnh…', 'Optimizing and uploading…')
            : tr('Chọn hoặc thả ảnh vào đây', 'Choose or drop photos here')}
        </div>
        <small>
          JPG, PNG, WebP ·{' '}
          {tr(`tối đa ${limits.photoMb} MB/ảnh`, `up to ${limits.photoMb} MB/photo`)}
        </small>
      </Upload.Dragger>
      {warning && <p role="alert">{warning}</p>}
      {errors.map((t) => (
        <div
          key={t.requestId}
          role="alert"
          style={{ overflowWrap: 'anywhere' }}
        >
          {t.file.name} · {t.message}
          <Button
            type="link"
            disabled={busy || disabled}
            onClick={() => void send([t])}
          >
            {tr('Thử lại', 'Retry')}
          </Button>
          <Button
            type="text"
            onClick={() => setErrors(errors.filter((e) => e !== t))}
          >
            {tr('Bỏ qua', 'Dismiss')}
          </Button>
        </div>
      ))}
      <div
        style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}
      >
        {ids.map((id, i) => (
          <div key={id} style={{ display: 'grid' }}>
            {savedIds && !savedIds.includes(id) ? (
              <span>{tr('Chờ lưu…', 'Saving…')}</span>
            ) : (
              <Preview
                path={path + '/' + id}
                label={title + ' ' + (i + 1)}
                tr={tr}
              />
            )}
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              disabled={disabled || busy}
              onClick={() => change(ids.filter((x) => x !== id))}
            >
              {tr('Gỡ ảnh', 'Remove')}
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}

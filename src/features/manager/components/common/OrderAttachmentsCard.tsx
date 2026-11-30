import { useState } from 'react'
import type { OrderAttachment, OrderDetail } from '../../types/orders'
import type { OrderReviewMessages } from '../../pages/OrderReview/OrderReviewPage.messages'
import { OrderIcon } from './OrderIcon'

function resolveAttachmentMeta(att: OrderAttachment) {
  const mime = (att.mimeType ?? '').toLowerCase()
  const name = (att.name ?? '').toLowerCase()
  const extMatch = name.match(/\.([a-z0-9]{2,5})$/)
  const ext = extMatch ? extMatch[1].toUpperCase() : ''

  const isImage =
    mime.startsWith('image/') ||
    ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP'].includes(ext)
  const isPdf = mime.includes('pdf') || ext === 'PDF'
  const isVideo =
    mime.startsWith('video/') || ['MP4', 'MOV', 'WEBM', 'MKV'].includes(ext)
  const isArchive =
    mime.includes('zip') ||
    mime.includes('rar') ||
    ['ZIP', 'RAR', '7Z', 'TAR', 'GZ'].includes(ext)

  if (isImage) {
    return {
      label: ext || 'IMG',
      tone: 'is-image',
      isImage: true,
      canPreview: true,
    }
  }
  if (isPdf) {
    return {
      label: 'PDF',
      tone: 'is-pdf',
      isImage: false,
      canPreview: true,
    }
  }
  if (isVideo) {
    return {
      label: ext || 'VID',
      tone: 'is-video',
      isImage: false,
      canPreview: true,
    }
  }
  if (isArchive) {
    return {
      label: ext || 'ZIP',
      tone: 'is-archive',
      isImage: false,
      canPreview: false,
    }
  }
  return {
    label: ext || 'FILE',
    tone: 'is-doc',
    isImage: false,
    canPreview: false,
  }
}

function AttachmentRow({
  att,
  downloadLabel,
}: {
  att: OrderAttachment
  downloadLabel: string
}) {
  const [thumbFailed, setThumbFailed] = useState(false)
  const meta = resolveAttachmentMeta(att)
  const showThumb = meta.isImage && Boolean(att.url) && !thumbFailed

  return (
    <div className="odm-or-attachment">
      <div className={`odm-or-attachment-badge ${meta.tone}`} aria-hidden="true">
        {showThumb ? (
          <img
            src={att.url}
            alt=""
            className="odm-or-attachment-thumb"
            loading="lazy"
            onError={() => setThumbFailed(true)}
          />
        ) : (
          <>
            <OrderIcon name={meta.isImage ? 'media' : 'doc'} size={16} />
            <span>{meta.label}</span>
          </>
        )}
      </div>

      <div className="odm-or-attachment-main">
        <div className="odm-or-attachment-name" title={att.name}>
          {att.name}
        </div>
        <div className="odm-or-attachment-meta">
          <span className={`odm-or-attachment-ext ${meta.tone}`}>
            {meta.label}
          </span>
          {att.sizeLabel && (
            <span className="odm-or-attachment-size">{att.sizeLabel}</span>
          )}
          {att.mimeType && (
            <span className="odm-or-attachment-mime">{att.mimeType}</span>
          )}
        </div>
      </div>

      <div className="odm-or-attachment-actions">
        {meta.canPreview && att.url && (
          <a
            className="odm-or-attachment-btn is-ghost"
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={att.name}
            title={att.name}
          >
            <OrderIcon name="external" size={14} />
          </a>
        )}
        <a
          className="odm-or-attachment-btn is-primary"
          href={att.url}
          download={att.name}
          title={att.name}
        >
          <OrderIcon name="download" size={14} />
          <span>{downloadLabel}</span>
        </a>
      </div>
    </div>
  )
}

export function OrderAttachmentsCard({
  order,
  t,
  embedded = false,
}: {
  order: OrderDetail
  t: OrderReviewMessages
  embedded?: boolean
}) {
  const attachments = order.attachments
  const count = attachments?.length ?? 0

  return (
    <section className={embedded ? 'odm-or-card is-embedded' : 'odm-or-card'}>
      <header className="odm-or-card-head">
        <span className="odm-or-card-title">
          <OrderIcon name="file" size={18} />
          {t.attachments}
        </span>
        {count > 0 && <span className="odm-or-att-count">{count}</span>}
      </header>

      {attachments == null ? (
        <div className="odm-or-card-body">
          <div className="odm-or-att-empty">
            <OrderIcon name="file" size={16} />
            <span>{t.noAttachmentsData}</span>
          </div>
        </div>
      ) : attachments.length === 0 ? (
        <div className="odm-or-card-body">
          <div className="odm-or-att-empty">
            <OrderIcon name="file" size={16} />
            <span>{t.noAttachments}</span>
          </div>
        </div>
      ) : (
        <div className="odm-or-card-body odm-or-attachments">
          {attachments.map((att) => (
            <AttachmentRow
              key={att.url || att.name}
              att={att}
              downloadLabel={t.download}
            />
          ))}
        </div>
      )}
    </section>
  )
}

import type { ReactNode } from 'react'
import { Modal } from 'antd'

import './DocumentPreviewDialog.css'

type Props = {
  open: boolean
  title: string
  src?: string | null
  image?: boolean
  documentName?: string
  fallback?: ReactNode
  onClose: () => void
}

export function DocumentPreviewDialog({ open, title, src, image, documentName, fallback, onClose }: Props) {
  const label = documentName || title

  return (
    <Modal
      open={open}
      title={title}
      footer={null}
      width="min(1600px, calc(100vw - 32px))"
      style={{ top: 16 }}
      onCancel={onClose}
    >
      <div className="document-preview-dialog__body">
        {src ? image ? (
          <img src={src} alt={label} />
        ) : (
          // PDF viewer: hide the thumbnail column and fit the page to the width.
          <iframe src={src.includes('#') ? src : `${src}#navpanes=0&view=FitH`} title={label} />
        ) : fallback}
      </div>
    </Modal>
  )
}

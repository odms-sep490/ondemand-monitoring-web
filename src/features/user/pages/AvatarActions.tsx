import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  CameraOutlined,
  DeleteOutlined,
  UploadOutlined,
  CloudUploadOutlined,
} from '@ant-design/icons'
import { Modal, Slider } from 'antd'
import Cropper, { type Area } from 'react-easy-crop'
import { userProfileApi } from '../api/userProfileApi'
import { authSession } from '../../auth/api/authApi'

async function cropImage(file: File, area: Area) {
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw Error()
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 512, 512)
    context.drawImage(
      image,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      512,
      512,
    )
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject()),
        'image/jpeg',
        0.92,
      ),
    )
  } finally {
    image.close()
  }
}

export function AvatarActions({
  children,
  vi,
  hasImage,
  onSaved,
}: {
  children: ReactNode
  vi: boolean
  hasImage: boolean
  onSaved: () => void
}) {
  const [mode, setMode] = useState<'edit' | 'delete'>()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [url, setUrl] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const [dragging, setDragging] = useState(false)
  const remove = mode === 'delete'
  const label = vi ? 'Đổi ảnh đại diện' : 'Change avatar'
  const del = vi ? 'Xóa ảnh' : 'Remove photo'
  const hint = vi
    ? 'JPG, PNG, WebP · Tối đa 5 MB · Tối thiểu 128 × 128 px'
    : 'JPG, PNG, WebP · Up to 5 MB · Minimum 128 × 128 px'
  useEffect(() => {
    if (!file) return
    const link = URL.createObjectURL(file)
    setUrl(link)
    return () => URL.revokeObjectURL(link)
  }, [file])
  function reset() {
    setDragging(false)
    setFile(undefined)
    setArea(undefined)
    setUrl('')
    setError('')
    setZoom(1)
    setCrop({ x: 0, y: 0 })
  }
  function choose(next?: File) {
    if (!next || pending.current) return
    reset()
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(next.type) ||
      !next.size ||
      next.size > 5 * 1024 * 1024
    ) {
      setError(
        vi
          ? 'Hãy chọn ảnh đúng định dạng và dung lượng.'
          : 'Check the image format and size.',
      )
      return
    }
    setFile(next)
  }
  async function save() {
    if (pending.current || (!remove && (!area || !file))) return
    pending.current = true
    setBusy(true)
    setError('')
    const stamp = authSession.capture()
    try {
      if (remove) await userProfileApi.deleteAvatar()
      else if (file && area) {
        const blob = await cropImage(file, area)
        if (!authSession.isCurrent(stamp)) return
        await userProfileApi.replaceAvatar(blob)
      }
      if (!authSession.isCurrent(stamp)) return
      reset()
      setMode(undefined)
      onSaved()
    } catch {
      setError(
        vi
          ? 'Không thể cập nhật ảnh. Vui lòng thử lại.'
          : 'Could not update your photo. Please retry.',
      )
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <>
      <div className="up-avatar-actions">
        <button
          type="button"
          className="up-photo-trigger"
          aria-label={label}
          title={label}
          onClick={() => setMode('edit')}
        >
          {children}
          <span className="up-camera">
            <CameraOutlined aria-hidden />
          </span>
        </button>
        {hasImage && (
          <button
            type="button"
            className="up-remove-photo"
            onClick={() => setMode('delete')}
          >
            <DeleteOutlined aria-hidden />
            {del}
          </button>
        )}
      </div>
      <Modal
        open={!!mode}
        centered
        className="up-photo-modal"
        title={
          <span className="up-photo-title">
            <span className="up-card-icon">
              {remove ? (
                <DeleteOutlined aria-hidden />
              ) : (
                <CameraOutlined aria-hidden />
              )}
            </span>
            {remove ? del : label}
          </span>
        }
        confirmLoading={busy}
        closable={!busy}
        maskClosable={!busy}
        keyboard={!busy}
        onCancel={() => {
          if (!busy) {
            reset()
            setMode(undefined)
          }
        }}
        onOk={() => (remove || url ? void save() : input.current?.click())}
        cancelButtonProps={{ disabled: busy }}
        cancelText={vi ? 'Hủy' : 'Cancel'}
        okText={
          remove
            ? del
            : url
              ? vi
                ? 'Lưu ảnh'
                : 'Save photo'
              : vi
                ? 'Chọn ảnh'
                : 'Choose photo'
        }
        okButtonProps={{
          danger: remove,
          icon: !remove && !url ? <UploadOutlined aria-hidden /> : undefined,
          disabled:
            !remove &&
            !!url &&
            (!area || area.width < 128 || area.height < 128),
        }}
      >
        {remove ? (
          <p>
            {vi
              ? 'Ảnh đại diện sẽ được thay bằng chữ cái tên của bạn.'
              : 'Your initials will replace your photo.'}
          </p>
        ) : (
          <div
            className={
              dragging ? 'up-avatar-editor is-dragging' : 'up-avatar-editor'
            }
            onDragEnter={() => setDragging(true)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setDragging(false)
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              choose(e.dataTransfer.files[0])
            }}
          >
            <input
              hidden
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                choose(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            {!url && (
              <button
                type="button"
                className="up-photo-drop"
                onClick={() => input.current?.click()}
              >
                <CloudUploadOutlined aria-hidden />
                <strong>
                  {vi ? 'Kéo và thả ảnh vào đây' : 'Drag and drop a photo here'}
                </strong>
                <span>{hint}</span>
              </button>
            )}
            {url && (
              <>
                <div className="up-crop">
                  <Cropper
                    key={url}
                    image={url}
                    aspect={1}
                    cropShape="round"
                    crop={crop}
                    zoom={zoom}
                    showGrid={false}
                    onCropChange={setCrop}
                    onZoomChange={setZoom}
                    onCropComplete={(_, pixels) => setArea(pixels)}
                    mediaProps={{
                      onError: () => {
                        reset()
                        setError(
                          vi ? 'Không đọc được ảnh.' : 'Unreadable image.',
                        )
                      },
                    }}
                  />
                </div>
                <div className="up-photo-tools">
                  <span>{vi ? 'Thu phóng' : 'Zoom'}</span>
                  <Slider
                    min={1}
                    max={3}
                    step={0.01}
                    value={zoom}
                    disabled={busy}
                    onChange={setZoom}
                    ariaLabelForHandle={vi ? 'Thu phóng' : 'Zoom'}
                  />
                  <output>{Math.round(zoom * 100)}%</output>
                </div>
                <div className="up-photo-tools">
                  <span>
                    {vi
                      ? 'Kéo ảnh để căn chỉnh vị trí.'
                      : 'Drag to reposition your photo.'}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => input.current?.click()}
                  >
                    {vi ? 'Chọn ảnh khác' : 'Choose another photo'}
                  </button>
                </div>
                {area && Math.min(area.width, area.height) < 128 && (
                  <p role="alert">
                    {vi
                      ? 'Vùng cắt phải đạt 128 × 128 px.'
                      : 'Crop must be at least 128 × 128 px.'}
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </Modal>
    </>
  )
}

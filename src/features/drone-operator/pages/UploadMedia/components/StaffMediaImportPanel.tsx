import { Icon } from '../../../../../shared/components/Icon'
import { createStaffUploadIntent } from '../../../../media/upload/staffUploadIntent'
import './StaffMediaImportPanel.css'
import { useEffect, useRef, useState } from 'react'
import {
  readCaptureTime,
  toVietnamInput,
  vietnamInputToInstant,
  type CaptureTimeMetadata,
  type StaffFileSelection,
} from '../../../../media/capture/captureTime'
import { useI18n } from '../../../../../shared/i18n'

const messages = {
  vi: {
    title: 'Tải lên thủ công',
    formats: 'Kéo thả hoặc chọn tệp gốc từ máy tính · JPG, PNG, MP4',
    selected: (n: number) => `${n} tệp đã chọn`,
    ready: 'Sẵn sàng',
    review: 'Cần kiểm tra',
    choose: 'Chọn ảnh/video từ máy tính',
    reading: 'Đang đọc thời gian chụp/quay…',
    time: 'Thời gian chụp/quay — giờ Việt Nam (UTC+7)',
    missing: 'Tệp thiếu thời gian chụp/quay. Hãy đối chiếu với nhật ký bay.',
    estimate: 'Giờ ước tính khi chọn tệp. Chỉ xác nhận nếu khớp với thời gian chụp/quay.',
    sharedTime: 'Giờ chụp/quay chung (UTC+7)',
    batch: (n: number) => `${n} tệp thiếu thời gian chụp/quay`,
    batchHint: 'Chỉ áp dụng nếu các tệp được ghi cùng lúc. Tệp có giờ riêng hoặc đã xác nhận sẽ được giữ nguyên.',
    confirmBatch: (n: number) => `Xác nhận cho ${n} tệp`,
    confirmTime: 'Xác nhận thời gian',
    confirmed: 'Đã xác nhận',
    estimateLabel: 'Ước tính',
    enteredLabel: 'Nhập tay',
    metadata: 'Tự đọc từ siêu dữ liệu',
    assumed: 'Siêu dữ liệu thiếu múi giờ; áp dụng UTC+7.',
    invalid: 'Thời gian chụp/quay không hợp lệ.',
    future: 'Thời gian chụp/quay đang ở tương lai. Hãy nhập thời điểm thực tế tệp được ghi lại.',
    outside: 'Thời gian chụp/quay nằm ngoài khoảng bay cho phép bên dưới. Hãy đối chiếu tệp và nhật ký chuyến bay.',
    allowedWindow: 'Khoảng thời gian chụp/quay cho phép (UTC+7)',
    unknownStart: 'Chưa xác định thời điểm bắt đầu',
    windowHint: 'Cho phép lệch 30 phút quanh thời gian bay, không vượt quá hiện tại. Đây là thời gian chụp/quay, không phải thời gian tải lên.',

    confirm: 'Nhân viên xác nhận thủ công thời gian này',
    reason: 'Lý do xác nhận hoặc điều chỉnh thời gian',
    upload: 'Tải lên các tệp đã xác nhận',
    clear: 'Bỏ danh sách',
    dossierHint: 'Bổ sung hồ sơ nghiệm thu: không giới hạn theo giờ bay cũ. Nhập đúng thời gian chụp/quay; tệp thiếu hoặc sửa thời gian phải có lý do xác nhận. Inspector sẽ kiểm tra bằng chứng trước khi nghiệm thu.',
    hint: 'Giờ chụp/quay được đọc từ tệp. Nếu sửa giờ có sẵn, hãy ghi lý do.',
    error: 'Không thể chuẩn bị danh sách tệp.',
  },
  en: {
    title: 'Manual upload',
    formats: 'Drag and drop or choose original files from your computer · JPG, PNG, MP4',
    selected: (n: number) => `${n} files selected`,
    ready: 'Ready',
    review: 'Review required',
    choose: 'Choose photos/videos from computer',
    reading: 'Reading capture metadata…',
    time: 'Capture time — Vietnam (UTC+7)',
    missing: 'Capture time unavailable. Check the flight log.',
    estimate: 'Estimated from file selection time. Confirm only if it matches the capture time.',
    sharedTime: 'Shared capture time (UTC+7)',
    batch: (n: number) => `Missing capture time for ${n} files`,
    batchHint: 'Use only for files captured together. Individually edited or confirmed times are preserved.',
    confirmBatch: (n: number) => `Confirm for ${n} files`,
    confirmTime: 'Confirm capture time',
    confirmed: 'Confirmed',
    estimateLabel: 'Estimated',
    enteredLabel: 'Entered',
    metadata: 'Read from metadata',
    assumed: 'Metadata has no timezone; UTC+7 assumed.',
    invalid: 'Invalid capture time.',
    future: 'Capture time is in the future. Enter when the file was actually recorded.',
    outside: 'Capture time is outside the permitted flight window shown below. Check the file and flight log.',
    allowedWindow: 'Allowed capture time window (UTC+7)',
    unknownStart: 'Start time unavailable',
    windowHint: 'Allows 30 minutes around the flight, up to the current time. Enter the capture time, not the upload time.',

    confirm: 'Confirm this capture time manually',
    reason: 'Reason for confirming or correcting capture time',
    upload: 'Upload confirmed files',
    clear: 'Clear selection',
    dossierHint: 'Acceptance dossier correction: the original flight window does not apply. Enter the actual capture time; missing or corrected times require a reason. The Inspector will review the evidence before acceptance.',
    hint: 'Capture times are read from each file. Give a reason when changing a detected time.',
    error: 'Unable to prepare selected files.',
  },
}
type Row = {
  uploadIntentId: string
  file: File
  metadata: CaptureTimeMetadata | null
  localTime: string
  reason: string
  individuallyEdited: boolean
  staffConfirmed: boolean
}
export function StaffMediaImportPanel({
  disabled,
  flightStart,
  flightEnd,
  onReset,
  onUpload,
  theme = 'light',
  capturePolicy = 'FLIGHT',
}: {
  capturePolicy?: 'FLIGHT' | 'DOSSIER_ADJUSTMENT'
  theme?: 'light' | 'dark'
  disabled: boolean
  flightStart?: string | null
  flightEnd?: string | null
  onReset?: () => void
  onUpload: (files: StaffFileSelection[]) => Promise<number[] | void>
}) {
  const { t, lang } = useI18n(messages)
  const [rows, setRows] = useState<Row[]>([])
  const [estimate, setEstimate] = useState('')
  const [batchTime, setBatchTime] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState(false)
  const submitting = useRef(false)
  const generation = useRef(0)
  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  const dossierUpload = capturePolicy === 'DOSSIER_ADJUSTMENT'
  const start = !dossierUpload && flightStart ? Date.parse(flightStart) : Number.NaN
  const end = !dossierUpload && flightEnd ? Date.parse(flightEnd) : Number.NaN
  const earliest = Number.isFinite(start) ? start - 1800000 : undefined
  const latest = Math.min(Number.isFinite(end) ? end + 1800000 : Date.now(), Date.now())
  const timeError = (instant: string): string | null => {
    const time = Date.parse(instant)
    if (!Number.isFinite(time) || time < Date.parse('2000-01-01T00:00:00Z')) return t.invalid
    if (time > Date.now()) return t.future
    if ((earliest !== undefined && time < earliest) || (Number.isFinite(end) && time > end + 1800000)) return t.outside
    return null
  }
  const formatWindow = (time: number) => new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium', hour12: false,
  }).format(new Date(time))
  const localError = (value: string) => {
    try { return timeError(vietnamInputToInstant(value)) }
    catch { return t.invalid }
  }
  const requiresConfirmation = (row: Row) => !dossierUpload && !row.metadata
  const batchEligible = (row: Row) => requiresConfirmation(row) && !row.individuallyEdited && !row.staffConfirmed
  const batchCount = rows.filter(batchEligible).length
  const minTime = earliest === undefined ? undefined : toVietnamInput(new Date(earliest).toISOString())
  const maxTime = toVietnamInput(new Date(latest).toISOString())
  const captureWindow = (Number.isFinite(start) || Number.isFinite(end)) && (
    <div className="staff-media-import__window">
      <strong>{t.allowedWindow}</strong>
      <span>{earliest === undefined ? t.unknownStart : formatWindow(earliest)} — {formatWindow(latest)}</span>
      <small>{t.windowHint}</small>
    </div>
  )
  const selection = (row: Row): StaffFileSelection | null => {
    try {
      const capturedAt = vietnamInputToInstant(row.localTime)
      if (timeError(capturedAt)) return null
      if (requiresConfirmation(row)) {
        if (!row.staffConfirmed) return null
        return {
          file: row.file,
          uploadIntentId: row.uploadIntentId,
          capturedAt,
          declaration: {
            captureTimeSource: row.localTime === estimate ? 'STAFF_ESTIMATED' : 'STAFF_ENTERED',
            captureTimeZone: 'Asia/Ho_Chi_Minh',
          },
        }
      }
      const unchanged =
        !row.staffConfirmed &&
        row.metadata &&
        Math.abs(Date.parse(row.metadata.instant) - Date.parse(capturedAt)) <
          1000
      if (!unchanged && !row.reason.trim()) return null
      return {
        file: row.file,
        uploadIntentId: row.uploadIntentId,
        capturedAt,
        declaration: {
          captureTimeSource: unchanged ? 'METADATA' : 'STAFF_CONFIRMED',
          captureTimeZone: unchanged ? row.metadata!.zone : 'Asia/Ho_Chi_Minh',
          captureTimeConfirmationReason: unchanged
            ? undefined
            : row.reason.trim(),
        },
      }
    } catch {
      return null
    }
  }
  async function selectFiles(files: File[]) {
    if (disabled || reading || submitting.current || !files.length) return
    onReset?.()
    const revision = ++generation.current
    setReading(true)
    setError(false)
    try {
      const now = new Date().toISOString()
      const suggested = !dossierUpload && earliest !== undefined && Number.isFinite(end) &&
        end > start && !timeError(now) ? toVietnamInput(now) : ''
      const next: Row[] = []
      for (const file of files) {
        const metadata = await readCaptureTime(file)
        next.push({
          file,
          uploadIntentId: createStaffUploadIntent(),
          metadata,
          localTime: metadata ? toVietnamInput(metadata.instant) : suggested,
          individuallyEdited: false,
          reason: '',
          staffConfirmed: false,
        })
      }
      if (revision === generation.current) {
        setEstimate(suggested)
        setBatchTime(suggested)
        setRows(next)
      }
    } catch {
      if (revision === generation.current) setError(true)
    } finally {
      if (revision === generation.current) setReading(false)
    }
  }
  const ready = rows.map(selection)
  const update = (index: number, change: Partial<Row>) =>
    setRows((previous) =>
      previous.map((row, i) => (i === index ? { ...row, ...change } : row)),
    )
  return (
    <section
      className={`staff-media-import staff-media-import--${theme}`}
      aria-label={t.title}
      aria-busy={disabled || reading}
    >
      <header className="staff-media-import__header">
        <span className="staff-media-import__icon" aria-hidden="true">
          ↑
        </span>
        <div>
          <h3>{t.title}</h3>
          <p>{t.formats}</p>
        </div>
      </header>
      <label
        onDragOver={event => event.preventDefault()}
        onDrop={event => {
          event.preventDefault()
          void selectFiles(Array.from(event.dataTransfer.files))
        }}
        className={`upload-media-staff-picker${disabled || reading ? ' is-disabled' : ''}`}
      >
        <span aria-hidden="true">＋</span>
        {t.choose}
        <input
          type="file"
          multiple
          aria-label={t.choose}
          accept="image/jpeg,image/png,video/mp4,.jpg,.jpeg,.png,.mp4"
          disabled={disabled || reading}
          onChange={async (event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            await selectFiles(files)
          }}
        />
      </label>
      <p className="staff-media-import__hint">{dossierUpload ? t.dossierHint : t.hint}</p>
      {reading && <p role="status">{t.reading}</p>}
      {error && <p role="alert">{t.error}</p>}
      {rows.length > 0 && (
        <p className="staff-media-import__selection">
          {t.selected(rows.length)}
        </p>
      )}
      {batchCount > 1 && (
        <div className="staff-media-import__fields staff-media-import__batch">
          <strong>{t.batch(batchCount)}</strong>
          <p>{t.batchHint}</p>
          {captureWindow}
          <label>
            {t.sharedTime}
            <input type="datetime-local" step="1" value={batchTime} min={minTime} max={maxTime}
              disabled={disabled || reading} onChange={event => setBatchTime(event.target.value)} />
          </label>
          {batchTime && localError(batchTime) ? <p role="alert">{localError(batchTime)}</p>
            : <p>{batchTime && batchTime === estimate ? t.estimate : t.missing}</p>}
          <button type="button" className="staff-media-import__confirm"
            disabled={disabled || reading || !!localError(batchTime)}
            onClick={() => setRows(current => current.map(row => batchEligible(row)
              ? { ...row, localTime: batchTime, staffConfirmed: true } : row))}>
            {t.confirmBatch(batchCount)}
          </button>
        </div>
      )}
      <div className="staff-media-import__files">
        {rows.map((row, index) => (
          <details className="staff-media-import-row" key={row.uploadIntentId}>
            <summary>
              <span className="staff-media-import__filename">
                {row.file.name}
                <small>{(row.file.size / 1024 / 1024).toFixed(2)} MB</small>
                {requiresConfirmation(row) && row.localTime && !localError(row.localTime) && (
                  <small>{row.localTime === estimate ? t.estimateLabel : t.enteredLabel} · {formatWindow(Date.parse(vietnamInputToInstant(row.localTime)))}</small>
                )}
              </span>
              <span
                className={`staff-media-import__badge${ready[index] ? ' is-ready' : ''}`}
              >
                {ready[index] ? t.ready : t.review}
              </span>
              <span className="staff-media-import__expand" aria-hidden="true">
                <Icon name="chevron-down" width={16} height={16} />
              </span>
            </summary>
            <div className="staff-media-import__fields">
              <p>
                {row.metadata ? t.metadata : row.localTime && row.localTime === estimate ? t.estimate : t.missing}
                {row.metadata?.zone === 'Asia/Ho_Chi_Minh'
                  ? ` · ${t.assumed}`
                  : ''}
              </p>
              <label>
                {t.time}
                <input
                  type="datetime-local"
                  step="1"
                  min={minTime}
                  max={maxTime}
                  value={row.localTime}
                  disabled={disabled}
                  aria-label={`${t.time}: ${row.file.name}`}
                  onChange={(event) =>
                    update(index, { localTime: event.target.value, individuallyEdited: true,
                      staffConfirmed: row.metadata ? row.staffConfirmed : false })
                  }
                />
              </label>
              {row.localTime && localError(row.localTime) && <p role="alert">{localError(row.localTime)}</p>}
              {requiresConfirmation(row) && (
                <button type="button" className="staff-media-import__confirm"
                  disabled={disabled || reading || !!localError(row.localTime) || row.staffConfirmed}
                  onClick={() => update(index, { staffConfirmed: true })}>
                  {row.staffConfirmed ? t.confirmed : t.confirmTime}
                </button>
              )}
              {batchCount <= 1 && captureWindow}
              {row.metadata && (
                <label>
                  <input
                    type="checkbox"
                    checked={row.staffConfirmed}
                    disabled={disabled}
                    aria-label={`${t.confirm}: ${row.file.name}`}
                    onChange={(event) =>
                      update(index, { staffConfirmed: event.target.checked })
                    }
                  />
                  {t.confirm}
                </label>
              )}
              {!requiresConfirmation(row) && (row.staffConfirmed ||
                !row.metadata ||
                row.localTime !== toVietnamInput(row.metadata.instant)) && (
                <label>
                  {t.reason}
                  <textarea
                    aria-label={`${t.reason}: ${row.file.name}`}
                    value={row.reason}
                    maxLength={500}
                    disabled={disabled}
                    onChange={(event) =>
                      update(index, { reason: event.target.value })
                    }
                  />
                </label>
              )}
            </div>
          </details>
        ))}
      </div>
      {rows.length > 0 && (
        <div className="staff-media-import__actions">
          <button
            type="button"
            className="staff-media-import__submit"
            disabled={disabled || reading || ready.some((row) => !row)}
            onClick={async () => {
              if (submitting.current || !ready.every(row => row !== null)) return
              submitting.current = true
              const revision = generation.current
              try {
                const failed = await onUpload(ready)
                if (failed && generation.current === revision) {
                  const retry = new Set(failed)
                  setRows(current => current.filter((_, index) => retry.has(index)))
                }
              } finally {
                submitting.current = false
              }
            }}
          >
            {t.upload}
          </button>
          <button
            type="button"
            className="staff-media-import__clear"
            disabled={disabled || reading}
            onClick={() => { setRows([]); onReset?.() }}
          >
            {t.clear}
          </button>
        </div>
      )}
    </section>
  )
}

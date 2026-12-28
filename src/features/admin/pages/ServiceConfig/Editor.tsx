import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '../../../../shared/components/ui'
import { useLanguage } from '../../../../shared/i18n'
import { ApiError } from '../../../../shared/api/httpClient'
import { Matrix, type Tr } from './Matrix'
import { Profiles, Rules, Options } from './Sections'
import { getConfig, saveConfig, type Config, type Result } from './model'
import { serviceLabel } from '../../../customer/pages/CreateOrder/objectServices/contract'
import './editor.css'

function Preview({ result, t }: { result: Result; t: Tr }) {
  const { config, changes } = result
  const names = new Map([
    ...config.types.map((r) => [r.code, t(r.nameVi, r.nameEn)] as const),
    ...config.profiles.map((p) => [p.id, t(p.nameVi, p.nameEn)] as const),
    ...config.sources.map((s) => [s.id, s.name] as const),
  ])
  const fields: Record<string, string> = {
    settings: t('Giới hạn', 'Settings'),
    profile: t('Dịch vụ', 'Service'),
    pair: t('Cặp dịch vụ', 'Pair'),
    compatibility: t('Mức phù hợp', 'Compatibility'),
    displayOrder: t('Thứ tự', 'Order'),
    guidanceVi: t('Hướng dẫn VI', 'Guidance VI'),
    guidanceEn: t('Hướng dẫn EN', 'Guidance EN'),
    reasonVi: t('Lý do VI', 'Reason VI'),
    reasonEn: t('Lý do EN', 'Reason EN'),
    messageVi: t('Thông báo VI', 'Message VI'),
    messageEn: t('Thông báo EN', 'Message EN'),
    action: t('Quy tắc', 'Rule'),
    active: t('Hoạt động', 'Active'),
    nameVi: t('Tên VI', 'Name VI'),
    nameEn: t('Tên EN', 'Name EN'),
    descriptionVi: t('Mô tả VI', 'Description VI'),
    descriptionEn: t('Mô tả EN', 'Description EN'),
    catalogServiceId: t('Dịch vụ nguồn', 'Source'),
    defaultServiceId: t('Mặc định', 'Default'),
    allowCustom: t('Yêu cầu riêng', 'Custom requests'),
    allowBulk: t('Hàng loạt', 'Bulk'),
    checklistAdvice: t('Tư vấn checklist', 'Checklist advice'),
    outputAdvice: t('Tư vấn đầu ra', 'Output advice'),
    allowPhotos: t('Ảnh', 'Photos'),
    perObject: t('Dịch vụ / đối tượng', 'Services per object'),
    perOrder: t('Lượt / đơn', 'Applications per order'),
    customPerObject: t('Yêu cầu riêng / đối tượng', 'Custom per object'),
    customPerOrder: t('Yêu cầu riêng / đơn', 'Custom per order'),
    warningPercent: t('Cảnh báo (%)', 'Warning (%)'),
  }
  function value(v: unknown) {
    if (typeof v === 'boolean') return v ? t('Bật', 'On') : t('Tắt', 'Off')
    if (v == null || v === '') return '—'
    const text = String(v)
    if (
      [
        'RECOMMENDED',
        'AVAILABLE',
        'REVIEW_REQUIRED',
        'NOT_SUPPORTED',
        'WARNING',
        'REQUIRE_REASON',
        'BLOCK',
      ].includes(text)
    )
      return serviceLabel(text as Parameters<typeof serviceLabel>[0], t)
    return names.get(text) ?? text
  }
  function flat(obj: Record<string, unknown> | null) {
    return { ...obj, ...(obj?.limits as Record<string, unknown>) }
  }
  return (
    <>
      <h3>
        {t('Xem trước thay đổi', 'Preview changes')} ({changes.length})
      </h3>
      {changes.map((c) => {
        const before = flat(c.before),
          after = flat(c.after)
        return (
          <section key={c.key}>
            <strong>
              {c.key
                .split('/')
                .map((k) => names.get(k) ?? fields[k] ?? k)
                .join(' · ')}
            </strong>
            {Object.keys(after)
              .filter(
                (k) =>
                  fields[k] &&
                  before[k] !== after[k] &&
                  (before[k] != null || after[k] !== ''),
              )
              .map((k) => (
                <div className="osc-diff" key={k}>
                  <span>{fields[k]}</span>
                  <span>{value(before[k])}</span>
                  <span>→ {value(after[k])}</span>
                </div>
              ))}
          </section>
        )
      })}
    </>
  )
}

export default function Editor({
  source,
  onClose,
}: {
  source?: string
  onClose: () => void
}) {
  const { lang } = useLanguage()
  const t: Tr = (vi, en) => (lang === 'vi' ? vi : en)
  const [base, reset] = useState<Config>()
  const [data, set] = useState<Config>()
  const [preview, show] = useState<Result>()
  const [busy, pending] = useState(false)
  const [error, fail] = useState('')
  const [saved, success] = useState(false)
  const [reload, refresh] = useState(0)
  const [tab, open] = useState(0)
  const dirty = base !== data
  const discard = () =>
    !dirty ||
    window.confirm(t('Bỏ các thay đổi chưa lưu?', 'Discard unsaved changes?'))
  useEffect(() => {
    const controller = new AbortController()
    pending(true)
    getConfig(controller.signal)
      .then((v) => {
        if (controller.signal.aborted) return
        reset(v)
        set(v)
        show(undefined)
        fail('')
        success(false)
        if (source && !v.profiles.some((p) => p.catalogServiceId === source))
          open(1)
      })
      .catch(() => {
        if (!controller.signal.aborted)
          fail(
            lang === 'vi'
              ? 'Không tải được cấu hình.'
              : 'Configuration unavailable.',
          )
      })
      .finally(() => {
        if (!controller.signal.aborted) pending(false)
      })
    return () => controller.abort()
  }, [reload, source, lang])
  const initial = base?.profiles.find((p) => p.catalogServiceId === source)?.id
  const titles = [
    t('Ma trận', 'Matrix'),
    t('Dịch vụ', 'Services'),
    t('Ngoại lệ', 'Exceptions'),
    t('Giới hạn', 'Limits'),
    t('Lịch sử', 'History'),
  ]
  const Panel = [Matrix, Profiles, Rules, Options][tab]
  const close = () => {
    if (!busy && discard()) onClose()
  }
  async function submit() {
    if (!base || !data || busy) return
    pending(true)
    fail('')
    success(false)
    try {
      const result = await saveConfig(base, data, preview?.previewToken ?? null)
      if (!preview) {
        show(result)
      } else {
        reset(result.config)
        set(result.config)
        show(undefined)
        success(true)
      }
    } catch (e) {
      show(undefined)
      fail(
        e instanceof ApiError && e.status === 409
          ? t(
              'Cấu hình đã thay đổi. Tải lại trước khi tiếp tục.',
              'Configuration changed. Reload before continuing.',
            )
          : e instanceof ApiError && lang === 'vi'
            ? e.message
            : t(
                'Kiểm tra liên kết, giới hạn và nội dung bắt buộc.',
                'Check the links, limits and required fields.',
              ),
      )
    } finally {
      pending(false)
    }
  }
  return createPortal(
    <div className="osc">
      <Modal
        title={t('Dịch vụ theo đối tượng', 'Services by object')}
        subtitle={
          base ? t('Phiên bản ', 'Version ') + base.settings.version : undefined
        }
        width={1120}
        onClose={close}
        footer={
          <>
            {error && (
              <button
                disabled={busy}
                onClick={() => {
                  if (discard()) refresh((v) => v + 1)
                }}
              >
                {t('Tải lại', 'Reload')}
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => (preview ? show(undefined) : close())}
            >
              {preview ? t('Quay lại', 'Back') : t('Đóng', 'Close')}
            </button>
            <button
              className="osc-primary"
              disabled={!dirty || busy}
              onClick={submit}
            >
              {preview
                ? t('Xác nhận lưu', 'Confirm save')
                : t('Xem trước', 'Preview')}
            </button>
          </>
        }
      >
        {error && (
          <div role="alert" className="osc-note">
            {error}
          </div>
        )}
        {saved && (
          <p role="status">{t('Đã lưu cấu hình.', 'Configuration saved.')}</p>
        )}
        {busy && <p role="status">{t('Đang xử lý…', 'Working…')}</p>}
        {preview ? (
          <Preview result={preview} t={t} />
        ) : (
          data && (
            <fieldset disabled={busy}>
              <nav>
                {titles.map((title, i) => (
                  <button
                    key={title}
                    aria-pressed={tab === i}
                    onClick={() => open(i)}
                  >
                    {title}
                  </button>
                ))}
              </nav>
              {source && !initial && (
                <p className="osc-note">
                  {t('Chưa liên kết dịch vụ nguồn', 'Unlinked catalog service')}{' '}
                  · {data.sources.find((s) => s.id === source)?.name}
                </p>
              )}
              {Panel ? (
                <Panel
                  initial={initial}
                  data={data}
                  set={(v) => {
                    set(v)
                    success(false)
                    fail('')
                  }}
                  t={t}
                />
              ) : (
                <>
                  {!data.history.length && (
                    <p>{t('Chưa có thay đổi.', 'No changes yet.')}</p>
                  )}
                  {data.history.map((item) => (
                    <section key={item.version}>
                      <strong>
                        V{item.version} · {item.actorId}
                      </strong>
                      <p>
                        {new Date(item.changedAt).toLocaleString(
                          lang === 'vi' ? 'vi-VN' : 'en-US',
                        )}{' '}
                        · {item.changeCount} {t('thay đổi', 'changes')}
                      </p>
                    </section>
                  ))}
                </>
              )}
            </fieldset>
          )
        )}
      </Modal>
    </div>,
    document.body,
  )
}

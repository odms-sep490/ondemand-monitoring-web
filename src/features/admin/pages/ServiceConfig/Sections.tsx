import { useState } from 'react'
import {
  serviceLabel,
  type Profile,
  type Rule,
  type Settings,
} from '../../../customer/pages/CreateOrder/objectServices/contract'
import { pair, type Config } from './model'
import type { Tr } from './Matrix'
type Props = {
  data: Config
  set: (data: Config) => void
  t: Tr
  initial?: string
}

export function Profiles({ data, set, t, initial }: Props) {
  const [id, select] = useState(initial || data.profiles[0].id)
  const p = data.profiles.find((v) => v.id === id)!
  function edit(patch: Partial<Profile>) {
    set({
      ...data,
      profiles: data.profiles.map((v) =>
        v.id === id ? { ...v, ...patch } : v,
      ),
    })
  }
  return (
    <>
      <div className="osc-grid">
        <label>
          {t('Dịch vụ theo đối tượng', 'Object service')}
          <select value={id} onChange={(e) => select(e.target.value)}>
            {data.profiles.map((v) => (
              <option key={v.id} value={v.id}>
                {t(v.nameVi, v.nameEn)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Dịch vụ nguồn', 'Catalog service')}
          <select
            value={p.catalogServiceId ?? ''}
            onChange={(e) => edit({ catalogServiceId: e.target.value || null })}
          >
            <option value="">{t('Chưa liên kết', 'Not linked')}</option>
            {data.sources.map((s) => (
              <option
                key={s.id}
                value={s.id}
                disabled={data.profiles.some(
                  (v) => v.id !== id && v.catalogServiceId === s.id,
                )}
              >
                {s.name}
                {!s.active ? t(' (đã tắt)', ' (inactive)') : ''}
              </option>
            ))}
          </select>
        </label>
        {(['nameVi', 'nameEn', 'descriptionVi', 'descriptionEn'] as const).map(
          (k) => (
            <label key={k}>
              {k.startsWith('name')
                ? t('Tên', 'Name')
                : t('Mô tả', 'Description')}{' '}
              · {k.slice(-2).toUpperCase()}
              <input
                maxLength={k.startsWith('name') ? 150 : 1000}
                value={p[k]}
                onChange={(e) => edit({ [k]: e.target.value })}
              />
            </label>
          ),
        )}
      </div>
      <label>
        <input
          type="checkbox"
          checked={p.active}
          onChange={(e) => edit({ active: e.target.checked })}
        />
        {t('Bật cho quy trình mới', 'Enable for the new flow')}
      </label>
      {!!p.blockers.length && (
        <div className="osc-note">
          {t(
            'Điều kiện còn thiếu ở bản đã lưu',
            'Missing requirements in the saved version',
          )}
          <ul>
            {p.blockers.map((code) => (
              <li key={code}>{serviceLabel(code, t)}</li>
            ))}
          </ul>
        </div>
      )}
      <p>
        {t(
          'Xem trước để kiểm tra lại điều kiện. Thay đổi tại đây chỉ áp dụng cho quy trình theo đối tượng.',
          'Preview to recheck eligibility. These changes apply only to the object flow.',
        )}
      </p>
    </>
  )
}

export function Rules({ data, set, t }: Props) {
  const [a, first] = useState(data.profiles[0].id)
  const [b, second] = useState(data.profiles[1].id)
  const id = pair(a, b)
  const saved = data.rules.find((r) => pair(r.a, r.b) === id)
  const rule: Rule = saved ?? {
    a,
    b,
    action: 'WARNING',
    active: true,
    messageVi: '',
    messageEn: '',
  }
  const names = new Map(data.profiles.map((p) => [p.id, t(p.nameVi, p.nameEn)]))
  function edit(patch: Partial<Rule>) {
    set({
      ...data,
      rules: [
        ...data.rules.filter((r) => pair(r.a, r.b) !== id),
        { ...rule, ...patch },
      ],
    })
  }
  return (
    <>
      <p>
        {t(
          'Mặc định các dịch vụ có thể kết hợp trên cùng một đối tượng. Mỗi cặp chỉ cấu hình một lần.',
          'Services can be combined by default. Each pair has one rule regardless of order.',
        )}
      </p>
      <div className="osc-line">
        {data.rules.map((r) => (
          <button
            key={pair(r.a, r.b)}
            aria-pressed={id === pair(r.a, r.b)}
            onClick={() => {
              first(r.a)
              second(r.b)
            }}
          >
            {names.get(r.a)} + {names.get(r.b)} ·{' '}
            {r.active ? serviceLabel(r.action, t) : t('Đã tắt', 'Inactive')}
          </button>
        ))}
      </div>
      <div className="osc-grid">
        {[a, b].map((value, i) => (
          <label key={i}>
            {t('Dịch vụ', 'Service')} {i + 1}
            <select
              value={value}
              onChange={(e) => (i ? second : first)(e.target.value)}
            >
              {data.profiles.map((p) => (
                <option key={p.id} value={p.id} disabled={p.id === (i ? a : b)}>
                  {names.get(p.id)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          {t('Quy tắc', 'Rule')}
          <select
            value={saved?.action ?? ''}
            onChange={(e) => edit({ action: e.target.value as Rule['action'] })}
          >
            <option value="" disabled>
              {t('Không có ngoại lệ', 'No exception')}
            </option>
            {(['WARNING', 'REQUIRE_REASON', 'BLOCK'] as const).map((action) => (
              <option key={action} value={action}>
                {serviceLabel(action, t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!saved?.active}
            onChange={(e) => edit({ active: e.target.checked })}
          />
          {t('Áp dụng ngoại lệ', 'Apply exception')}
        </label>
        {(['messageVi', 'messageEn'] as const).map((k) => (
          <label key={k}>
            {t('Thông báo', 'Message')} · {k.slice(-2).toUpperCase()}
            <input
              maxLength={500}
              value={rule[k]}
              onChange={(e) => edit({ [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
    </>
  )
}

export function Options({ data, set, t }: Props) {
  const s = data.settings
  const edit = (patch: Partial<Settings>) =>
    set({ ...data, settings: { ...s, ...patch } })
  const limits = [
    ['perObject', t('Dịch vụ / đối tượng', 'Services per object'), 1, 10],
    [
      'perOrder',
      t('Lượt dịch vụ / đơn', 'Applications per order'),
      Math.max(20, data.objectLimit),
      50,
    ],
    [
      'customPerObject',
      t('Yêu cầu riêng / đối tượng', 'Custom requests per object'),
      1,
      Math.min(5, s.limits.perObject),
    ],
    [
      'customPerOrder',
      t('Yêu cầu riêng / đơn', 'Custom requests per order'),
      1,
      20,
    ],
    [
      'warningPercent',
      t('Ngưỡng cảnh báo (%)', 'Warning threshold (%)'),
      50,
      95,
    ],
  ] as const
  return (
    <>
      <div className="osc-grid">
        <label>
          {t('Dịch vụ mặc định cho loại mới', 'Default service for new types')}
          <select
            value={s.defaultServiceId ?? ''}
            onChange={(e) => edit({ defaultServiceId: e.target.value || null })}
          >
            <option value="">{t('Không đặt', 'None')}</option>
            {data.profiles
              .filter((p) => p.active || p.id === s.defaultServiceId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {t(p.nameVi, p.nameEn)}
                </option>
              ))}
          </select>
        </label>
        {limits.map(([key, label, min, max]) => (
          <label key={key}>
            {label} ({min}–{max})
            <input
              type="number"
              min={min}
              max={max}
              value={s.limits[key] || ''}
              onChange={(e) =>
                edit({ limits: { ...s.limits, [key]: Number(e.target.value) } })
              }
            />
          </label>
        ))}
      </div>
      <div className="osc-line">
        {Object.entries({
          allowCustom: t('Yêu cầu riêng', 'Custom requests'),
          allowBulk: t('Áp dụng hàng loạt', 'Bulk actions'),
          checklistAdvice: t('Tư vấn checklist', 'Checklist advice'),
          outputAdvice: t('Tư vấn đầu ra', 'Output advice'),
          allowPhotos: t('Ảnh tham khảo', 'Reference photos'),
        }).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={s[key as keyof Settings] === true}
              onChange={(e) => edit({ [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
    </>
  )
}

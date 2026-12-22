import { useState } from 'react'
import {
  serviceLabel,
  type Compatibility,
  type Profile,
} from '../../../customer/pages/CreateOrder/objectServices/contract'
import { blankCell, mergeCells, cellKey, type Config, type Cell } from './model'
export type Tr = (vi: string, en: string) => string
type Props = {
  data: Config
  set: (data: Config) => void
  t: Tr
  initial?: string
}
const grades: Compatibility[] = [
  'RECOMMENDED',
  'AVAILABLE',
  'REVIEW_REQUIRED',
  'NOT_SUPPORTED',
]
const symbol = {
  RECOMMENDED: 'R',
  AVAILABLE: 'A',
  REVIEW_REQUIRED: 'X',
  NOT_SUPPORTED: 'B',
}

export function Matrix({ data, set, t, initial }: Props) {
  const { profiles, types, cells } = data
  const [filter, filterBy] = useState('all')
  const [typeCode, selectType] = useState(types[0]?.code)
  const [serviceId, selectService] = useState(initial || profiles[0]?.id)
  const [source, copyFrom] = useState('')
  const [targets, selectTargets] = useState<string[]>([])
  const lookup = new Map(cells.map((c) => [cellKey(c), c]))
  const selected = lookup.get(typeCode + '/' + serviceId)
  const cell = selected ?? blankCell(typeCode, serviceId)
  const name = (p: Profile) => t(p.nameVi, p.nameEn)
  const typeName = (code: string) => {
    const row = types.find((r) => r.code === code)
    return row ? t(row.nameVi, row.nameEn) : code
  }
  const update = (updates: Cell[]) =>
    set({ ...data, cells: mergeCells(cells, updates) })
  const edit = (patch: Partial<Cell>) => update([{ ...cell, ...patch }])
  const columns = profiles.filter((p) =>
    filter === 'off'
      ? !p.active
      : filter === 'unlinked'
        ? !p.catalogServiceId
        : filter === 'conflict'
          ? p.active && p.blockers.length > 0
          : true,
  )
  const rows = types.filter((r) =>
    filter === 'missing'
      ? profiles.some((p) => !lookup.has(r.code + '/' + p.id))
      : filter === 'none'
        ? !profiles.some(
            (p) =>
              p.active &&
              lookup.get(r.code + '/' + p.id)?.compatibility === 'RECOMMENDED',
          )
        : true,
  )
  function choose(code: string, id: string) {
    selectType(code)
    selectService(id)
    copyFrom('')
    selectTargets([])
  }
  return (
    <>
      <div className="osc-line">
        <label>
          {t('Hiển thị', 'Show')}{' '}
          <select value={filter} onChange={(e) => filterBy(e.target.value)}>
            {Object.entries({
              all: t('Toàn bộ', 'All'),
              missing: t('Thiếu cấu hình', 'Missing cells'),
              none: t(
                'Loại chưa có đề xuất đang bật',
                'No active recommendation',
              ),
              unlinked: t('Chưa liên kết dịch vụ', 'Unlinked services'),
              off: t('Dịch vụ đã tắt', 'Inactive services'),
              conflict: t('Cấu hình mâu thuẫn', 'Conflicts'),
            }).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="osc-legend">
          {grades.map((g) => (
            <span key={g}>
              <b data-grade={g}>{symbol[g]}</b> {serviceLabel(g, t)}
            </span>
          ))}
          <span>— {serviceLabel('UNCONFIGURED', t)}</span>
        </div>
      </div>
      <div className="osc-scroll">
        {rows.length && columns.length ? (
          <table>
            <thead>
              <tr>
                <th>{t('Loại đối tượng', 'Object type')}</th>
                {columns.map((p) => (
                  <th key={p.id} title={name(p)}>
                    {name(p)}
                    {!p.active && <small>{t('Đã tắt', 'Inactive')}</small>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code}>
                  <th>
                    {typeName(r.code)}
                    {!r.active && <small>{t('Đã tắt', 'Inactive')}</small>}
                  </th>
                  {columns.map((p) => {
                    const grade = lookup.get(r.code + '/' + p.id)?.compatibility
                    return (
                      <td key={p.id}>
                        <button
                          type="button"
                          aria-label={[
                            typeName(r.code),
                            name(p),
                            serviceLabel(grade ?? 'UNCONFIGURED', t),
                          ].join(' · ')}
                          aria-pressed={
                            r.code === typeCode && p.id === serviceId
                          }
                          data-grade={grade}
                          onClick={() => choose(r.code, p.id)}
                        >
                          {grade ? symbol[grade] : '—'}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>{t('Không có kết quả phù hợp.', 'No matches.')}</p>
        )}
      </div>
      <div className="osc-grid">
        <label>
          {t('Loại đối tượng', 'Object type')}
          <select
            value={typeCode}
            onChange={(e) => choose(e.target.value, serviceId)}
          >
            {types.map((r) => (
              <option key={r.code} value={r.code}>
                {typeName(r.code)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Dịch vụ', 'Service')}
          <select
            value={serviceId}
            onChange={(e) => choose(typeCode, e.target.value)}
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {name(p)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Mức phù hợp', 'Compatibility')}
          <select
            value={selected?.compatibility ?? ''}
            onChange={(e) =>
              edit({ compatibility: e.target.value as Compatibility })
            }
          >
            <option value="" disabled>
              {serviceLabel('UNCONFIGURED', t)}
            </option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {serviceLabel(g, t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Thứ tự hiển thị', 'Display order')}
          <input
            type="number"
            min={0}
            max={9999}
            value={cell.displayOrder}
            onChange={(e) => edit({ displayOrder: Number(e.target.value) })}
          />
        </label>
        {(['guidanceVi', 'guidanceEn', 'reasonVi', 'reasonEn'] as const).map(
          (k) => (
            <label key={k}>
              {k.startsWith('reason')
                ? t('Lý do hạn chế', 'Restriction reason') +
                  (cell.compatibility === 'NOT_SUPPORTED' ? ' *' : '')
                : t('Hướng dẫn', 'Guidance')}{' '}
              · {k.slice(-2).toUpperCase()}
              <input
                maxLength={k.startsWith('reason') ? 500 : 1000}
                value={cell[k]}
                onChange={(e) => edit({ [k]: e.target.value })}
              />
            </label>
          ),
        )}
      </div>
      <details>
        <summary>
          {t('Sao chép và áp dụng hàng loạt', 'Copy and bulk edit')}
        </summary>
        <div className="osc-line">
          <select
            aria-label={t('Loại nguồn', 'Source type')}
            value={source}
            onChange={(e) => copyFrom(e.target.value)}
          >
            <option value="">
              {t('Chọn loại nguồn', 'Choose a source type')}
            </option>
            {types
              .filter((r) => r.code !== typeCode)
              .map((r) => (
                <option key={r.code} value={r.code}>
                  {typeName(r.code)}
                </option>
              ))}
          </select>
          <button
            disabled={!source}
            onClick={() =>
              update(
                cells
                  .filter((c) => c.typeCode === source)
                  .map((c) => ({ ...c, typeCode })),
              )
            }
          >
            {t('Chép các ô đã cấu hình vào ', 'Copy configured cells to ')}
            {typeName(typeCode)}
          </button>
        </div>
        <p>
          {t(
            'Áp dụng ô đang chọn cho các loại sau',
            'Apply the selected cell to these types',
          )}
        </p>
        <div className="osc-line">
          {types
            .filter((r) => r.code !== typeCode)
            .map((r) => (
              <label key={r.code}>
                <input
                  type="checkbox"
                  checked={targets.includes(r.code)}
                  onChange={(e) =>
                    selectTargets(
                      e.target.checked
                        ? [...targets, r.code]
                        : targets.filter((v) => v !== r.code),
                    )
                  }
                />
                {typeName(r.code)}
              </label>
            ))}
        </div>
        <button
          disabled={!targets.length || !selected}
          onClick={() => {
            update(targets.map((code) => ({ ...cell, typeCode: code })))
            selectTargets([])
          }}
        >
          {t('Áp dụng vào bản nháp', 'Apply to draft')} ({targets.length})
        </button>
      </details>
    </>
  )
}

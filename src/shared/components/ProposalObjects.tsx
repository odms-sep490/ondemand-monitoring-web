import { useState } from 'react'
import { Alert, Button, Select, Space } from 'antd'
import { apiRequest } from '../api/httpClient'
import { PolygonEdit } from './ProposalPolygon'
const kinds = {
  MANUAL: ['Vẽ thêm', 'Draw'],
  OSM: ['Chọn từ bản đồ', 'Selected from map'],
  EXCLUDE: ['Loại trừ', 'Exclude'],
  RETYPE: ['Đổi loại', 'Change type'],
  SPLIT: ['Tách', 'Split'],
  MERGE: ['Gộp', 'Merge'],
}
type Kind = keyof typeof kinds
export type Group = {
  id: string
  kind: Kind
  sources: string[]
  name: string
  code?: string
  reason: string
  geometry?: string
  job?: string
  osmKey?: string
  parts: number
  axis: string
}
type Item = { key: string; name: string; typeCode: string; geometry: object }
type Search = { jobId: string; state: string; total: number; items: Item[] }
type Type = { code: string; name_vi: string; name_en: string }
type Props = {
  path: string
  scope: string
  area: string
  objects: { label: string; value: string }[]
  groups: Group[]
  i: number
  edit?: (next: Group[]) => void
}
export function ProposalObjects({
  path,
  scope,
  area,
  objects,
  groups,
  i,
  edit,
}: Props) {
  const [kind, pick] = useState<Kind>('MANUAL')
  const [sources, select] = useState<string[]>([])
  const [code, type] = useState<string>()
  const [types, options] = useState<Type[]>()
  const [name, rename] = useState('')
  const [reason, explain] = useState('')
  const [shape, draw] = useState('')
  const [parts, divide] = useState(2)
  const [axis, orient] = useState('X')
  const [result, show] = useState<Search>()
  const [page, move] = useState(0)
  const [item, choose] = useState<Item>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const t = (vi: string, en: string) => [vi, en][i]
  const add = kind === 'MANUAL' || kind === 'OSM'
  const valid =
    reason.trim() &&
    (kind === 'EXCLUDE' || (name.trim() && (kind === 'OSM' ? item : code))) &&
    (add
      ? kind === 'OSM'
        ? item
        : shape
      : kind === 'MERGE'
        ? sources.length >= 2
        : sources.length === 1)
  async function load(search: boolean, n = 0) {
    wait(true)
    fail(false)
    try {
      if (search) {
        const data = await apiRequest<Search>(path + '/osm', {
          method: 'POST',
          body: { area, scope, job: result?.jobId, page: n },
        })
        show(data)
        move(n)
        choose(undefined)
        draw('')
      } else options(await apiRequest<Type[]>(path + '/types?scope=' + scope))
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }
  function reset() {
    select([])
    choose(undefined)
    rename('')
    explain('')
    draw('')
    type(undefined)
  }
  return (
    <section style={{ display: 'grid', gap: 10 }}>
      {groups.map((g) => (
        <div key={g.id}>
          <strong>
            {kinds[g.kind][i]} · {g.name}
          </strong>{' '}
          {g.code} {g.osmKey} {g.kind === 'SPLIT' && '× ' + g.parts}
          <div>
            {g.sources
              .map((id) => objects.find((o) => o.value === id)?.label)
              .join(', ')}{' '}
            · {g.reason}
          </div>
          {edit && (
            <Button onClick={() => edit(groups.filter((v) => v.id !== g.id))}>
              {t('Bỏ thay đổi', 'Remove change')}
            </Button>
          )}
        </div>
      ))}
      {edit && (
        <details
          onToggle={(e) => {
            if (e.currentTarget.open && !types && !busy) void load(false)
          }}
        >
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
            {t('Điều chỉnh đối tượng', 'Adjust objects')}
          </summary>
          <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
            <Select
              aria-label={t('Thao tác', 'Operation')}
              value={kind}
              options={Object.entries(kinds).map(([value, text]) => ({
                value,
                label: text[i],
              }))}
              onChange={(k) => {
                reset()
                pick(k)
              }}
            />
            {!add && (
              <Select
                mode="multiple"
                maxCount={kind === 'MERGE' ? 50 : 1}
                placeholder={t('Chọn đối tượng gốc', 'Choose originals')}
                options={objects.filter(
                  (o) => !groups.some((g) => g.sources.includes(o.value)),
                )}
                value={sources}
                onChange={(ids) => {
                  select(ids)
                  rename(objects.find((o) => o.value === ids[0])?.label ?? '')
                }}
              />
            )}
            {kind === 'OSM' && (
              <>
                <Space wrap>
                  <Button loading={busy} onClick={() => void load(true, page)}>
                    {t('Tìm / cập nhật từ bản đồ', 'Search / refresh map')}
                  </Button>
                  {result && (
                    <>
                      <span>
                        {result.state} · {result.total}
                      </span>
                      <Button
                        disabled={busy || !page}
                        onClick={() => void load(true, page - 1)}
                      >
                        ←
                      </Button>
                      <Button
                        disabled={busy || (page + 1) * 20 >= result.total}
                        onClick={() => void load(true, page + 1)}
                      >
                        →
                      </Button>
                    </>
                  )}
                </Space>
                {result && (
                  <Select
                    value={item?.key}
                    placeholder={t('Chọn kết quả', 'Choose result')}
                    options={result.items.map((r) => ({
                      value: r.key,
                      label: r.name + ' · ' + r.typeCode,
                    }))}
                    onChange={(key) => {
                      const v = result.items.find((x) => x.key === key)
                      if (v) {
                        choose(v)
                        rename(v.name)
                        draw(JSON.stringify(v.geometry))
                      }
                    }}
                  />
                )}
              </>
            )}
            {add && (
              <PolygonEdit
                key={kind + area}
                field={{ key: 'area', original: area, label: '', limit: 65536 }}
                value={shape || area}
                i={i}
                apply={draw}
                disabled={kind === 'OSM'}
              />
            )}
            {kind === 'SPLIT' && (
              <Space>
                <select
                  aria-label={t('Số phần', 'Parts')}
                  value={parts}
                  onChange={(e) => divide(+e.target.value)}
                >
                  {Array.from({ length: 9 }, (_, j) => (
                    <option key={j}>{j + 2}</option>
                  ))}
                </select>
                <select value={axis} onChange={(e) => orient(e.target.value)}>
                  <option value="X">{t('Dải dọc', 'Vertical strips')}</option>
                  <option value="Y">
                    {t('Dải ngang', 'Horizontal strips')}
                  </option>
                </select>
              </Space>
            )}
            {kind !== 'EXCLUDE' && (
              <>
                <input
                  className="ant-input"
                  placeholder={t('Tên đề xuất', 'Proposed name')}
                  value={name}
                  maxLength={145}
                  onChange={(e) => rename(e.target.value)}
                />
                {kind !== 'OSM' && (
                  <Select
                    value={code}
                    placeholder={t('Loại đối tượng', 'Object type')}
                    options={types?.map((v) => ({
                      value: v.code,
                      label: i ? v.name_en : v.name_vi,
                    }))}
                    onChange={type}
                  />
                )}
              </>
            )}
            <input
              className="ant-input"
              placeholder={t('Lý do điều chỉnh', 'Reason for change')}
              value={reason}
              maxLength={500}
              onChange={(e) => explain(e.target.value)}
            />
            {failed && (
              <Alert
                type="warning"
                message={t(
                  'Không tải được dữ liệu. Thử lại hoặc vẽ tay.',
                  'Could not load data. Retry or draw manually.',
                )}
                action={
                  <Button onClick={() => void load(kind === 'OSM')}>
                    {t('Thử lại', 'Retry')}
                  </Button>
                }
              />
            )}
            <Button
              disabled={!valid || busy}
              onClick={() => {
                edit([
                  ...groups,
                  {
                    id: crypto.randomUUID(),
                    kind,
                    sources,
                    name: name.trim() || '—',
                    code: item?.typeCode ?? code,
                    reason: reason.trim(),
                    geometry: shape || undefined,
                    job: item ? result?.jobId : undefined,
                    osmKey: item?.key,
                    parts,
                    axis,
                  },
                ])
                reset()
              }}
            >
              {t('Thêm vào so sánh', 'Add to comparison')}
            </Button>
          </div>
        </details>
      )}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { Alert, Button, Card, Space, Spin, Tag } from 'antd'
import { apiRequest } from '../api/httpClient'
import { useLanguage } from '../i18n'

type Entry = { revision: number; scopeId?: string | null }
type Item = {
  id: string
  key: string
  title: string
  objectName?: string
  objectId?: string
  sourceType?: string | null
  description?: string | null
  expectedOutputs?: string[] | null
  images: number
  videos: number
  seconds?: number | null
  points?: number
  sources: {
    applicationId: string
    code: string
    name?: { vi: string; en: string }
    notes?: string
    intent: string
  }[]
  groups?: { key: string; totals: { seconds: number }; angles?: string[] }[]
}
export type HistoryRequest = Omit<
  import('../../features/customer/pages/CreateOrder/objectChecklists/RequestPanel').Original,
  'requestId' | 'targets' | 'adviceFields' | 'kind'
> & {
  id: string
  kind?: 'WORK' | 'ADVICE'
  targets?: import('../../features/customer/pages/CreateOrder/objectChecklists/RequestPanel').Original['targets']
  adviceFields?: import('../../features/customer/pages/CreateOrder/objectChecklists/RequestPanel').Original['adviceFields']
}
export type Detail = Entry & {
  items: Item[]
  requests: HistoryRequest[]
  lineage: { from: string; to: string; revision: number; relation: string }[]
}

export function compareItems(current: Item[], base: Item[]) {
  const map = new Map(base.map((i) => [i.key, i]))
  const rows = current.map((item) => {
    const previous = map.get(item.key)
    map.delete(item.key)
    const content = (x: Item) => JSON.stringify({ ...x, id: undefined })
    return {
      item,
      previous,
      state: !previous
        ? 'added'
        : content(previous) === content(item)
          ? 'same'
          : 'changed',
    }
  })
  return [
    ...rows,
    ...Array.from(map.values(), (item) => ({
      item,
      previous: undefined,
      state: 'removed',
    })),
  ]
}

export function ChecklistHistory({
  order,
  legacy = false,
}: {
  order: string
  legacy?: boolean
}) {
  const { lang } = useLanguage()
  const [visible, show] = useState(false)
  const tr = (vi: string, en: string) => (lang === 'vi' ? vi : en)
  return (
    <section style={{ width: '100%', marginBlock: 12 }}>
      <Space wrap>
        {legacy && <Tag>{tr('Phạm vi theo đơn', 'Order scope')}</Tag>}
        <Button aria-expanded={visible} onClick={() => show(!visible)}>
          {tr('Lịch sử checklist', 'Checklist history')}
        </Button>
      </Space>
      {visible && (
        <History
          key={order}
          url={
            '/api/orders/' + encodeURIComponent(order) + '/checklist-history'
          }
          tr={tr}
        />
      )}
    </section>
  )
}

function History({
  url,
  tr,
}: {
  url: string
  tr: (vi: string, en: string) => string
}) {
  const [entries, set] = useState<Entry[]>()
  const [version, choose] = useState(0)
  const [base, compare] = useState(0)
  const [data, display] = useState<Detail[]>()
  const [error, fail] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    void apiRequest<Entry[]>(url, { signal: ctrl.signal })
      .then((rows) => {
        if (!ctrl.signal.aborted) {
          set(rows)
          choose(rows[0]?.revision ?? 0)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [url])
  useEffect(() => {
    if (!version) return
    const ctrl = new AbortController()
    void Promise.all(
      (base ? [version, base] : [version]).map((n) =>
        apiRequest<Detail>(url + '/' + n, { signal: ctrl.signal }),
      ),
    )
      .then((result) => {
        if (!ctrl.signal.aborted) display(result)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [version, base, url])
  if (error)
    return (
      <Alert
        type="warning"
        message={tr(
          'Không tải được lịch sử. Hãy mở lại để thử lại.',
          'Cannot load history. Reopen to retry.',
        )}
      />
    )
  if (!entries) return <Spin />
  if (!entries.length)
    return <p>{tr('Chưa có phiên bản được lưu.', 'No saved revisions.')}</p>
  const current = data?.[0],
    older = data?.[1]
  const states: Record<string, string> = {
    added: tr('Thêm', 'Added'),
    changed: tr('Thay đổi', 'Changed'),
    removed: tr('Gỡ', 'Removed'),
    same: tr('Giữ nguyên', 'Unchanged'),
  }
  const relations: Record<string, string> = {
    CONTINUED: tr('Kế thừa', 'Continued'),
    MERGED: tr('Gộp', 'Merged'),
    SPLIT: tr('Tách', 'Split'),
    REPLACED: tr('Thay thế', 'Replaced'),
    RESTORED: tr('Khôi phục', 'Restored'),
  }
  const counts = (i: Item) =>
    i.images +
    tr(' ảnh', ' images') +
    ' · ' +
    i.videos +
    ' video · ' +
    (i.groups ?? []).reduce((n, g) => n + g.totals.seconds, 0) +
    's'
  return (
    <Card size="small" style={{ marginTop: 12 }}>
      <Space wrap>
        <label>
          {tr('Phiên bản', 'Revision')}{' '}
          <select
            value={version}
            onChange={(e) => {
              display(undefined)
              choose(+e.target.value)
              compare(0)
            }}
          >
            {entries.map((e) => (
              <option key={e.revision} value={e.revision}>
                V{e.revision}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tr('So sánh với', 'Compare with')}{' '}
          <select
            value={base}
            onChange={(e) => {
              display(undefined)
              compare(+e.target.value)
            }}
          >
            <option value={0}>—</option>
            {entries
              .filter((e) => e.revision < version)
              .map((e) => (
                <option key={e.revision} value={e.revision}>
                  V{e.revision}
                </option>
              ))}
          </select>
        </label>
      </Space>
      {!current ? (
        <Spin />
      ) : (
        <>
          {compareItems(current.items, older?.items ?? []).map(
            ({ item, previous, state }) => (
              <article
                key={item.key}
                style={{
                  borderTop: '1px solid #dce5ee',
                  paddingBlock: 12,
                  marginTop: 10,
                  overflowWrap: 'anywhere',
                }}
              >
                <strong>
                  {item.objectName ?? tr('Phạm vi theo đơn', 'Order scope')} ·{' '}
                  {item.title}
                </strong>{' '}
                {older && <Tag>{states[state]}</Tag>}
                <div>
                  {previous && state === 'changed' && counts(previous) + ' → '}
                  {counts(item)}{' '}
                  {item.points ? ' · ' + item.points + ' POI' : ''}
                </div>
                {item.sources.map((s) => (
                  <div key={s.applicationId}>
                    {s.code} ·{' '}
                    {s.name
                      ? tr(s.name.vi, s.name.en)
                      : tr('Dịch vụ theo yêu cầu', 'Custom service')}
                    {s.notes && ' · ' + s.notes}
                  </div>
                ))}
                {item.groups?.map((g) =>
                  g.angles?.length ? (
                    <div key={g.key}>{g.angles.join(', ')}</div>
                  ) : null,
                )}
                {current.lineage
                  .filter((l) => l.to === item.id)
                  .map((l) => (
                    <Tag key={l.from}>
                      {relations[l.relation]} · V{l.revision}
                    </Tag>
                  ))}
              </article>
            ),
          )}
          {current.requests.map((r) => (
            <p key={r.id}>
              <strong>{r.name}</strong> · {r.description}
              {r.location && (
                <>
                  {' '}
                  · {tr('Vị trí', 'Location')} · {r.location}
                </>
              )}
            </p>
          ))}
        </>
      )}
    </Card>
  )
}
